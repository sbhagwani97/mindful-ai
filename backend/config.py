"""Application settings loaded from environment variables and .env."""

from functools import lru_cache
from pathlib import Path
from typing import Literal, Optional

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Mindful AI backend configuration."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "sqlite:///./mindful_ai.db"
    supabase_url: Optional[str] = "https://uahcxvjhdsvwunantcou.supabase.co"
    supabase_publishable_key: Optional[str] = None

    jwt_secret_key: str = "dev-secret-change-in-production"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 1440

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    openai_api_key: Optional[str] = Field(
        default=None,
        validation_alias=AliasChoices("OPENAI_API_KEY", "OPEN_AI_KEY"),
    )
    openai_chat_model: str = "gpt-6-luna"
    openai_tts_model: str = "gpt-4o-mini-tts"
    openai_tts_default_voice: str = "cedar"

    audio_dir: str = "./audio"

    @property
    def normalized_database_url(self) -> str:
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://") and "+psycopg" not in url.split("://", 1)[0]:
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        return url

    @property
    def database_provider(self) -> Literal["supabase", "postgresql", "sqlite"]:
        low = self.normalized_database_url.lower()
        if "supabase" in low:
            return "supabase"
        if low.startswith("postgresql"):
            return "postgresql"
        return "sqlite"

    @property
    def cors_origins_list(self) -> list[str]:
        origins = [item.strip() for item in self.cors_origins.split(",") if item.strip()]
        if not origins or "*" in origins:
            return ["http://localhost:3000", "http://127.0.0.1:3000"]
        if any("localhost" in o or "127.0.0.1" in o for o in origins):
            for dev_origin in ("http://localhost:3000", "http://127.0.0.1:3000"):
                if dev_origin not in origins:
                    origins.append(dev_origin)
        return origins

    @property
    def audio_path(self) -> Path:
        return Path(self.audio_dir).resolve()


@lru_cache
def get_settings() -> Settings:
    return Settings()
