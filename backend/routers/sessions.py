"""Mindfulness session history, breathing persistence, and insights endpoints."""

from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from auth import get_current_user
from config import get_settings
from database import get_db
from models import MindfulnessSession, User
from schemas import (
    BreathingSessionCreate,
    DailyActivityPoint,
    InsightsResponse,
    MoodCount,
    SessionListResponse,
    SessionOut,
    SessionType,
)

router = APIRouter(prefix="/api", tags=["sessions"])


def _safe_delete_audio(audio_dir: Path, filename: str | None) -> None:
    if not filename:
        return
    base = audio_dir.resolve()
    target = (base / filename).resolve()
    if target.parent == base and target.is_file():
        target.unlink(missing_ok=True)


def _compute_streaks(active_dates: set[date], today: date) -> tuple[int, int]:
    if not active_dates:
        return 0, 0

    ordered = sorted(active_dates)
    longest = 1
    run = 1
    for idx in range(1, len(ordered)):
        if (ordered[idx] - ordered[idx - 1]).days == 1:
            run += 1
            if run > longest:
                longest = run
        else:
            run = 1

    current = 0
    cursor = today if today in active_dates else today - timedelta(days=1)
    if cursor in active_dates:
        while cursor in active_dates:
            current += 1
            cursor -= timedelta(days=1)

    return current, longest


@router.get("/sessions", response_model=SessionListResponse)
def list_sessions(
    session_type: Optional[SessionType] = Query(default=None),
    mood: Optional[str] = Query(default=None, max_length=64),
    q: Optional[str] = Query(default=None, max_length=200),
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionListResponse:
    query = db.query(MindfulnessSession).filter(MindfulnessSession.user_id == current_user.id)

    if session_type:
        query = query.filter(MindfulnessSession.session_type == session_type)
    if mood:
        query = query.filter(MindfulnessSession.mood.ilike(f"%{mood.strip()}%"))
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                MindfulnessSession.title.ilike(term),
                MindfulnessSession.user_input.ilike(term),
                MindfulnessSession.ai_response.ilike(term),
                MindfulnessSession.mood.ilike(term),
            )
        )

    total = query.count()
    rows = (
        query.order_by(MindfulnessSession.created_at.desc(), MindfulnessSession.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return SessionListResponse(
        items=[SessionOut.from_orm_session(row) for row in rows],
        total=total,
    )


@router.get("/sessions/{session_id}", response_model=SessionOut)
def get_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionOut:
    session = (
        db.query(MindfulnessSession)
        .filter(
            MindfulnessSession.id == session_id,
            MindfulnessSession.user_id == current_user.id,
        )
        .first()
    )
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    return SessionOut.from_orm_session(session)


@router.post("/sessions/breathing", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
def create_breathing_session(
    payload: BreathingSessionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionOut:
    minutes = max(1, round(payload.duration_seconds / 60))
    summary = (
        f"Completed {payload.cycles_completed} cycle(s) of {payload.pattern} "
        f"({payload.duration_seconds}s)."
    )
    session = MindfulnessSession(
        user_id=current_user.id,
        session_type="breathing",
        title=f"{payload.pattern} · {minutes} min",
        mood=payload.mood.strip(),
        mood_intensity=payload.mood_intensity,
        duration_seconds=payload.duration_seconds,
        user_input=payload.note.strip() or payload.pattern,
        ai_response=summary,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return SessionOut.from_orm_session(session)


@router.delete("/sessions/{session_id}")
def delete_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    session = (
        db.query(MindfulnessSession)
        .filter(
            MindfulnessSession.id == session_id,
            MindfulnessSession.user_id == current_user.id,
        )
        .first()
    )
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")

    settings = get_settings()
    _safe_delete_audio(settings.audio_path, session.audio_filename)
    db.delete(session)
    db.commit()
    return {"message": "Session deleted."}


@router.get("/insights", response_model=InsightsResponse)
def get_insights(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InsightsResponse:
    rows = (
        db.query(MindfulnessSession)
        .filter(MindfulnessSession.user_id == current_user.id)
        .all()
    )

    total_sessions = len(rows)
    total_seconds = sum(max(0, row.duration_seconds or 0) for row in rows)
    total_minutes = round(total_seconds / 60)

    type_counts: dict[str, int] = {"meditation": 0, "reflection": 0, "breathing": 0}
    mood_counter: Counter[str] = Counter()
    daily_sessions: dict[date, int] = defaultdict(int)
    daily_seconds: dict[date, int] = defaultdict(int)
    active_dates: set[date] = set()

    for row in rows:
        if row.session_type in type_counts:
            type_counts[row.session_type] += 1
        if row.mood:
            mood_counter[row.mood] += 1

        created = row.created_at
        if isinstance(created, datetime):
            day = created.date()
            active_dates.add(day)
            daily_sessions[day] += 1
            daily_seconds[day] += max(0, row.duration_seconds or 0)

    today = datetime.now(timezone.utc).date()
    current_streak, longest_streak = _compute_streaks(active_dates, today)

    daily_activity: list[DailyActivityPoint] = []
    for offset in range(13, -1, -1):
        day = today - timedelta(days=offset)
        daily_activity.append(
            DailyActivityPoint(
                date=day.isoformat(),
                sessions=daily_sessions.get(day, 0),
                minutes=round(daily_seconds.get(day, 0) / 60),
            )
        )

    # Sunday-aligned 52-week calendar series ending on today (UTC)
    start_day = today - timedelta(days=364)
    days_since_sunday = (start_day.weekday() + 1) % 7
    grid_start = start_day - timedelta(days=days_since_sunday)
    total_heatmap_days = (today - grid_start).days + 1
    heatmap: list[DailyActivityPoint] = []
    for offset in range(total_heatmap_days):
        day = grid_start + timedelta(days=offset)
        heatmap.append(
            DailyActivityPoint(
                date=day.isoformat(),
                sessions=daily_sessions.get(day, 0),
                minutes=round(daily_seconds.get(day, 0) / 60),
            )
        )

    mood_counts = [
        MoodCount(mood=mood_name, count=count)
        for mood_name, count in mood_counter.most_common(6)
    ]

    return InsightsResponse(
        total_sessions=total_sessions,
        total_minutes=total_minutes,
        current_streak_days=current_streak,
        longest_streak_days=longest_streak,
        by_type=type_counts,
        mood_counts=mood_counts,
        daily_activity=daily_activity,
        heatmap=heatmap,
    )
