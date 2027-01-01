"""Settings read from environment variables (and `.env` when present).

Secrets such as the database password and the Gemini key never live in code (NFR12).
"""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "cohendrix"
    postgres_user: str = "cohendrix"
    postgres_password: SecretStr = SecretStr("")
    # Keep a run record of every edit request (FR18). Needs the database: when it cannot
    # be reached, edit requests are refused. Every deployment must set this to true.
    record_runs: bool = False

    gemini_api_key: SecretStr = SecretStr("")
    # One key for Claude, Grok, GPT and others (https://openrouter.ai/keys).
    openrouter_api_key: SecretStr = SecretStr("")

    # Deployment access key (NFR17), checked on every route except /health. Empty means
    # the server refuses those routes, so a deployment cannot run open by accident.
    access_key: SecretStr = SecretStr("")
    # Browser origins allowed to call the API, comma-separated (Vite dev server, Docker client).
    cors_origins: str = "http://localhost:5173,http://localhost:8080"
    # Largest accepted sketch upload, in bytes.
    max_upload_bytes: int = 2 * 1024 * 1024

    # LLM gateway (S1-05). The mock is the default so nothing spends the budget by accident.
    llm_provider: Literal["mock", "litellm"] = "mock"
    llm_model: str = "gemini/gemini-3.5-flash-lite"
    # The longest one LLM call may take in total, only as a guard. Quality comes before speed
    # for now, so this is far above the 60 s of NFR2 (ADR 0017).
    llm_timeout_s: float = 300.0
    # How long the model thinks before it answers. "high" gave the best edits (ADR 0017); at
    # "low" the small Gemini models get note times wrong.
    llm_reasoning_effort: Literal["low", "medium", "high"] = "high"
    llm_mock_replies_dir: Path | None = None

    @field_validator("llm_mock_replies_dir", mode="before")
    @classmethod
    def _empty_is_none(cls, value: object) -> object:
        return None if value == "" else value

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def database_url(self) -> URL:
        return URL.create(
            "postgresql+psycopg",
            username=self.postgres_user,
            password=self.postgres_password.get_secret_value(),
            host=self.postgres_host,
            port=self.postgres_port,
            database=self.postgres_db,
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
