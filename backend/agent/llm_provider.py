"""Groq LLM provider with tool-use, retries, model fallbacks, and streaming."""
from __future__ import annotations

import asyncio
import json
import logging
from typing import Any, AsyncGenerator, Dict, List, Optional

logger = logging.getLogger(__name__)


class GroqProvider:
    """Async-compatible wrapper around the Groq Python client with resilience."""

    def __init__(
        self,
        api_key: str,
        model: str = "openai/gpt-oss-120b",
        fallback_models: Optional[List[str]] = None,
    ) -> None:
        self._api_key = api_key.strip() if api_key else ""
        self._model = model.strip() if model else "openai/gpt-oss-120b"
        self._fallback_models = fallback_models or ["qwen/qwen3.8-27b", "openai/gpt-oss-20b"]
        self._client = None

    def _get_client(self):
        if self._client is None:
            if not self._api_key:
                raise ValueError("GROQ_API_KEY is missing or empty.")
            from groq import Groq
            self._client = Groq(api_key=self._api_key)
        return self._client

    @staticmethod
    def _sanitize_messages(messages: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Ensure all messages are clean dictionaries conforming strictly to API specs."""
        clean = []
        for msg in messages:
            if not isinstance(msg, dict):
                # If a raw SDK object was accidentally passed, convert it
                if hasattr(msg, "model_dump"):
                    msg = msg.model_dump(exclude_unset=True)
                else:
                    msg = dict(msg)

            role = msg.get("role")
            clean_msg: Dict[str, Any] = {"role": role}

            if "content" in msg:
                clean_msg["content"] = msg["content"]
            else:
                clean_msg["content"] = ""

            if role == "assistant" and clean_msg["content"] is None:
                clean_msg["content"] = ""

            if "tool_calls" in msg and msg["tool_calls"]:
                tool_calls = []
                for tc in msg["tool_calls"]:
                    if isinstance(tc, dict):
                        tool_calls.append(tc)
                    elif hasattr(tc, "model_dump"):
                        tool_calls.append(tc.model_dump(exclude_unset=True))
                clean_msg["tool_calls"] = tool_calls

            if role == "tool":
                clean_msg["tool_call_id"] = msg.get("tool_call_id", "")
                clean_msg["content"] = msg.get("content", "")

            clean.append(clean_msg)
        return clean

    async def chat_with_tools(
        self,
        messages: List[Dict[str, Any]],
        tools: Optional[List[Dict[str, Any]]] = None,
        tool_results: Optional[List[Dict[str, Any]]] = None,
        tool_choice: str = "auto",
        temperature: float = 0.5,
    ) -> Dict[str, Any]:
        """
        Call the Groq chat completion API with automatic retries and fallback models.

        Returns a dict: {content, tool_calls, finish_reason, model_used, error}
        """
        all_messages = self._sanitize_messages(messages)
        if tool_results:
            all_messages.extend(self._sanitize_messages(tool_results))

        models_to_try = [self._model] + [m for m in self._fallback_models if m != self._model]

        last_error_message = ""
        loop = asyncio.get_event_loop()

        for model_candidate in models_to_try:
            for attempt in range(2):  # retry once on transient errors
                try:
                    client = self._get_client()

                    kwargs: Dict[str, Any] = {
                        "model": model_candidate,
                        "messages": all_messages,
                        "temperature": temperature,
                        "max_tokens": 4096,
                    }
                    if tools:
                        kwargs["tools"] = tools
                        kwargs["tool_choice"] = tool_choice

                    response = await loop.run_in_executor(
                        None,
                        lambda: client.chat.completions.create(**kwargs),
                    )

                    choice = response.choices[0]
                    message = choice.message
                    finish_reason = choice.finish_reason

                    tool_calls_out: List[Dict[str, Any]] = []
                    if hasattr(message, "tool_calls") and message.tool_calls:
                        for tc in message.tool_calls:
                            try:
                                if isinstance(tc.function.arguments, str):
                                    args = json.loads(tc.function.arguments)
                                else:
                                    args = tc.function.arguments or {}
                            except (json.JSONDecodeError, TypeError):
                                args = {"query": str(tc.function.arguments)}

                            tool_calls_out.append(
                                {
                                    "id": tc.id,
                                    "type": "function",
                                    "function": {
                                        "name": tc.function.name,
                                        "arguments": args,
                                    },
                                }
                            )

                    content = message.content or ""
                    return {
                        "content": content,
                        "tool_calls": tool_calls_out,
                        "finish_reason": finish_reason,
                        "model_used": model_candidate,
                        "error": None,
                    }

                except Exception as exc:
                    err_str = str(exc)
                    logger.warning(
                        "GroqProvider error with model %s (attempt %d/2): %s",
                        model_candidate,
                        attempt + 1,
                        err_str,
                    )
                    last_error_message = err_str

                    # Check for rate limit or connection timeout
                    is_rate_limit = "429" in err_str or "rate_limit" in err_str.lower()
                    is_timeout = "timeout" in err_str.lower() or "connection" in err_str.lower()
                    is_not_found = "404" in err_str or "does not exist" in err_str.lower()

                    if is_not_found:
                        # Model not found on this account; break immediately to try next fallback
                        break

                    if (is_rate_limit or is_timeout) and attempt == 0:
                        await asyncio.sleep(1.0)
                        continue

                    # If this attempt failed, try next model candidate
                    break

        # If all candidates failed:
        logger.error("All Groq models failed. Last error: %s", last_error_message)
        error_explanation = self._categorize_error(last_error_message)
        return {
            "content": error_explanation,
            "tool_calls": [],
            "finish_reason": "error",
            "model_used": None,
            "error": last_error_message,
        }

    async def stream_chat(
        self,
        messages: List[Dict[str, Any]],
        temperature: float = 0.5,
    ) -> AsyncGenerator[str, None]:
        """Stream response tokens from Groq API."""
        clean_messages = self._sanitize_messages(messages)
        loop = asyncio.get_event_loop()

        def _get_stream():
            client = self._get_client()
            return client.chat.completions.create(
                model=self._model,
                messages=clean_messages,
                temperature=temperature,
                max_tokens=4096,
                stream=True,
            )

        stream = await loop.run_in_executor(None, _get_stream)
        for chunk in stream:
            if chunk.choices and chunk.choices[0].delta and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content

    def _categorize_error(self, err_msg: str) -> str:
        """Return clear, actionable explanation for debugging without exposing secrets."""
        msg_lower = err_msg.lower()
        if "401" in msg_lower or "unauthorized" in msg_lower or "api key" in msg_lower:
            return (
                "⚠️ **Groq Authentication Error**: The configured GROQ_API_KEY is invalid or missing. "
                "Please verify your key in `backend/.env`."
            )
        if "429" in msg_lower or "rate_limit" in msg_lower:
            return (
                "⚠️ **Groq Rate Limit Exceeded**: The Groq API rate limit has been reached for this key. "
                "Please wait a few moments and retry."
            )
        if "404" in msg_lower or "does not exist" in msg_lower:
            return (
                "⚠️ **Groq Model Not Found**: The requested LLM model was not found on your Groq account. "
                "RecallFlow will attempt to use supported models (openai/gpt-oss-120b, qwen/qwen3.8-27b)."
            )
        if "timeout" in msg_lower or "connection" in msg_lower:
            return (
                "⚠️ **Network Connection Timeout**: Could not connect to Groq API servers. "
                "Please check your internet connection and retry."
            )
        return (
            f"⚠️ **AI Service Error**: An error occurred while communicating with the AI service: {err_msg[:120]}"
        )
