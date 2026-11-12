"""Pydantic schemas for RecallFlow API."""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class Source(BaseModel):
    title: str
    url: str
    content: str
    published_date: Optional[str] = None


class ChatRequest(BaseModel):
    conversation_id: Optional[str] = None
    message: str = Field(..., min_length=1, max_length=10000)


class ChatResponse(BaseModel):
    conversation_id: str
    message_id: str
    content: str
    sources: List[Source] = Field(default_factory=list)
    search_performed: bool = False
    created_at: datetime


class ConversationSummary(BaseModel):
    id: str
    title: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0

    model_config = {"from_attributes": True}


class MessageOut(BaseModel):
    id: str
    role: str
    content: str
    sources: Optional[List[Source]] = None
    search_performed: bool = False
    created_at: datetime

    model_config = {"from_attributes": True}


class MemoryOut(BaseModel):
    id: str
    content: str
    keywords: str
    created_at: datetime
    conversation_id: str

    model_config = {"from_attributes": True}


class DeleteResponse(BaseModel):
    success: bool
    message: str
