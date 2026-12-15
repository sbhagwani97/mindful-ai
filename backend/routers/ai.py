"""Streaming AI meditation, multi-turn reflection, and authenticated TTS audio endpoints."""

from collections.abc import AsyncIterator
import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse, Response, StreamingResponse
from sqlalchemy.orm import Session

from auth import get_current_user
from config import get_settings
from database import SessionLocal, get_db
from models import MindfulnessSession, User, utcnow
from schemas import (
    AudioGenerateRequest,
    AudioGenerateResponse,
    MeditationStreamRequest,
    ReflectionStreamRequest,
    SessionOut,
    normalize_voice,
)
from services.openai_service import OpenAINotConfiguredError, OpenAIService

router = APIRouter(prefix="/api", tags=["ai"])


def get_session_maker():
    """Return sessionmaker for post-stream persistence (overridable in tests)."""
    return SessionLocal


def get_openai_service() -> OpenAIService:
    """Dependency constructing OpenAIService (overridable in tests)."""
    try:
        return OpenAIService()
    except OpenAINotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


def _sse_event(event_name: str, payload: dict) -> str:
    return f"event: {event_name}\ndata: {json.dumps(payload)}\n\n"


def _safe_delete_audio(audio_dir: Path, filename: str | None) -> None:
    if not filename:
        return
    base = audio_dir.resolve()
    target = (base / filename).resolve()
    if target.parent == base and target.is_file():
        target.unlink(missing_ok=True)


@router.post("/ai/meditation/stream")
async def stream_meditation(
    payload: MeditationStreamRequest,
    current_user: User = Depends(get_current_user),
    ai: OpenAIService = Depends(get_openai_service),
    session_maker=Depends(get_session_maker),
) -> StreamingResponse:
    voice = normalize_voice(payload.voice or current_user.default_voice)

    async def event_stream() -> AsyncIterator[str]:
        chunks: list[str] = []
        try:
            async for delta in ai.stream_meditation(
                mood=payload.mood,
                focus_note=payload.focus_note,
                duration_min=payload.duration_min,
            ):
                chunks.append(delta)
                yield _sse_event("chunk", {"delta": delta})

            full_text = "".join(chunks).strip()
            if not full_text:
                yield _sse_event("error", {"detail": "Model returned an empty meditation script."})
                return

            with session_maker() as db:
                title = f"{payload.mood.strip()} meditation"
                session = MindfulnessSession(
                    user_id=current_user.id,
                    session_type="meditation",
                    title=title[:200],
                    mood=payload.mood.strip(),
                    mood_intensity=payload.mood_intensity,
                    duration_seconds=payload.duration_min * 60,
                    user_input=payload.focus_note.strip() or payload.mood.strip(),
                    ai_response=full_text,
                    voice=voice,
                )
                db.add(session)
                db.commit()
                db.refresh(session)
                saved_payload = SessionOut.from_orm_session(session).model_dump(mode="json")

            yield _sse_event("saved", {"session": saved_payload})
        except Exception as exc:
            yield _sse_event("error", {"detail": str(exc)})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/ai/meditation/{session_id}/audio", response_model=AudioGenerateResponse)
async def generate_meditation_audio(
    session_id: int,
    payload: AudioGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    ai: OpenAIService = Depends(get_openai_service),
) -> AudioGenerateResponse:
    session = (
        db.query(MindfulnessSession)
        .filter(
            MindfulnessSession.id == session_id,
            MindfulnessSession.user_id == current_user.id,
            MindfulnessSession.session_type == "meditation",
        )
        .first()
    )
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meditation session not found.",
        )

    settings = get_settings()
    voice = normalize_voice(payload.voice or session.voice or current_user.default_voice)
    session_voice = normalize_voice(session.voice) if session.voice else None
    audio_dir = settings.audio_path

    has_v2_audio = bool(session.audio_filename and "-v2." in session.audio_filename)
    if not payload.regenerate and session_voice == voice and has_v2_audio and (
        session.audio_data is not None
        or (
            session.audio_filename
            and (audio_dir / session.audio_filename).resolve().parent == audio_dir
            and (audio_dir / session.audio_filename).resolve().is_file()
        )
    ):
        return AudioGenerateResponse(
            session_id=session.id,
            voice=voice,
            audio_url=f"/api/audio/{session.id}",
        )

    try:
        audio_bytes = await ai.generate_meditation_audio_bytes(
            text=session.ai_response,
            voice=voice,
            duration_seconds=session.duration_seconds,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Audio synthesis failed: {exc}",
        ) from exc

    old_filename = session.audio_filename
    new_filename = f"meditation-{session.id}-{voice}-v2.mp3"
    session.audio_data = audio_bytes
    session.audio_filename = new_filename
    session.voice = voice
    db.add(session)
    db.commit()

    if old_filename and old_filename != new_filename:
        _safe_delete_audio(audio_dir, old_filename)

    return AudioGenerateResponse(
        session_id=session.id,
        voice=voice,
        audio_url=f"/api/audio/{session.id}",
    )


