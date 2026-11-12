"""Response formatting utilities."""
from __future__ import annotations

import re
from typing import List

from schemas.models import Source


def format_response(content: str, sources: List[Source]) -> str:
    """Append citation footnotes to the response if sources are present."""
    if not sources:
        return content

    citations = "\n\n---\n**Sources:**\n"
    for i, source in enumerate(sources, start=1):
        title = source.title or source.url
        citations += f"{i}. [{title}]({source.url})"
        if source.published_date:
            citations += f" *(published: {source.published_date})*"
        citations += "\n"

    return content.rstrip() + citations


def extract_title(message: str) -> str:
    """Create a conversation title from the first user message (max 60 chars)."""
    # Remove markdown formatting, URLs, and extra whitespace
    cleaned = re.sub(r"https?://\S+", "", message)
    cleaned = re.sub(r"[`*_#>~\[\]()]", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    if len(cleaned) <= 60:
        return cleaned or "New Conversation"

    # Try to cut at a word boundary
    truncated = cleaned[:60]
    last_space = truncated.rfind(" ")
    if last_space > 30:
        truncated = truncated[:last_space]

    return truncated + "…"
