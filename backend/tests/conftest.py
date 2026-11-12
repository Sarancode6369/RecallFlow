"""pytest configuration and shared fixtures for RecallFlow tests."""
from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timezone
from typing import AsyncGenerator
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import pytest_asyncio
from fastapi.testclient import TestClient
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from database.connection import get_db_session
from database.migrations import create_tables
from database.models import Base
from schemas.models import Source

# ---------------------------------------------------------------------------
# Event-loop fixture (required for pytest-asyncio)
# ---------------------------------------------------------------------------


@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


# ---------------------------------------------------------------------------
# In-memory SQLite engine and session
# ---------------------------------------------------------------------------

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"


@pytest_asyncio.fixture(scope="session")
async def in_memory_engine():
    engine = create_async_engine(TEST_DATABASE_URL, echo=False)
    await create_tables(engine)
    yield engine
    await engine.dispose()


@pytest_asyncio.fixture
async def in_memory_db(in_memory_engine) -> AsyncGenerator[AsyncSession, None]:
    factory = async_sessionmaker(
        bind=in_memory_engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autocommit=False,
        autoflush=False,
    )
    async with factory() as session:
        yield session
        await session.rollback()


# ---------------------------------------------------------------------------
# Mock LLM provider
# ---------------------------------------------------------------------------

CANNED_RESPONSE = {
    "content": "This is a canned test response from the mock LLM.",
    "tool_calls": [],
    "finish_reason": "stop",
    "_raw_message": None,
}

CANNED_SEARCH_TRIGGER_RESPONSE = {
    "content": "",
    "tool_calls": [
        {
            "id": "call_test_123",
            "type": "function",
            "function": {
                "name": "web_search",
                "arguments": {"query": "current price of bitcoin"},
            },
        }
    ],
    "finish_reason": "tool_calls",
    "_raw_message": None,
}

CANNED_AFTER_SEARCH_RESPONSE = {
    "content": "Based on web search results, the current price of Bitcoin is approximately $95,000.",
    "tool_calls": [],
    "finish_reason": "stop",
    "_raw_message": None,
}


@pytest.fixture
def mock_groq():
    provider = MagicMock()
    provider.chat_with_tools = AsyncMock(return_value=CANNED_RESPONSE)
    return provider


@pytest.fixture
def mock_groq_with_search():
    provider = MagicMock()
    # First call triggers search, second call returns answer
    provider.chat_with_tools = AsyncMock(
        side_effect=[CANNED_SEARCH_TRIGGER_RESPONSE, CANNED_AFTER_SEARCH_RESPONSE]
    )
    return provider


# ---------------------------------------------------------------------------
# Mock Tavily search
# ---------------------------------------------------------------------------

SAMPLE_SOURCES = [
    Source(
        title="CoinMarketCap - Bitcoin Price",
        url="https://coinmarketcap.com/currencies/bitcoin/",
        content="Bitcoin (BTC) price today is $95,000.",
        published_date="2024-01-15",
    )
]


@pytest.fixture
def mock_tavily():
    searcher = MagicMock()
    searcher.search = AsyncMock(return_value=SAMPLE_SOURCES)
    return searcher


@pytest.fixture
def mock_tavily_empty():
    searcher = MagicMock()
    searcher.search = AsyncMock(return_value=[])
    return searcher


# ---------------------------------------------------------------------------
# FastAPI test client with dependency overrides
# ---------------------------------------------------------------------------


@pytest.fixture
def async_client(in_memory_db, mock_groq, mock_tavily):
    from agent.orchestrator import AgentOrchestrator
    from config import get_settings
    from main import app

    settings = get_settings()
    orchestrator = AgentOrchestrator(llm=mock_groq, search=mock_tavily, settings=settings)

    async def override_session():
        yield in_memory_db

    app.dependency_overrides[get_db_session] = override_session
    app.state.orchestrator = orchestrator

    with TestClient(app, raise_server_exceptions=False) as client:
        yield client

    app.dependency_overrides.clear()
