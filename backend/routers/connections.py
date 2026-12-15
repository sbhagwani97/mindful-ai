"""Fellow meditators search, connection requests, and progress sharing (no mood exposure)."""

from collections import defaultdict
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from auth import get_current_user
from database import get_db
from models import MeditatorConnection, MindfulnessSession, User, utcnow
from routers.sessions import _compute_streaks
from schemas import (
    ConnectionActionResponse,
    ConnectionRequestCreate,
    ConnectionRequestOut,
    ConnectionRespondRequest,
    ConnectionsOverviewResponse,
    FellowMeditatorOut,
    FellowProgressStats,
    MeditatorSearchItem,
    MeditatorSearchResponse,
    PendingConnectionCountResponse,
    RelationshipState,
)

router = APIRouter(prefix="/api/connections", tags=["connections"])


def _compute_progress_map(db: Session, user_ids: list[int]) -> dict[int, FellowProgressStats]:
    """Batch-compute non-sensitive progress stats (sessions, minutes, streaks) without moods."""
    if not user_ids:
        return {}

    rows = (
        db.query(
            MindfulnessSession.user_id,
            MindfulnessSession.duration_seconds,
            MindfulnessSession.created_at,
        )
        .filter(MindfulnessSession.user_id.in_(user_ids))
        .all()
    )

    counts: dict[int, int] = defaultdict(int)
    seconds_map: dict[int, int] = defaultdict(int)
    dates_map: dict[int, set[date]] = defaultdict(set)

    for user_id, duration_seconds, created_at in rows:
        counts[user_id] += 1
        seconds_map[user_id] += max(0, duration_seconds or 0)
        if isinstance(created_at, datetime):
            dates_map[user_id].add(created_at.date())

    today = datetime.now(timezone.utc).date()
    result: dict[int, FellowProgressStats] = {}
    for uid in user_ids:
        current_streak, longest_streak = _compute_streaks(dates_map.get(uid, set()), today)
        result[uid] = FellowProgressStats(
            total_sessions=counts.get(uid, 0),
            total_minutes=round(seconds_map.get(uid, 0) / 60),
            current_streak_days=current_streak,
            longest_streak_days=longest_streak,
        )
    return result


def _find_pair_connection(db: Session, user_a: int, user_b: int) -> MeditatorConnection | None:
    return (
        db.query(MeditatorConnection)
        .filter(
            or_(
                and_(
                    MeditatorConnection.requester_id == user_a,
                    MeditatorConnection.recipient_id == user_b,
                ),
                and_(
                    MeditatorConnection.requester_id == user_b,
                    MeditatorConnection.recipient_id == user_a,
                ),
            )
        )
        .first()
    )


