"""Memory API router."""
from __future__ import annotations

import logging
import re
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database.connection import get_db_session
from database.models import Memory
from memory.retriever import MemoryRetriever
from schemas.models import DeleteResponse, MemoryOut

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/memory", tags=["memory"])


@router.get("/timeline", response_model=List[MemoryOut])
async def get_memory_timeline(
    limit: int = Query(default=50, ge=1, le=200),
    session: AsyncSession = Depends(get_db_session),
) -> List[MemoryOut]:
    """Return the most recent memories across all conversations."""
    retriever = MemoryRetriever(session)
    return await retriever.get_memory_timeline(limit=limit)


@router.get("/search", response_model=List[MemoryOut])
async def search_memories(
    q: str = Query(..., min_length=1, description="Search query"),
    limit: int = Query(default=10, ge=1, le=100),
    session: AsyncSession = Depends(get_db_session),
) -> List[MemoryOut]:
    """Search memories using TF-IDF similarity."""
    retriever = MemoryRetriever(session)
    memories = await retriever.retrieve_relevant(
        query=q,
        current_conversation_id="",  # search across all conversations
        limit=limit,
    )
    return [
        MemoryOut(
            id=m.id,
            content=m.content,
            keywords=m.keywords,
            created_at=m.created_at,
            conversation_id=m.conversation_id,
        )
        for m in memories
    ]


@router.delete("/{memory_id}", response_model=DeleteResponse)
async def delete_memory(
    memory_id: str,
    session: AsyncSession = Depends(get_db_session),
) -> DeleteResponse:
    """Delete a specific memory entry."""
    result = await session.execute(select(Memory).where(Memory.id == memory_id))
    memory = result.scalar_one_or_none()
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found")
    await session.delete(memory)
    await session.commit()
    return DeleteResponse(success=True, message=f"Memory {memory_id} deleted.")
