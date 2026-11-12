"""Application configuration using pydantic-settings."""
from __future__ import annotations

import os
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parent
_DEFAULT_DB_PATH = _BACKEND_DIR / "recallflow.db"
_DEFAULT_DB_URL = f"sqlite+aiosqlite:///{_DEFAULT_DB_PATH.as_posix()}"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # API Keys
    GROQ_API_KEY: str = ""
    TAVILY_API_KEY: str = ""

    # LLM Configuration
    # Supported Groq models: openai/gpt-oss-120b, qwen/qwen3.8-27b, openai/gpt-oss-20b
    LLM_MODEL: str = "openai/gpt-oss-120b"
    LLM_FALLBACK_MODELS: str = "qwen/qwen3.8-27b,openai/gpt-oss-20b"
    LLM_PROVIDER: str = "groq"

    # Database: Absolute path to ensure stability regardless of working directory
    DATABASE_URL: str = _DEFAULT_DB_URL

    # Feature limits
    MAX_SEARCH_RESULTS: int = 5
    MAX_CONTEXT_MESSAGES: int = 10
    MAX_MEMORY_RESULTS: int = 5

    # CORS
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"

    @property
    def cors_origins_list(self) -> List[str]:
        """Return CORS_ORIGINS as a list of strings."""
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def fallback_models_list(self) -> List[str]:
        """Return fallback models list."""
        return [m.strip() for m in self.LLM_FALLBACK_MODELS.split(",") if m.strip()]


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings
