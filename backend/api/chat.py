"""Chat API router with streaming and non-streaming endpoints."""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from database.connection import get_db_session
from schemas.models import ChatRequest, ChatResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("/", response_model=ChatResponse)
async def chat(
    request: Request,
    body: ChatRequest,
    session: AsyncSession = Depends(get_db_session),
) -> ChatResponse:
    """Process a chat message and return the AI response."""
    orchestrator = request.app.state.orchestrator
    try:
        response = await orchestrator.process_message(
            user_message=body.message,
            conversation_id=body.conversation_id,
            session=session,
        )
        return response
    except Exception as exc:
        logger.exception("Error processing chat message: %s", exc)
        raise HTTPException(
            status_code=500,
            detail=f"Error processing research query: {str(exc)}",
        ) from exc


@router.post("/stream")
async def stream_chat_post(
    request: Request,
    body: ChatRequest,
    session: AsyncSession = Depends(get_db_session),
):
    """Server-Sent Events (SSE) streaming endpoint via POST."""
    orchestrator = request.app.state.orchestrator
    return StreamingResponse(
        orchestrator.stream_message(
            user_message=body.message,
            conversation_id=body.conversation_id,
            session=session,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/stream")
async def stream_chat_get(
    request: Request,
    message: str = Query(..., min_length=1, max_length=10000),
    conversation_id: Optional[str] = Query(None),
    session: AsyncSession = Depends(get_db_session),
):
    """Server-Sent Events (SSE) streaming endpoint via GET for EventSource clients."""
    orchestrator = request.app.state.orchestrator
    return StreamingResponse(
        orchestrator.stream_message(
            user_message=message,
            conversation_id=conversation_id,
            session=session,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
