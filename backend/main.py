"""FastAPI entrypoint for Mindful AI v2.0."""

from contextlib import asynccontextmanager
import logging
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings
from database import init_db
from routers import ai, auth, connections, health, sessions

logger = logging.getLogger("mindful_ai")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    if not os.environ.get("VERCEL"):
        settings.audio_path.mkdir(parents=True, exist_ok=True)
    if settings.jwt_secret_key == "dev-secret-change-in-production":
        logger.warning("Using default JWT_SECRET_KEY; set a secure random secret in .env for production.")
    init_db()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    application = FastAPI(
        title="Mindful AI API",
        version="2.0.0",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Accept"],
    )

    application.include_router(health.router)
    application.include_router(auth.router)
    application.include_router(sessions.router)
    application.include_router(connections.router)
    application.include_router(ai.router)
    return application


app = create_app()
