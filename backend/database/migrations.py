"""Database migrations - create tables and indexes."""
from __future__ import annotations

import logging

from sqlalchemy.ext.asyncio import AsyncEngine

from database.models import Base

logger = logging.getLogger(__name__)


async def create_tables(engine: AsyncEngine) -> None:
    """Create all database tables and indexes if they don't exist."""
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        logger.info("Database tables created successfully.")
    except Exception as exc:
        logger.exception("Failed to create database tables: %s", exc)
        raise
