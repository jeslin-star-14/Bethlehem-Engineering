"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the authentication and administration API."""

    app_name: str = "Bethlehem Engineering EduServe Portal API"
    api_v1_prefix: str = "/api/v1"
    database_url: str = "sqlite:///./bethlehem_portal.db"
    jwt_secret_key: str = "dev-only-secret-key-replace-in-production-bethlehem-2026"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 480
    google_client_id: str = ""
    dev_simple_student_login: bool = True
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins into a clean list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