@router.get("/audio/{session_id}")
def get_session_audio(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = (
        db.query(MindfulnessSession)
        .filter(
            MindfulnessSession.id == session_id,
            MindfulnessSession.user_id == current_user.id,
        )
        .first()
    )
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio not found.")

    if session.audio_data:
        return Response(
            content=session.audio_data,
            media_type="audio/mpeg",
            headers={
                "Content-Disposition": f'inline; filename="mindful-meditation-{session.id}.mp3"',
                "Cache-Control": "private, no-store",
            },
        )

    if not session.audio_filename:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio not found.")

    audio_dir = get_settings().audio_path
    target = (audio_dir / session.audio_filename).resolve()
    if target.parent != audio_dir or not target.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file missing.")

    return FileResponse(
        path=target,
        media_type="audio/mpeg",
        filename=f"mindful-meditation-{session.id}.mp3",
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/ai/reflection/stream")
async def stream_reflection(
    payload: ReflectionStreamRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    ai: OpenAIService = Depends(get_openai_service),
    session_maker=Depends(get_session_maker),
) -> StreamingResponse:
    existing_session: MindfulnessSession | None = None
    history: list[dict[str, str]] = []

    if payload.session_id is not None:
        existing_session = (
            db.query(MindfulnessSession)
            .filter(
                MindfulnessSession.id == payload.session_id,
                MindfulnessSession.user_id == current_user.id,
                MindfulnessSession.session_type == "reflection",
            )
            .first()
        )
        if existing_session is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reflection thread not found.",
            )
        if existing_session.messages_json:
            try:
                loaded = json.loads(existing_session.messages_json)
                if isinstance(loaded, list):
                    history = loaded
            except json.JSONDecodeError:
                history = []

    user_msg = {
        "role": "user",
        "content": payload.message.strip(),
        "created_at": utcnow().isoformat(),
    }
    updated_history = [*history, user_msg]
    session_id_ref = existing_session.id if existing_session else None
    mood_value = payload.mood.strip()

    async def event_stream() -> AsyncIterator[str]:
        chunks: list[str] = []
        try:
            async for delta in ai.stream_reflection(messages=updated_history, mood=mood_value):
                chunks.append(delta)
                yield _sse_event("chunk", {"delta": delta})

            assistant_text = "".join(chunks).strip()
            if not assistant_text:
                yield _sse_event("error", {"detail": "Model returned an empty reflection."})
                return

            assistant_msg = {
                "role": "assistant",
                "content": assistant_text,
                "created_at": utcnow().isoformat(),
            }
            final_history = [*updated_history, assistant_msg]

            with session_maker() as write_db:
                if session_id_ref is not None:
                    target = write_db.get(MindfulnessSession, session_id_ref)
                    if target is None or target.user_id != current_user.id:
                        yield _sse_event("error", {"detail": "Reflection thread disappeared."})
                        return
                    target.ai_response = assistant_text
                    target.messages_json = json.dumps(final_history)
                    target.mood = mood_value
                    if payload.mood_intensity is not None:
                        target.mood_intensity = payload.mood_intensity
                    target.duration_seconds = max(120, len(final_history) * 60)
                    write_db.add(target)
                    write_db.commit()
                    write_db.refresh(target)
                    saved_payload = SessionOut.from_orm_session(target).model_dump(mode="json")
                else:
                    raw_first = payload.message.strip()
                    snippet = raw_first[:56].rstrip()
                    title = f"{snippet}..." if len(raw_first) > 56 else snippet
                    target = MindfulnessSession(
                        user_id=current_user.id,
                        session_type="reflection",
                        title=title or f"{mood_value} reflection",
                        mood=mood_value,
                        mood_intensity=payload.mood_intensity,
                        duration_seconds=120,
                        user_input=raw_first,
                        ai_response=assistant_text,
                        messages_json=json.dumps(final_history),
                    )
                    write_db.add(target)
                    write_db.commit()
                    write_db.refresh(target)
                    saved_payload = SessionOut.from_orm_session(target).model_dump(mode="json")

            yield _sse_event("saved", {"session": saved_payload})
        except Exception as exc:
            yield _sse_event("error", {"detail": str(exc)})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
