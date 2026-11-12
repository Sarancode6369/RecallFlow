"""Tests for TavilySearch."""
from __future__ import annotations

import pytest
import pytest_asyncio
from unittest.mock import AsyncMock, MagicMock, patch

from schemas.models import Source
from search.tavily_search import TavilySearch


@pytest.mark.asyncio
async def test_search_returns_sources():
    """search() returns a list of Source objects on success."""
    searcher = TavilySearch(api_key="fake_key", max_results=3)

    mock_response = {
        "results": [
            {
                "title": "Python 3.13 Release",
                "url": "https://python.org/release/3.13",
                "content": "Python 3.13 was released with new features.",
                "published_date": "2024-10-01",
            },
            {
                "title": "Official Python Blog",
                "url": "https://blog.python.org",
                "content": "Official news from the Python team.",
                "published_date": None,
            },
        ]
    }

    with patch.object(searcher, "_get_client") as mock_get_client:
        mock_client = MagicMock()
        mock_client.search.return_value = mock_response
        mock_get_client.return_value = mock_client

        results = await searcher.search("Python 3.13 features")

    assert len(results) == 2
    assert isinstance(results[0], Source)
    assert results[0].title == "Python 3.13 Release"
    assert results[0].url == "https://python.org/release/3.13"
    assert results[1].published_date is None


@pytest.mark.asyncio
async def test_search_handles_failure_gracefully():
    """search() returns empty list when the API call raises an exception."""
    searcher = TavilySearch(api_key="fake_key", max_results=5)

    with patch.object(searcher, "_get_client") as mock_get_client:
        mock_client = MagicMock()
        mock_client.search.side_effect = Exception("Network error")
        mock_get_client.return_value = mock_client

        results = await searcher.search("some query")

    assert results == []


@pytest.mark.asyncio
async def test_search_empty_query():
    """search() returns empty list for empty / whitespace-only query."""
    searcher = TavilySearch(api_key="fake_key", max_results=5)
    results = await searcher.search("")
    assert results == []

    results2 = await searcher.search("   ")
    assert results2 == []


@pytest.mark.asyncio
async def test_search_formats_source_correctly():
    """Sources returned have the correct fields populated."""
    searcher = TavilySearch(api_key="fake_key", max_results=1)

    mock_response = {
        "results": [
            {
                "title": "Test Title",
                "url": "https://example.com",
                "content": "Some content snippet here.",
                "published_date": "2024-06-15",
            }
        ]
    }

    with patch.object(searcher, "_get_client") as mock_get_client:
        mock_client = MagicMock()
        mock_client.search.return_value = mock_response
        mock_get_client.return_value = mock_client

        results = await searcher.search("test")

    assert len(results) == 1
    src = results[0]
    assert src.title == "Test Title"
    assert src.url == "https://example.com"
    assert src.content == "Some content snippet here."
    assert src.published_date == "2024-06-15"


@pytest.mark.asyncio
async def test_search_no_api_key_returns_empty():
    """search() returns empty list when TAVILY_API_KEY is not set."""
    searcher = TavilySearch(api_key="", max_results=5)
    results = await searcher.search("anything")
    assert results == []