@router.get("/pending-count", response_model=PendingConnectionCountResponse)
def get_pending_connection_count(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PendingConnectionCountResponse:
    count = (
        db.query(MeditatorConnection)
        .filter(
            MeditatorConnection.recipient_id == current_user.id,
            MeditatorConnection.status == "pending",
        )
        .count()
    )
    return PendingConnectionCountResponse(pending_incoming_count=count)


@router.get("/search", response_model=MeditatorSearchResponse)
def search_meditators(
    q: str = Query(default="", max_length=100),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MeditatorSearchResponse:
    term = q.strip()
    if not term:
        return MeditatorSearchResponse(items=[])

    pattern = f"%{term}%"
    matches = (
        db.query(User)
        .filter(
            User.id != current_user.id,
            or_(
                User.username.ilike(pattern),
                User.display_name.ilike(pattern),
            ),
        )
        .order_by(User.display_name.asc(), User.username.asc())
        .limit(limit)
        .all()
    )

    if not matches:
        return MeditatorSearchResponse(items=[])

    match_ids = [u.id for u in matches]
    existing_rows = (
        db.query(MeditatorConnection)
        .filter(
            or_(
                and_(
                    MeditatorConnection.requester_id == current_user.id,
                    MeditatorConnection.recipient_id.in_(match_ids),
                ),
                and_(
                    MeditatorConnection.recipient_id == current_user.id,
                    MeditatorConnection.requester_id.in_(match_ids),
                ),
            )
        )
        .all()
    )

    conn_by_other: dict[int, MeditatorConnection] = {}
    for row in existing_rows:
        other_id = row.recipient_id if row.requester_id == current_user.id else row.requester_id
        conn_by_other[other_id] = row

    items: list[MeditatorSearchItem] = []
    for candidate in matches:
        conn = conn_by_other.get(candidate.id)
        rel_status: RelationshipState = "none"
        conn_id: int | None = None
        if conn is not None and conn.status != "declined":
            conn_id = conn.id
            if conn.status == "accepted":
                rel_status = "accepted"
            elif conn.requester_id == current_user.id:
                rel_status = "pending_outgoing"
            else:
                rel_status = "pending_incoming"

        items.append(
            MeditatorSearchItem(
                id=candidate.id,
                username=candidate.username,
                display_name=candidate.display_name,
                relationship_status=rel_status,
                connection_id=conn_id,
            )
        )

    return MeditatorSearchResponse(items=items)


@router.get("", response_model=ConnectionsOverviewResponse)
def get_connections_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConnectionsOverviewResponse:
    rows = (
        db.query(MeditatorConnection)
        .filter(
            or_(
                MeditatorConnection.requester_id == current_user.id,
                MeditatorConnection.recipient_id == current_user.id,
            ),
            MeditatorConnection.status.in_(["pending", "accepted"]),
        )
        .order_by(MeditatorConnection.updated_at.desc(), MeditatorConnection.id.desc())
        .all()
    )

    other_ids = list(
        {
            row.recipient_id if row.requester_id == current_user.id else row.requester_id
            for row in rows
        }
    )
    users_by_id: dict[int, User] = {}
    if other_ids:
        for person in db.query(User).filter(User.id.in_(other_ids)).all():
            users_by_id[person.id] = person

    accepted_fellow_ids = [
        (row.recipient_id if row.requester_id == current_user.id else row.requester_id)
        for row in rows
        if row.status == "accepted"
    ]
    progress_map = _compute_progress_map(db, accepted_fellow_ids)

    incoming: list[ConnectionRequestOut] = []
    outgoing: list[ConnectionRequestOut] = []
    fellows: list[FellowMeditatorOut] = []

    for row in rows:
        other_id = row.recipient_id if row.requester_id == current_user.id else row.requester_id
        other_user = users_by_id.get(other_id)
        if other_user is None:
            continue

        if row.status == "accepted":
            fellows.append(
                FellowMeditatorOut(
                    connection_id=row.id,
                    user_id=other_user.id,
                    username=other_user.username,
                    display_name=other_user.display_name,
                    connected_at=row.updated_at,
                    progress=progress_map.get(
                        other_user.id,
                        FellowProgressStats(
                            total_sessions=0,
                            total_minutes=0,
                            current_streak_days=0,
                            longest_streak_days=0,
                        ),
                    ),
                )
            )
        elif row.status == "pending":
            req_out = ConnectionRequestOut(
                id=row.id,
                user_id=other_user.id,
                username=other_user.username,
                display_name=other_user.display_name,
                status="pending",
                created_at=row.created_at,
            )
            if row.recipient_id == current_user.id:
                incoming.append(req_out)
            else:
                outgoing.append(req_out)

    return ConnectionsOverviewResponse(
        incoming_requests=incoming,
        outgoing_requests=outgoing,
        fellows=fellows,
        pending_incoming_count=len(incoming),
    )


@router.post("/request", response_model=ConnectionActionResponse, status_code=status.HTTP_201_CREATED)
def send_connection_request(
    payload: ConnectionRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConnectionActionResponse:
    if payload.recipient_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot connect with your own account.",
        )

    target = db.query(User).filter(User.id == payload.recipient_id).first()
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meditator not found.",
        )

    existing = _find_pair_connection(db, current_user.id, target.id)
    if existing is not None:
        if existing.status == "accepted":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You are already connected with this meditator.",
            )
        if existing.status == "pending":
            if existing.requester_id == current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="A connection request is already pending.",
                )
            existing.status = "accepted"
            existing.updated_at = utcnow()
            db.add(existing)
            db.commit()
            db.refresh(existing)
            return ConnectionActionResponse(
                id=existing.id,
                status="accepted",
                message=f"You are now connected with {target.display_name}.",
            )

        # Re-activate a previously declined pair under the new requester
        existing.requester_id = current_user.id
        existing.recipient_id = target.id
        existing.status = "pending"
        existing.created_at = utcnow()
        existing.updated_at = utcnow()
        db.add(existing)
        db.commit()
        db.refresh(existing)
        return ConnectionActionResponse(
            id=existing.id,
            status="pending",
            message=f"Connection request sent to {target.display_name}.",
        )

    connection = MeditatorConnection(
        requester_id=current_user.id,
        recipient_id=target.id,
        status="pending",
    )
    db.add(connection)
    db.commit()
    db.refresh(connection)
    return ConnectionActionResponse(
        id=connection.id,
        status="pending",
        message=f"Connection request sent to {target.display_name}.",
    )


@router.post("/{connection_id}/respond", response_model=ConnectionActionResponse)
def respond_to_connection_request(
    connection_id: int,
    payload: ConnectionRespondRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConnectionActionResponse:
    connection = (
        db.query(MeditatorConnection)
        .filter(
            MeditatorConnection.id == connection_id,
            MeditatorConnection.recipient_id == current_user.id,
        )
        .first()
    )
    if connection is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Connection request not found.",
        )

    if connection.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This connection request has already been handled.",
        )

    next_status = "accepted" if payload.action == "accept" else "declined"
    connection.status = next_status
    connection.updated_at = utcnow()
    db.add(connection)
    db.commit()
    db.refresh(connection)

    msg = "Connection accepted." if next_status == "accepted" else "Connection declined."
    return ConnectionActionResponse(id=connection.id, status=next_status, message=msg)


@router.delete("/{connection_id}")
def remove_connection(
    connection_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    connection = (
        db.query(MeditatorConnection)
        .filter(
            MeditatorConnection.id == connection_id,
            or_(
                MeditatorConnection.requester_id == current_user.id,
                MeditatorConnection.recipient_id == current_user.id,
            ),
        )
        .first()
    )
    if connection is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Connection not found.",
        )

    db.delete(connection)
    db.commit()
    return {"message": "Connection removed."}
