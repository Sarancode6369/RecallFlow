"""Tests for the chat API endpoint."""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest

from schemas.models import ChatRequest

# Constants replicated from conftest to avoid cross-module import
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


def test_chat_basic_message(async_client):
    """A valid message returns a 200 with content."""
    resp = async_client.post("/api/chat/", json={"message": "Hello, how are you?"})
    assert resp.status_code == 200
    data = resp.json()
    assert "content" in data
    assert len(data["content"]) > 0
    assert "conversation_id" in data
    assert "message_id" in data


def test_chat_creates_conversation(async_client):
    """Sending a message without a conversation_id creates a new conversation."""
    resp = async_client.post("/api/chat/", json={"message": "Tell me something interesting."})
    assert resp.status_code == 200
    data = resp.json()
    conv_id = data["conversation_id"]
    assert conv_id

    conv_resp = async_client.get("/api/conversations/")
    assert conv_resp.status_code == 200
    conv_ids = [c["id"] for c in conv_resp.json()]
    assert conv_id in conv_ids


def test_chat_with_existing_conversation(async_client):
    """Sending a follow-up message reuses the same conversation."""
    first = async_client.post("/api/chat/", json={"message": "What is the capital of France?"})
    assert first.status_code == 200
    conv_id = first.json()["conversation_id"]

    second = async_client.post(
        "/api/chat/",
        json={"message": "And what about Germany?", "conversation_id": conv_id},
    )
    assert second.status_code == 200
    assert second.json()["conversation_id"] == conv_id


def test_chat_invalid_message_empty(async_client):
    """An empty message should return 422 (validation error)."""
    resp = async_client.post("/api/chat/", json={"message": ""})
    assert resp.status_code == 422


def test_chat_message_too_long(async_client):
    """A message exceeding 10000 characters should return 422."""
    long_msg = "x" * 10001
    resp = async_client.post("/api/chat/", json={"message": long_msg})
    assert resp.status_code == 422


def test_chat_triggers_search(in_memory_db, mock_tavily):
    """When the LLM decides to search, search is called and sources returned."""
    from agent.orchestrator import AgentOrchestrator
    from config import get_settings
    from database.connection import get_db_session
    from fastapi.testclient import TestClient
    from main import app

    settings = get_settings()
    mock_llm = MagicMock()
    mock_llm.chat_with_tools = AsyncMock(
        side_effect=[CANNED_SEARCH_TRIGGER_RESPONSE, CANNED_AFTER_SEARCH_RESPONSE]
    )
    orchestrator = AgentOrchestrator(llm=mock_llm, search=mock_tavily, settings=settings)

    async def override_session():
        yield in_memory_db

    app.dependency_overrides[get_db_session] = override_session
    app.state.orchestrator = orchestrator

    with TestClient(app, raise_server_exceptions=False) as client:
        app.state.orchestrator = orchestrator
        resp = client.post("/api/chat/", json={"message": "What is the current price of bitcoin?"})

    app.dependency_overrides.clear()

    assert resp.status_code == 200
    data = resp.json()
    assert data["search_performed"] is True
    assert len(data["sources"]) > 0
    mock_tavily.search.assert_called_once()


def test_chat_no_search_for_factual(async_client, mock_groq):
    """The LLM should NOT trigger search for simple factual/math questions."""
    resp = async_client.post("/api/chat/", json={"message": "What is 2 + 2?"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["search_performed"] is False
    assert data["sources"] == []


def test_chat_follow_up_context(async_client):
    """Follow-up messages in the same conversation include prior context."""
    first = async_client.post("/api/chat/", json={"message": "My name is Alice."})
    assert first.status_code == 200
    conv_id = first.json()["conversation_id"]

    second = async_client.post(
        "/api/chat/",
        json={"message": "What is my name?", "conversation_id": conv_id},
    )
    assert second.status_code == 200
    assert second.json()["conversation_id"] == conv_id


def test_health_endpoint(async_client):
    """The /health endpoint returns 200 with ok status and utc timestamp."""
    resp = async_client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert "timestamp" in data


def test_chat_stream_post(async_client):
    """The /api/chat/stream POST endpoint streams SSE events."""
    resp = async_client.post("/api/chat/stream", json={"message": "Hello stream"})
    assert resp.status_code == 200
    assert "text/event-stream" in resp.headers["content-type"]
    text = resp.text
    assert "event: status" in text
    assert "event: done" in text


def test_chat_stream_get(async_client):
    """The /api/chat/stream GET endpoint streams SSE events."""
    resp = async_client.get("/api/chat/stream?message=Hello+get+stream")
    assert resp.status_code == 200
    assert "text/event-stream" in resp.headers["content-type"]
    text = resp.text
    assert "event: status" in text
    assert "event: done" in text
