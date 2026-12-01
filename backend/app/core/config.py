from functools import lru_cache
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "ChatHub - Multiple Client Chat Room"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False

    DATABASE_URL: str = "sqlite:///./chathub.db"

    JWT_SECRET_KEY: str = "dev-only-insecure-secret-change-in-production-32chars"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    MAX_MESSAGE_LENGTH: int = 4000
    AUTH_RATE_LIMIT_PER_MINUTE: int = 20
    MESSAGE_RATE_LIMIT_PER_MINUTE: int = 120
    SEED_SAMPLE_DATA: bool = True

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @field_validator("JWT_SECRET_KEY")
    @classmethod
    def validate_secret_length(cls, value: str) -> str:
        if len(value) < 16:
            raise ValueError("JWT_SECRET_KEY must be at least 16 characters long")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
