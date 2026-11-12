"""Memory store: persistence helpers for conversations, messages, and memories."""
from __future__ import annotations

import logging
import re
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from database.models import Conversation, Memory, Message
from schemas.models import ConversationSummary, Source

logger = logging.getLogger(__name__)

# Common English stop words to exclude from keyword extraction
_STOPWORDS = frozenset(
    {
        "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for",
        "of", "with", "by", "from", "is", "it", "this", "that", "was", "are",
        "be", "as", "i", "you", "we", "he", "she", "they", "my", "your",
        "his", "her", "its", "our", "their", "what", "which", "who", "how",
        "when", "where", "why", "not", "no", "so", "if", "do", "did", "does",
        "have", "has", "had", "can", "will", "would", "could", "should", "may",
        "might", "shall", "been", "being", "about", "into", "than", "then",
        "there", "here", "also", "just", "up", "out", "more", "some", "any",
        "all", "both", "each", "few", "most", "other", "such", "only", "own",
        "same", "too", "very", "s", "t", "re", "ve", "ll", "d", "m",
    }
)


def _extract_keywords(text: str, top_n: int = 20) -> str:
    """Extract top-N keywords by word frequency, excluding stopwords."""
    words = re.findall(r"[a-z]+", text.lower())
    freq: dict[str, int] = {}
    for w in words:
        if len(w) > 2 and w not in _STOPWORDS:
            freq[w] = freq.get(w, 0) + 1
    sorted_words = sorted(freq, key=lambda w: freq[w], reverse=True)
    return " ".join(sorted_words[:top_n])


class MemoryStore:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    # ------------------------------------------------------------------
    # Conversation helpers
    # ------------------------------------------------------------------

    async def get_or_create_conversation(
        self,
        conversation_id: Optional[str] = None,
        title: Optional[str] = None,
    ) -> Conversation:
        """Return an existing conversation or create a new one."""
        if conversation_id:
            result = await self._session.execute(
                select(Conversation).where(Conversation.id == conversation_id)
            )
            conv = result.scalar_one_or_none()
            if conv:
                return conv

        # Create new conversation
        conv = Conversation(
            id=conversation_id or str(uuid.uuid4()),
            title=title or "New Conversation",
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        self._session.add(conv)
        await self._session.flush()
        return conv

    async def update_conversation_title(
        self, conversation_id: str, title: str
    ) -> None:
        result = await self._session.execute(
            select(Conversation).where(Conversation.id == conversation_id)
        )
        conv = result.scalar_one_or_none()
        if conv:
            conv.title = title
            conv.updated_at = datetime.now(timezone.utc)
            await self._session.flush()

    async def get_all_conversations(self) -> List[ConversationSummary]:
        result = await self._session.execute(
            select(Conversation).order_by(Conversation.updated_at.desc())
        )
        convs = result.scalars().all()

        summaries = []
        for conv in convs:
            count_result = await self._session.execute(
                select(func.count(Message.id)).where(
                    Message.conversation_id == conv.id
                )
            )
            message_count = count_result.scalar_one() or 0
            summaries.append(
                ConversationSummary(
                    id=conv.id,
                    title=conv.title,
                    created_at=conv.created_at,
                    updated_at=conv.updated_at,
                    message_count=message_count,
                )
            )
        return summaries

    async def delete_conversation(self, conversation_id: str) -> bool:
        result = await self._session.execute(
            select(Conversation).where(Conversation.id == conversation_id)
        )
        conv = result.scalar_one_or_none()
        if not conv:
            return False
        await self._session.delete(conv)
        await self._session.flush()
        return True

    # ------------------------------------------------------------------
    # Message helpers
    # ------------------------------------------------------------------

    async def save_message(
        self,
        conversation_id: str,
        role: str,
        content: str,
        sources: Optional[List[Source]] = None,
        search_performed: bool = False,
    ) -> Message:
        sources_data = None
        if sources:
            sources_data = [s.model_dump() for s in sources]

        message = Message(
            id=str(uuid.uuid4()),
            conversation_id=conversation_id,
            role=role,
            content=content,
            sources=sources_data,
            search_performed=search_performed,
            created_at=datetime.now(timezone.utc),
        )
        self._session.add(message)
        await self._session.flush()

        # Update conversation updated_at
        conv_result = await self._session.execute(
            select(Conversation).where(Conversation.id == conversation_id)
        )
        conv = conv_result.scalar_one_or_none()
        if conv:
            conv.updated_at = datetime.now(timezone.utc)

        return message

    async def get_conversation_messages(
        self, conversation_id: str, limit: int = 10
    ) -> List[Message]:
        result = await self._session.execute(
            select(Message)
            .where(Message.conversation_id == conversation_id)
            .order_by(Message.created_at.desc())
            .limit(limit)
        )
        messages = list(reversed(result.scalars().all()))
        return messages

    # ------------------------------------------------------------------
    # Memory helpers
    # ------------------------------------------------------------------

    async def save_memory(
        self,
        conversation_id: str,
        message_id: Optional[str],
        content: str,
    ) -> Memory:
        keywords = _extract_keywords(content)
        memory = Memory(
            id=str(uuid.uuid4()),
            conversation_id=conversation_id,
            message_id=message_id,
            content=content,
            keywords=keywords,
            created_at=datetime.now(timezone.utc),
        )
        self._session.add(memory)
        await self._session.flush()
        return memory
