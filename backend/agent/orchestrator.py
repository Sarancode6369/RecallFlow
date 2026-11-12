"""Agent orchestrator: coordinates LLM, Tavily web search, persistent memory, and response formatting."""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import AsyncGenerator, Dict, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from agent.llm_provider import GroqProvider
from agent.prompts import build_system_prompt
from agent.tools import WEB_SEARCH_TOOL
from formatting.response import extract_title, format_response
from memory.retriever import MemoryRetriever
from memory.store import MemoryStore
from schemas.models import ChatResponse, MessageOut, Source
from search.tavily_search import TavilySearch

logger = logging.getLogger(__name__)

# Error markers to prevent poison in context / memories
_ERROR_MARKERS = [
    "I'm sorry, I encountered an error",
    "⚠️ **",
    "An unexpected error occurred",
]


def _is_error_content(content: str) -> bool:
    if not content:
        return True
    return any(marker in content for marker in _ERROR_MARKERS)


class AgentOrchestrator:
    def __init__(
        self,
        llm: GroqProvider,
        search: TavilySearch,
        settings,
    ) -> None:
        self._llm = llm
        self._search = search
        self._settings = settings

    async def process_message(
        self,
        user_message: str,
        conversation_id: Optional[str],
        session: AsyncSession,
    ) -> ChatResponse:
        """Process user message through full research agent workflow."""
        store = MemoryStore(session)
        retriever = MemoryRetriever(session)

        # 1. Get or create conversation
        conv = await store.get_or_create_conversation(conversation_id)
        conversation_id = conv.id

        # 2. Retrieve recent conversation messages for context (filtering errors)
        all_recent = await store.get_conversation_messages(
            conversation_id, limit=self._settings.MAX_CONTEXT_MESSAGES
        )
        recent_messages = [m for m in all_recent if not _is_error_content(m.content)]

        # 3. Retrieve relevant memories (excluding errors)
        relevant_memories = await retriever.retrieve_relevant(
            query=user_message,
            current_conversation_id=conversation_id,
            limit=self._settings.MAX_MEMORY_RESULTS,
        )

        # 4. Build memory context string
        memory_lines = []
        for mem in relevant_memories:
            if not _is_error_content(mem.content):
                ts = mem.created_at.strftime("%Y-%m-%d %H:%M") if mem.created_at else "past"
                memory_lines.append(f"- [{ts}] {mem.content}")
        memory_context = "\n".join(memory_lines)

        # 5. Build conversation history context
        history_lines = []
        for msg in recent_messages:
            role_label = "User" if msg.role == "user" else "Assistant"
            history_lines.append(f"{role_label}: {msg.content[:400]}")
        conversation_context = "\n".join(history_lines)

        # 6. Build system prompt
        system_prompt = build_system_prompt(
            memory_context=memory_context,
            conversation_context=conversation_context,
        )

        # 7. Build messages array for LLM
        llm_messages: List[Dict[str, Any]] = [{"role": "system", "content": system_prompt}]
        for msg in recent_messages:
            llm_messages.append({"role": msg.role, "content": msg.content})
        llm_messages.append({"role": "user", "content": user_message})

        # 8. Agentic Loop with Tools (up to 3 turns)
        all_sources: List[Source] = []
        seen_urls = set()
        search_performed = False
        final_content = ""
        max_turns = 3

        for turn in range(max_turns):
            response = await self._llm.chat_with_tools(
                messages=llm_messages,
                tools=[WEB_SEARCH_TOOL],
            )

            # If LLM returned an error message
            if response.get("finish_reason") == "error":
                final_content = response.get("content", "An error occurred.")
                break

            tool_calls = response.get("tool_calls", [])

            # Case A: Model generated a text response without tool calls
            if not tool_calls or response.get("finish_reason") == "stop":
                if response.get("content"):
                    final_content = response["content"]
                    break

            # Case B: Model requested one or more tool calls
            if tool_calls:
                # Add assistant message with tool calls to history
                llm_messages.append(
                    {
                        "role": "assistant",
                        "content": response.get("content") or "",
                        "tool_calls": [
                            {
                                "id": tc["id"],
                                "type": "function",
                                "function": {
                                    "name": tc["function"]["name"],
                                    "arguments": json.dumps(tc["function"]["arguments"]),
                                },
                            }
                            for tc in tool_calls
                        ],
                    }
                )

                # Execute tool calls
                for tc in tool_calls:
                    if tc["function"]["name"] == "web_search":
                        query = tc["function"]["arguments"].get("query") or user_message
                        logger.info("Executing web search for query: %r (turn %d)", query, turn + 1)
                        found_sources = await self._search.search(query)
                        search_performed = True

                        for src in found_sources:
                            if src.url and src.url not in seen_urls:
                                seen_urls.add(src.url)
                                all_sources.append(src)

                        # Format tool result
                        if found_sources:
                            tool_result_content = self._format_search_results(found_sources)
                        else:
                            if self._search.last_error:
                                tool_result_content = (
                                    f"Web search unavailable: {self._search.last_error}. "
                                    "Please answer based on verified background knowledge and explicitly inform the user."
                                )
                            else:
                                tool_result_content = "No web search results found for this query."

                        llm_messages.append(
                            {
                                "role": "tool",
                                "tool_call_id": tc["id"],
                                "content": tool_result_content,
                            }
                        )

        # 9. Fallback if final_content is still empty after loop
        if not final_content.strip():
            logger.info("Synthesizing final response without tools...")
            llm_messages.append(
                {
                    "role": "user",
                    "content": "Please synthesize your comprehensive final answer now based on the findings above.",
                }
            )
            synthesis_resp = await self._llm.chat_with_tools(
                messages=llm_messages,
                tools=None,
            )
            final_content = synthesis_resp.get("content") or "I was unable to retrieve a complete answer."

        # 10. Format citations (only if valid sources present)
        formatted_content = format_response(final_content, all_sources)

        is_error = _is_error_content(final_content)

        # 11. Save user message
        user_msg = await store.save_message(
            conversation_id=conversation_id,
            role="user",
            content=user_message,
            sources=None,
            search_performed=False,
        )

        # 12. Save assistant message
        assistant_msg = await store.save_message(
            conversation_id=conversation_id,
            role="assistant",
            content=formatted_content,
            sources=all_sources if all_sources else None,
            search_performed=search_performed,
        )

        # 13. Save memory ONLY if not an error response
        if not is_error:
            memory_content = f"User asked: {user_message}"
            summary = final_content[:300].strip().replace("\n", " ")
            memory_content += f"\nAssistant answered: {summary}"
            await store.save_memory(
                conversation_id=conversation_id,
                message_id=user_msg.id,
                content=memory_content,
            )

        # 14. Update conversation title if first message
        if len(recent_messages) == 0:
            title = extract_title(user_message)
            await store.update_conversation_title(conversation_id, title)

        await session.commit()

        return ChatResponse(
            conversation_id=conversation_id,
            message_id=assistant_msg.id,
            content=formatted_content,
            sources=all_sources,
            search_performed=search_performed,
            created_at=assistant_msg.created_at,
        )

    async def stream_message(
        self,
        user_message: str,
        conversation_id: Optional[str],
        session: AsyncSession,
    ) -> AsyncGenerator[str, None]:
        """Stream response tokens and status events via SSE."""
        store = MemoryStore(session)
        conv = await store.get_or_create_conversation(conversation_id)
        conversation_id = conv.id

        yield f"event: status\ndata: {json.dumps({'stage': 'thinking', 'message': 'Analyzing request...'})}\n\n"

        # Check if query needs search
        yield f"event: status\ndata: {json.dumps({'stage': 'searching', 'message': 'Checking live research sources...'})}\n\n"

        # Run process_message to get grounded answer and sources
        resp = await self.process_message(user_message, conversation_id, session)

        yield f"event: status\ndata: {json.dumps({'stage': 'synthesizing', 'search_performed': resp.search_performed, 'sources_count': len(resp.sources)})}\n\n"

        # Stream the formatted text content in chunks
        text = resp.content
        chunk_size = 40
        for i in range(0, len(text), chunk_size):
            chunk = text[i : i + chunk_size]
            yield f"event: token\ndata: {json.dumps({'delta': chunk})}\n\n"

        # Final done event with complete ChatResponse payload
        done_payload = resp.model_dump(mode="json")
        yield f"event: done\ndata: {json.dumps(done_payload)}\n\n"

    @staticmethod
    def _format_search_results(sources: List[Source]) -> str:
        if not sources:
            return "No search results found."
        lines = ["Verified Web Search Results:\n"]
        for i, src in enumerate(sources, start=1):
            lines.append(f"[{i}] Title: {src.title}")
            lines.append(f"    URL: {src.url}")
            if src.published_date:
                lines.append(f"    Published: {src.published_date}")
            lines.append(f"    Snippet: {src.content[:800]}")
            lines.append("")
        return "\n".join(lines)
