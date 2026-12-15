"""Pydantic v2 request and response schemas."""

from datetime import datetime
import json
import re
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

VoiceOption = Literal["cedar", "claire", "solstice", "haven", "meadow", "lumen"]
ThemeOption = Literal["system", "light", "dark", "winter"]
SessionType = Literal["meditation", "reflection", "breathing"]

LEGACY_VOICE_MAP: dict[str, VoiceOption] = {
    "sage": "cedar",
    "nova": "claire",
    "coral": "solstice",
    "alloy": "haven",
    "echo": "meadow",
    "shimmer": "lumen",
}


def normalize_voice(value: Optional[str]) -> VoiceOption:
    if not value:
        return "cedar"
    cleaned = value.strip().lower()
    if cleaned in LEGACY_VOICE_MAP:
        return LEGACY_VOICE_MAP[cleaned]
    if cleaned in ("cedar", "claire", "solstice", "haven", "meadow", "lumen"):
        return cleaned  # type: ignore[return-value]
    return "cedar"

USERNAME_RE = re.compile(r"^[a-z0-9._-]{3,40}$")


def _normalize_username(value: str) -> str:
    cleaned = value.strip().lower()
    if not USERNAME_RE.fullmatch(cleaned):
        raise ValueError(
            "Username must be 3-40 characters using letters, numbers, dots, underscores, or hyphens."
        )
    return cleaned


