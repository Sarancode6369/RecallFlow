"""RecallFlow FastAPI application entry point."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from agent.llm_provider import GroqProvider
from agent.orchestrator import AgentOrchestrator
from api.chat import router as chat_router
from api.conversations import router as conversations_router
from api.memory import router as memory_router
from config import get_settings
from database.connection import get_engine
from database.migrations import create_tables
from search.tavily_search import TavilySearch

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown."""
    settings = get_settings()
    engine = get_engine()

    logger.info("Creating database tables...")
    await create_tables(engine)

    # Initialise shared dependencies if not set by test harness
    if getattr(app.state, "orchestrator", None) is None:
        llm = GroqProvider(
            api_key=settings.GROQ_API_KEY,
            model=settings.LLM_MODEL,
            fallback_models=settings.fallback_models_list,
        )
        search = TavilySearch(
            api_key=settings.TAVILY_API_KEY,
            max_results=settings.MAX_SEARCH_RESULTS,
        )
        orchestrator = AgentOrchestrator(llm=llm, search=search, settings=settings)
        app.state.llm = llm
        app.state.search = search
        app.state.orchestrator = orchestrator

    app.state.settings = settings

    logger.info("RecallFlow backend ready.")
    yield

    logger.info("RecallFlow backend shutting down.")
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="RecallFlow API",
        description="AI research assistant with persistent memory and web search.",
        version="1.0.0",
        lifespan=lifespan,
    )

    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Routers
    app.include_router(chat_router)
    app.include_router(conversations_router)
    app.include_router(memory_router)

    # Health check
    @app.get("/health", tags=["health"])
    async def health_check():
        return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}

    # Global exception handler
    @app.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception):
        logger.exception("Unhandled exception for %s %s: %s", request.method, request.url, exc)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected error occurred. Please try again."},
        )

    return app


def get_orchestrator(request: Request) -> AgentOrchestrator:
    return request.app.state.orchestrator


app = create_app()

if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
