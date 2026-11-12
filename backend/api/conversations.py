"""Conversations API router."""
from __future__ import annotations

import logging
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database.connection import get_db_session
from database.models import Message
from memory.store import MemoryStore
from schemas.models import ConversationSummary, DeleteResponse, MessageOut, Source

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


@router.get("/", response_model=List[ConversationSummary])
async def list_conversations(
    session: AsyncSession = Depends(get_db_session),
) -> List[ConversationSummary]:
    """List all conversations ordered by most recently updated."""
    store = MemoryStore(session)
    return await store.get_all_conversations()


@router.get("/{conversation_id}/messages", response_model=List[MessageOut])
async def get_conversation_messages(
    conversation_id: str,
    session: AsyncSession = Depends(get_db_session),
) -> List[MessageOut]:
    """Return all messages for a specific conversation."""
    result = await session.execute(
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
    )
    messages = result.scalars().all()

    output = []
    for msg in messages:
        sources = None
        if msg.sources:
            sources = [Source(**s) for s in msg.sources]
        output.append(
            MessageOut(
                id=msg.id,
                role=msg.role,
                content=msg.content,
                sources=sources,
                search_performed=msg.search_performed,
                created_at=msg.created_at,
            )
        )
    return output


@router.delete("/{conversation_id}", response_model=DeleteResponse)
async def delete_conversation(
    conversation_id: str,
    session: AsyncSession = Depends(get_db_session),
) -> DeleteResponse:
    """Delete a conversation and all its messages/memories."""
    store = MemoryStore(session)
    deleted = await store.delete_conversation(conversation_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found")
    await session.commit()
    return DeleteResponse(success=True, message=f"Conversation {conversation_id} deleted.")
