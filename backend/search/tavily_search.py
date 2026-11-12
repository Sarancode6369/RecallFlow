"""Tavily web search integration."""
from __future__ import annotations

import asyncio
import logging
from typing import List, Optional

from schemas.models import Source

logger = logging.getLogger(__name__)


class TavilySearch:
    """Wraps the Tavily Python client for async-safe web search."""

    def __init__(self, api_key: str, max_results: int = 5) -> None:
        self._api_key = api_key.strip() if api_key else ""
        self._max_results = max_results
        self._client = None
        self.last_error: Optional[str] = None

    def _get_client(self):
        if self._client is None:
            if not self._api_key:
                raise ValueError("TAVILY_API_KEY is missing or empty.")
            from tavily import TavilyClient  # lazy import
            self._client = TavilyClient(api_key=self._api_key)
        return self._client

    async def search(self, query: str) -> List[Source]:
        """Search the web for the given query. Returns empty list on any failure."""
        self.last_error = None
        cleaned_query = query.strip() if query else ""
        if not cleaned_query:
            return []

        if not self._api_key:
            self.last_error = "TAVILY_API_KEY is not configured in backend/.env."
            logger.warning("Tavily search skipped: %s", self.last_error)
            return []

        try:
            loop = asyncio.get_event_loop()
            client = self._get_client()

            # Tavily client is synchronous; run in executor to avoid blocking the event loop
            response = await loop.run_in_executor(
                None,
                lambda: client.search(
                    query=cleaned_query,
                    max_results=self._max_results,
                    search_depth="advanced",
                    include_answer=False,
                ),
            )

            sources: List[Source] = []
            results = response.get("results", []) if isinstance(response, dict) else []
            for result in results:
                title = (result.get("title") or "Untitled Source").strip()
                url = (result.get("url") or "").strip()
                content = (result.get("content") or "").strip()
                pub_date = result.get("published_date")
                if pub_date:
                    pub_date = str(pub_date).strip()

                if url:
                    sources.append(
                        Source(
                            title=title,
                            url=url,
                            content=content,
                            published_date=pub_date,
                        )
                    )
            return sources

        except Exception as exc:
            self.last_error = f"Tavily search failed: {exc}"
            logger.error("Tavily search exception for query %r: %s", query, exc)
            return []
