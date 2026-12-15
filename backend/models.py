"""SQLAlchemy 2.0 ORM models matching Supabase Postgres schema."""

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base

BigIntPK = BigInteger().with_variant(Integer, "sqlite")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """Registered user account and mindfulness preferences."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), unique=True, index=True, nullable=True)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    password_algorithm: Mapped[str] = mapped_column(String(32), default="argon2id", nullable=False)

    default_voice: Mapped[str] = mapped_column(String(32), default="cedar", nullable=False)
    default_duration_min: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    theme_preference: Mapped[str] = mapped_column(String(16), default="system", nullable=False)
    ambient_chime: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_login: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    sessions: Mapped[list["MindfulnessSession"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class RevokedToken(Base):
    """Revoked JWT identifiers stored until expiration."""

    __tablename__ = "revoked_tokens"

    jti: Mapped[str] = mapped_column(String(64), primary_key=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class MindfulnessSession(Base):
    """Meditation, reflection, or breathing session belonging to a user."""

    __tablename__ = "mindfulness_sessions"

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        BigIntPK,
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    session_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    mood: Mapped[str] = mapped_column(String(64), default="Calm", nullable=False)
    mood_intensity: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    user_input: Mapped[str] = mapped_column(Text, default="", nullable=False)
    ai_response: Mapped[str] = mapped_column(Text, default="", nullable=False)
    messages_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    voice: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    audio_filename: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    audio_data: Mapped[Optional[bytes]] = mapped_column(LargeBinary, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    user: Mapped[User] = relationship(back_populates="sessions")


class MeditatorConnection(Base):
    """Peer-to-peer connection request and fellowship between two users."""

    __tablename__ = "meditator_connections"
    __table_args__ = (
        CheckConstraint("requester_id <> recipient_id", name="ck_meditator_connections_distinct_users"),
        UniqueConstraint("requester_id", "recipient_id", name="uq_meditator_connections_req_rec"),
        Index("ix_meditator_connections_recipient_status", "recipient_id", "status"),
        Index("ix_meditator_connections_requester_status", "requester_id", "status"),
    )

    id: Mapped[int] = mapped_column(BigIntPK, primary_key=True, index=True)
    requester_id: Mapped[int] = mapped_column(
        BigIntPK,
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    recipient_id: Mapped[int] = mapped_column(
        BigIntPK,
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
