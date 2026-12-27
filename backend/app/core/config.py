"""Application configuration loaded from environment variables / .env."""
from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # General
    app_env: Literal["development", "test", "production"] = "development"
    app_name: str = "CivicFix AI API"
    log_level: str = "INFO"

    # AI
    ai_mode: Literal["demo", "gemini"] = "demo"
    gemini_api_key: str = ""
    gemini_model: str = ""
    gemini_timeout_seconds: float = 45.0
    gemini_max_retries: int = 2
    agent_max_steps: int = 14

    # Supabase
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    jwt_secret: str = ""  # optional: legacy HS256 JWT secret for local token verification
    storage_bucket: str = "incident-images"
    signed_url_ttl_seconds: int = 3600

    # Data backend: "supabase" in all real environments; "memory" only for automated tests
    data_backend: Literal["supabase", "memory"] = "supabase"

    # HTTP
    frontend_url: str = "http://localhost:5173"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Uploads
    max_upload_mb: float = 5.0

    # Duplicate detection (documented in docs/architecture.md)
    duplicate_radius_m: float = Field(default=300.0, gt=0)
    duplicate_threshold: float = Field(default=0.55, ge=0, le=1)
    duplicate_likely_threshold: float = Field(default=0.75, ge=0, le=1)
    duplicate_window_days: int = Field(default=30, gt=0)

    # Stale "running" investigations older than this are considered crashed
    agent_run_stale_minutes: int = 10

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]
        if self.frontend_url and self.frontend_url.rstrip("/") not in origins:
            origins.append(self.frontend_url.rstrip("/"))
        return origins

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip() and self.gemini_model.strip())

    @property
    def effective_ai_mode(self) -> Literal["demo", "gemini"]:
        """GEMINI only when explicitly requested AND fully configured, otherwise DEMO."""
        return "gemini" if self.ai_mode == "gemini" and self.gemini_configured else "demo"

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_role_key)

    @property
    def max_upload_bytes(self) -> int:
        return int(self.max_upload_mb * 1024 * 1024)

    def config_issues(self) -> list[str]:
        """Human-readable list of missing / inconsistent settings (never includes values)."""
        issues: list[str] = []
        if self.data_backend == "supabase":
            if not self.supabase_url:
                issues.append("SUPABASE_URL is not set.")
            if not self.supabase_service_role_key:
                issues.append("SUPABASE_SERVICE_ROLE_KEY is not set (server-side key required for database access).")
            if not self.supabase_anon_key:
                issues.append("SUPABASE_ANON_KEY is not set (used for fallback token verification).")
        if self.ai_mode == "gemini" and not self.gemini_api_key:
            issues.append("AI_MODE=gemini but GEMINI_API_KEY is missing — running in DEMO mode instead.")
        if self.ai_mode == "gemini" and not self.gemini_model:
            issues.append("AI_MODE=gemini but GEMINI_MODEL is missing — running in DEMO mode instead.")
        if self.app_env == "production" and self.data_backend == "memory":
            issues.append("DATA_BACKEND=memory must never be used in production.")
        return issues


@lru_cache
def get_settings() -> Settings:
    return Settings()
