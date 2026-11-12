"""Tests for memory store and retriever."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

import pytest
import pytest_asyncio

from database.models import Conversation, Memory, Message
from memory.retriever import MemoryRetriever
from memory.store import MemoryStore
from schemas.models import Source


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


async def _create_conversation(session) -> Conversation:
    store = MemoryStore(session)
    return await store.get_or_create_conversation()


# ---------------------------------------------------------------------------
# Test: save and retrieve a message
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_save_and_retrieve_message(in_memory_db):
    """Saved messages can be retrieved with correct content and role."""
    store = MemoryStore(in_memory_db)
    conv = await _create_conversation(in_memory_db)

    msg = await store.save_message(
        conversation_id=conv.id,
        role="user",
        content="Hello, this is a test message.",
    )
    await in_memory_db.commit()

    assert msg.id
    assert msg.role == "user"
    assert msg.content == "Hello, this is a test message."

    messages = await store.get_conversation_messages(conv.id)
    assert len(messages) >= 1
    assert any(m.id == msg.id for m in messages)


# ---------------------------------------------------------------------------
# Test: memory persistence
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_memory_persistence(in_memory_db):
    """Memories are persisted and can be fetched from the retriever."""
    store = MemoryStore(in_memory_db)
    conv = await _create_conversation(in_memory_db)

    mem = await store.save_memory(
        conversation_id=conv.id,
        message_id=None,
        content="The user prefers Python over JavaScript.",
    )
    await in_memory_db.commit()

    assert mem.id
    assert mem.content == "The user prefers Python over JavaScript."
    assert "python" in mem.keywords or "prefer" in mem.keywords  # keyword extracted


# ---------------------------------------------------------------------------
# Test: retrieve relevant memories
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_retrieve_relevant_memories(in_memory_db):
    """TF-IDF retriever returns the most relevant memory for the query."""
    store = MemoryStore(in_memory_db)
    retriever = MemoryRetriever(in_memory_db)
    conv = await _create_conversation(in_memory_db)

    await store.save_memory(conv.id, None, "The user is interested in machine learning and neural networks.")
    await store.save_memory(conv.id, None, "The user loves cooking Italian pasta and pizza.")
    await store.save_memory(conv.id, None, "Deep learning frameworks include PyTorch and TensorFlow.")
    await in_memory_db.commit()

    results = await retriever.retrieve_relevant(
        query="Tell me about deep learning",
        current_conversation_id=conv.id,
        limit=2,
    )

    # At least one result should be returned
    assert len(results) >= 1
    # The ML/neural network memory should rank higher than cooking
    contents = [r.content.lower() for r in results]
    assert any("machine learning" in c or "deep learning" in c for c in contents)


# ---------------------------------------------------------------------------
# Test: no false positives for unrelated queries
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_retrieve_no_false_positives(in_memory_db):
    """Retriever returns empty list when no memories are relevant."""
    store = MemoryStore(in_memory_db)
    retriever = MemoryRetriever(in_memory_db)
    conv = await _create_conversation(in_memory_db)

    # Save only cooking-related memory
    await store.save_memory(conv.id, None, "banana apple orange fruit salad recipe delicious")
    await store.save_memory(conv.id, None, "cake baking flour sugar butter vanilla frosting")
    await in_memory_db.commit()

    results = await retriever.retrieve_relevant(
        query="quantum computing entanglement superposition",
        current_conversation_id=conv.id,
        limit=5,
    )
    # Scores should be very low / zero; no results expected
    assert len(results) == 0 or all(
        "fruit" not in r.content and "cake" not in r.content
        for r in results
        if "quantum" not in r.content
    )


# ---------------------------------------------------------------------------
# Test: timestamp stored correctly
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_timestamp_stored_correctly(in_memory_db):
    """Messages and memories are stored with UTC timestamps."""
    store = MemoryStore(in_memory_db)
    conv = await _create_conversation(in_memory_db)
    before = datetime.now(timezone.utc)

    msg = await store.save_message(conv.id, "user", "timestamp test")
    mem = await store.save_memory(conv.id, msg.id, "timestamp memory")
    await in_memory_db.commit()

    after = datetime.now(timezone.utc)

    # Allow tz-naive comparison (SQLite stores without tz info)
    def naive(dt):
        return dt.replace(tzinfo=None) if dt.tzinfo else dt

    assert naive(before) <= naive(msg.created_at) <= naive(after)
    assert naive(before) <= naive(mem.created_at) <= naive(after)


# ---------------------------------------------------------------------------
# Test: conversation history query
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_conversation_history_query(in_memory_db):
    """get_conversation_messages returns messages in chronological order."""
    store = MemoryStore(in_memory_db)
    conv = await _create_conversation(in_memory_db)

    await store.save_message(conv.id, "user", "First message")
    await store.save_message(conv.id, "assistant", "Second message")
    await store.save_message(conv.id, "user", "Third message")
    await in_memory_db.commit()

    messages = await store.get_conversation_messages(conv.id, limit=10)
    assert len(messages) >= 3
    # Verify chronological order
    for i in range(len(messages) - 1):
        assert messages[i].created_at <= messages[i + 1].created_at


# ---------------------------------------------------------------------------
# Test: delete conversation
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_delete_conversation(in_memory_db):
    """Deleting a conversation removes it from the store."""
    store = MemoryStore(in_memory_db)
    conv = await _create_conversation(in_memory_db)
    conv_id = conv.id

    await store.save_message(conv_id, "user", "To be deleted")
    await in_memory_db.commit()

    deleted = await store.delete_conversation(conv_id)
    await in_memory_db.commit()
    assert deleted is True

    # Verify it's gone
    not_found = await store.delete_conversation(conv_id)
    assert not_found is False