def _normalize_optional_email(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip().lower()
    if not cleaned:
        return None
    if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
        raise ValueError("Please enter a valid email address.")
    return cleaned


class SignupRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=40)
    password: str = Field(..., min_length=8, max_length=128)
    display_name: Optional[str] = Field(default=None, max_length=120)
    email: Optional[str] = Field(default=None, max_length=255)
    theme_preference: Optional[ThemeOption] = None

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        return _normalize_username(value)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: Optional[str]) -> Optional[str]:
        return _normalize_optional_email(value)

    @field_validator("display_name")
    @classmethod
    def validate_display_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("username")
    @classmethod
    def normalize_identifier(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not cleaned:
            raise ValueError("Please enter your username.")
        return cleaned


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: Optional[str] = None
    display_name: str
    default_voice: VoiceOption
    default_duration_min: int
    theme_preference: ThemeOption
    ambient_chime: bool
    created_at: datetime
    last_login: Optional[datetime] = None

    @field_validator("default_voice", mode="before")
    @classmethod
    def coerce_default_voice(cls, value: Optional[str]) -> VoiceOption:
        return normalize_voice(value)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserPreferencesUpdate(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    email: Optional[str] = Field(default=None, max_length=255)
    default_voice: Optional[VoiceOption] = None
    default_duration_min: Optional[int] = Field(default=None, ge=1, le=60)
    theme_preference: Optional[ThemeOption] = None
    ambient_chime: Optional[bool] = None

    @field_validator("display_name")
    @classmethod
    def clean_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Display name cannot be empty.")
        return cleaned

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: Optional[str]) -> Optional[str]:
        return _normalize_optional_email(value)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class ReflectionMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str
    created_at: str


class SessionOut(BaseModel):
    id: int
    session_type: SessionType
    title: str
    mood: str
    mood_intensity: Optional[int] = None
    duration_seconds: int
    user_input: str
    ai_response: str
    messages: list[ReflectionMessage] = Field(default_factory=list)
    voice: Optional[str] = None
    audio_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_orm_session(cls, session) -> "SessionOut":
        parsed_messages: list[ReflectionMessage] = []
        if session.messages_json:
            try:
                raw = json.loads(session.messages_json)
                if isinstance(raw, list):
                    parsed_messages = [ReflectionMessage(**m) for m in raw]
            except (json.JSONDecodeError, TypeError, ValueError):
                parsed_messages = []

        audio_url = f"/api/audio/{session.id}" if session.audio_filename else None
        return cls(
            id=session.id,
            session_type=session.session_type,
            title=session.title,
            mood=session.mood,
            mood_intensity=session.mood_intensity,
            duration_seconds=session.duration_seconds,
            user_input=session.user_input,
            ai_response=session.ai_response,
            messages=parsed_messages,
            voice=normalize_voice(session.voice) if session.voice else None,
            audio_url=audio_url,
            created_at=session.created_at,
            updated_at=session.updated_at,
        )


class SessionListResponse(BaseModel):
    items: list[SessionOut]
    total: int


class BreathingSessionCreate(BaseModel):
    pattern: str = Field(..., min_length=1, max_length=80)
    duration_seconds: int = Field(..., ge=10, le=3600)
    cycles_completed: int = Field(default=1, ge=0, le=500)
    mood: str = Field(default="Calm", min_length=1, max_length=64)
    mood_intensity: Optional[int] = Field(default=None, ge=1, le=5)
    note: str = Field(default="", max_length=500)


class MeditationStreamRequest(BaseModel):
    mood: str = Field(..., min_length=1, max_length=64)
    mood_intensity: Optional[int] = Field(default=3, ge=1, le=5)
    focus_note: str = Field(default="", max_length=500)
    duration_min: int = Field(default=5, ge=1, le=30)
    voice: Optional[VoiceOption] = None


class AudioGenerateRequest(BaseModel):
    voice: Optional[VoiceOption] = None
    regenerate: bool = False


class AudioGenerateResponse(BaseModel):
    session_id: int
    voice: VoiceOption
    audio_url: str


class ReflectionStreamRequest(BaseModel):
    session_id: Optional[int] = None
    message: str = Field(..., min_length=1, max_length=2000)
    mood: str = Field(default="Reflective", min_length=1, max_length=64)
    mood_intensity: Optional[int] = Field(default=3, ge=1, le=5)


class DailyActivityPoint(BaseModel):
    date: str
    sessions: int
    minutes: int


class MoodCount(BaseModel):
    mood: str
    count: int


class InsightsResponse(BaseModel):
    total_sessions: int
    total_minutes: int
    current_streak_days: int
    longest_streak_days: int
    by_type: dict[str, int]
    mood_counts: list[MoodCount]
    daily_activity: list[DailyActivityPoint]
    heatmap: list[DailyActivityPoint] = Field(default_factory=list)


class HealthResponse(BaseModel):
    status: str
    ai_ready: bool


ConnectionStatus = Literal["pending", "accepted", "declined"]
RelationshipState = Literal["none", "pending_outgoing", "pending_incoming", "accepted"]


class FellowProgressStats(BaseModel):
    total_sessions: int
    total_minutes: int
    current_streak_days: int
    longest_streak_days: int


class MeditatorSearchItem(BaseModel):
    id: int
    username: str
    display_name: str
    relationship_status: RelationshipState
    connection_id: Optional[int] = None


class MeditatorSearchResponse(BaseModel):
    items: list[MeditatorSearchItem]


class ConnectionRequestOut(BaseModel):
    id: int
    user_id: int
    username: str
    display_name: str
    status: ConnectionStatus
    created_at: datetime


class FellowMeditatorOut(BaseModel):
    connection_id: int
    user_id: int
    username: str
    display_name: str
    connected_at: datetime
    progress: FellowProgressStats


class ConnectionsOverviewResponse(BaseModel):
    incoming_requests: list[ConnectionRequestOut]
    outgoing_requests: list[ConnectionRequestOut]
    fellows: list[FellowMeditatorOut]
    pending_incoming_count: int


class PendingConnectionCountResponse(BaseModel):
    pending_incoming_count: int


class ConnectionRequestCreate(BaseModel):
    recipient_id: int = Field(..., ge=1)


class ConnectionRespondRequest(BaseModel):
    action: Literal["accept", "decline"]


class ConnectionActionResponse(BaseModel):
    id: int
    status: ConnectionStatus
    message: str
