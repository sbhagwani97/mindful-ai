"""Health check endpoints."""

from fastapi import APIRouter

from config import get_settings
from schemas import HealthResponse
from services.openai_service import PLACEHOLDER_KEYS

router = APIRouter(tags=["health"])


def _build_health() -> HealthResponse:
    settings = get_settings()
    key = (settings.openai_api_key or "").strip()
    return HealthResponse(
        status="ok",
        ai_ready=key not in PLACEHOLDER_KEYS,
    )


@router.get("/health", response_model=HealthResponse)
def health_root() -> HealthResponse:
    return _build_health()


@router.get("/api/health", response_model=HealthResponse)
def health_api() -> HealthResponse:
    return _build_health()
