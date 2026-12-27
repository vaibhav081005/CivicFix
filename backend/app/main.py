"""CivicFix AI FastAPI application entrypoint."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.core.logging import setup_logging
from app.routes.agent import agent_router
from app.routes.dashboard import dashboard_router
from app.routes.incidents import incidents_router
from app.routes.org import departments_router, teams_router
from app.routes.profile_notifications import notifications_router, profile_router
from app.routes.public import public_router
from app.routes.work_orders import work_orders_router

logger = logging.getLogger("civicfix.main")


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    setup_logging(settings.log_level)
    logger.info(
        "Starting %s (env=%s, data_backend=%s, ai_mode=%s, effective_ai_mode=%s)",
        settings.app_name,
        settings.app_env,
        settings.data_backend,
        settings.ai_mode,
        settings.effective_ai_mode,
    )
    for issue in settings.config_issues():
        logger.warning("CONFIG: %s", issue)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="CivicFix AI API",
        version="1.0.0",
        description=(
            "AI-Powered Smart Civic Issue Investigation and Resolution Coordination Platform "
            "(hackathon prototype — simulated municipal departments and teams)."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    register_error_handlers(app)

    @app.get("/health", tags=["system"])
    def health():
        s = get_settings()
        return {
            "status": "ok",
            "service": s.app_name,
            "env": s.app_env,
            "ai_mode": s.ai_mode,
            "effective_ai_mode": s.effective_ai_mode,
            "gemini_configured": s.gemini_configured,
            "supabase_configured": s.supabase_configured,
            "data_backend": s.data_backend,
            "config_warnings": s.config_issues(),
        }

    api = APIRouter(prefix="/api/v1")
    api.include_router(profile_router)
    api.include_router(notifications_router)
    api.include_router(incidents_router)
    api.include_router(agent_router)
    api.include_router(departments_router)
    api.include_router(teams_router)
    api.include_router(work_orders_router)
    api.include_router(dashboard_router)
    api.include_router(public_router)
    app.include_router(api)

    return app


app = create_app()
