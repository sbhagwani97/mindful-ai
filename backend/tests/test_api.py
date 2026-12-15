"""Comprehensive API tests for Mindful AI v2.0 (Supabase schema + Argon2id + AI)."""

from collections.abc import AsyncIterator
from datetime import date, datetime, timezone
import json
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from config import get_settings
from database import Base, get_db
from main import create_app
from models import User
from routers.ai import get_openai_service, get_session_maker


class FakeOpenAIService:
    """Deterministic fake OpenAI service for offline tests."""

    async def stream_meditation(
        self,
        mood: str,
        focus_note: str,
        duration_min: int,
    ) -> AsyncIterator[str]:
        parts = [
            f"Close your eyes and notice feeling {mood}. ",
            f"Take {duration_min} steady breaths. ",
            focus_note or "Let your shoulders soften.",
        ]
        for part in parts:
            yield part

    async def stream_reflection(
        self,
        messages: list[dict[str, str]],
        mood: str,
    ) -> AsyncIterator[str]:
        last = messages[-1]["content"] if messages else ""
        yield f"Hearing '{last}' while feeling {mood}. "
        yield "What feels smallest and kindest to focus on next?"

    async def generate_tts_bytes(self, *, text: str, voice: str) -> bytes:
        return b"ID3FAKEAUDIO" + voice.encode("utf-8") + text[:16].encode("utf-8")

    async def generate_meditation_audio_bytes(
        self, *, text: str, voice: str, duration_seconds: int
    ) -> bytes:
        return b"ID3FAKEAUDIO" + voice.encode("utf-8") + text[:16].encode("utf-8")

    async def generate_tts_mp3(self, text: str, voice: str, audio_dir: Path) -> str:
        audio_dir.mkdir(parents=True, exist_ok=True)
        filename = f"fake_{voice}.mp3"
        (audio_dir / filename).write_bytes(b"ID3FAKEAUDIO" + text[:16].encode("utf-8"))
        return filename


@pytest.fixture()
def test_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_mindful.db"
    audio_dir = tmp_path / "audio"
    audio_dir.mkdir()

    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file}")
    monkeypatch.setenv("JWT_SECRET_KEY", "test-secret-key-for-pytest-only-123456")
    monkeypatch.setenv("AUDIO_DIR", str(audio_dir))
    monkeypatch.setenv("OPENAI_API_KEY", "")
    monkeypatch.setenv("OPEN_AI_KEY", "")
    get_settings.cache_clear()

    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(
        bind=engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )
    import models  # noqa: F401

    Base.metadata.create_all(bind=engine)

    app = create_app()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_session_maker] = lambda: TestingSessionLocal

    with TestClient(app) as client:
        yield client, app, audio_dir, TestingSessionLocal

    app.dependency_overrides.clear()
    engine.dispose()
    get_settings.cache_clear()


def _parse_sse(raw_text: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    for block in raw_text.strip().split("\n\n"):
        if not block.strip():
            continue
        ev_name = "message"
        data_line = "{}"
        for line in block.splitlines():
            if line.startswith("event: "):
                ev_name = line[7:].strip()
            elif line.startswith("data: "):
                data_line = line[6:].strip()
        events.append((ev_name, json.loads(data_line)))
    return events


def _signup(
    client: TestClient,
    username: str,
    name: str = "Aria",
    password: str = "StrongPass123!",
    email: str | None = None,
) -> str:
    payload: dict[str, object] = {
        "username": username,
        "display_name": name,
        "password": password,
    }
    if email:
        payload["email"] = email
    res = client.post("/api/auth/signup", json=payload)
    assert res.status_code == 201, res.text
    return res.json()["access_token"]


def test_health_endpoint(test_env):
    client, _app, _audio, _session_maker = test_env
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body == {"status": "ok", "ai_ready": False}
    assert "chat_model" not in body
    assert "tts_model" not in body
    assert "password_encryption" not in body
    assert "database_provider" not in body


def test_signup_argon2id_immediate_auth_and_logout_revocation(test_env):
    client, _app, _audio, session_maker = test_env
    token = _signup(client, "aria_calm", "Aria", email="aria@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # Password must be stored as Argon2id hash (never plaintext!)
    with session_maker() as db:
        stored_user = db.query(User).filter(User.username == "aria_calm").first()
        assert stored_user is not None
        assert stored_user.password_algorithm == "argon2id"
        assert stored_user.password_hash.startswith("$argon2id$")
        assert "StrongPass123!" not in stored_user.password_hash

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["username"] == "aria_calm"
    assert "password_algorithm" not in me.json()

    sessions = client.get("/api/sessions", headers=headers)
    assert sessions.status_code == 200
    assert sessions.json() == {"items": [], "total": 0}

    # Duplicate username returns 409
    dup = client.post(
        "/api/auth/signup",
        json={"username": "ARIA_CALM", "display_name": "Dup", "password": "StrongPass123!"},
    )
    assert dup.status_code == 409

    # Logout revokes token
    out = client.post("/api/auth/logout", headers=headers)
    assert out.status_code == 200
    assert client.get("/api/auth/me", headers=headers).status_code == 401

    # Login works with username and with email
    login_user = client.post(
        "/api/auth/login",
        json={"username": "aria_calm", "password": "StrongPass123!"},
    )
    assert login_user.status_code == 200
    assert login_user.json()["access_token"] != token

    login_email = client.post(
        "/api/auth/login",
        json={"username": "aria@example.com", "password": "StrongPass123!"},
    )
    assert login_email.status_code == 200


def test_preferences_and_password_change(test_env):
    client, _app, _audio, _session_maker = test_env
    token = _signup(client, "prefs_user", "Initial")
    headers = {"Authorization": f"Bearer {token}"}

    patch = client.patch(
        "/api/auth/me",
        headers=headers,
        json={
            "display_name": "Updated Name",
            "default_voice": "claire",
            "default_duration_min": 10,
            "theme_preference": "dark",
            "ambient_chime": False,
        },
    )
    assert patch.status_code == 200
    data = patch.json()
    assert data["display_name"] == "Updated Name"
    assert data["default_voice"] == "claire"
    assert data["default_duration_min"] == 10
    assert data["theme_preference"] == "dark"
    assert data["ambient_chime"] is False

    winter_patch = client.patch(
        "/api/auth/me",
        headers=headers,
        json={"theme_preference": "winter"},
    )
    assert winter_patch.status_code == 200
    assert winter_patch.json()["theme_preference"] == "winter"

    pw = client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": "StrongPass123!", "new_password": "NewStrongPass456!"},
    )
    assert pw.status_code == 200

    bad_login = client.post(
        "/api/auth/login",
        json={"username": "prefs_user", "password": "StrongPass123!"},
    )
    assert bad_login.status_code == 401

    good_login = client.post(
        "/api/auth/login",
        json={"username": "prefs_user", "password": "NewStrongPass456!"},
    )
    assert good_login.status_code == 200


def test_breathing_insights_filters_and_user_isolation(test_env):
    client, _app, _audio, _session_maker = test_env
    token_a = _signup(client, "user_alpha", "User A")
    token_b = _signup(client, "user_beta", "User B")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    created = client.post(
        "/api/sessions/breathing",
        headers=headers_a,
        json={
            "pattern": "Box 4-4-4-4",
            "duration_seconds": 180,
            "cycles_completed": 11,
            "mood": "Grounded",
            "mood_intensity": 4,
            "note": "Morning reset",
        },
    )
    assert created.status_code == 201
    session_id = created.json()["id"]

    # Insights reflect real saved session + 52-week Sunday-aligned heatmap
    insights = client.get("/api/insights", headers=headers_a)
    assert insights.status_code == 200
    ins = insights.json()
    assert ins["total_sessions"] == 1
    assert ins["total_minutes"] == 3
    assert ins["current_streak_days"] == 1
    assert ins["by_type"]["breathing"] == 1
    assert len(ins["daily_activity"]) == 14
    assert len(ins["heatmap"]) >= 365
    first_heat_day = date.fromisoformat(ins["heatmap"][0]["date"])
    assert (first_heat_day.weekday() + 1) % 7 == 0
    last_heat = ins["heatmap"][-1]
    assert last_heat["date"] == datetime.now(timezone.utc).date().isoformat()
    assert last_heat["sessions"] == 1
    assert last_heat["minutes"] == 3

    found = client.get("/api/sessions?session_type=breathing&q=Morning", headers=headers_a)
    assert found.status_code == 200
    assert found.json()["total"] == 1

    assert client.get(f"/api/sessions/{session_id}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/sessions/{session_id}", headers=headers_b).status_code == 404

    assert client.delete(f"/api/sessions/{session_id}", headers=headers_a).status_code == 200
    assert client.get(f"/api/sessions/{session_id}", headers=headers_a).status_code == 404


def test_ai_missing_key_returns_503(test_env):
    client, _app, _audio, _session_maker = test_env
    token = _signup(client, "nokey_user", "NoKey")
    headers = {"Authorization": f"Bearer {token}"}

    res = client.post(
        "/api/ai/meditation/stream",
        headers=headers,
        json={"mood": "Restless", "duration_min": 5},
    )
    assert res.status_code == 503


def test_meditation_stream_audio_and_reflection_multiturn(test_env):
    client, app, audio_dir, _session_maker = test_env
    app.dependency_overrides[get_openai_service] = lambda: FakeOpenAIService()

    token_a = _signup(client, "ai_user", "AI User")
    token_b = _signup(client, "other_user", "Other")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    med_res = client.post(
        "/api/ai/meditation/stream",
        headers=headers_a,
        json={"mood": "Anxious", "mood_intensity": 4, "focus_note": "Before sleep", "duration_min": 3},
    )
    assert med_res.status_code == 200
    events = _parse_sse(med_res.text)
    chunk_text = "".join(data["delta"] for name, data in events if name == "chunk")
    saved_events = [data for name, data in events if name == "saved"]
    assert "Anxious" in chunk_text
    assert len(saved_events) == 1
    med_id = saved_events[0]["session"]["id"]

    audio_res = client.post(
        f"/api/ai/meditation/{med_id}/audio",
        headers=headers_a,
        json={"voice": "cedar"},
    )
    assert audio_res.status_code == 200
    assert audio_res.json()["audio_url"] == f"/api/audio/{med_id}"

    stream_ok = client.get(f"/api/audio/{med_id}", headers=headers_a)
    assert stream_ok.status_code == 200
    assert stream_ok.headers["content-type"].startswith("audio/mpeg")
    assert stream_ok.headers["cache-control"] == "private, no-store"
    assert stream_ok.content.startswith(b"ID3FAKEAUDIOcedar")
    assert client.get(f"/api/audio/{med_id}", headers=headers_b).status_code == 404

    regen_res = client.post(
        f"/api/ai/meditation/{med_id}/audio",
        headers=headers_a,
        json={"voice": "cedar", "regenerate": True},
    )
    assert regen_res.status_code == 200
    assert regen_res.json()["audio_url"] == f"/api/audio/{med_id}"

    ref1 = client.post(
        "/api/ai/reflection/stream",
        headers=headers_a,
        json={"message": "My mind is racing after work.", "mood": "Overwhelmed"},
    )
    assert ref1.status_code == 200
    ev1 = _parse_sse(ref1.text)
    saved1 = [data["session"] for name, data in ev1 if name == "saved"][0]
    assert len(saved1["messages"]) == 2
    ref_id = saved1["id"]

    ref2 = client.post(
        "/api/ai/reflection/stream",
        headers=headers_a,
        json={"session_id": ref_id, "message": "I want to unplug for an hour.", "mood": "Hopeful"},
    )
    assert ref2.status_code == 200
    ev2 = _parse_sse(ref2.text)
    saved2 = [data["session"] for name, data in ev2 if name == "saved"][0]
    assert len(saved2["messages"]) == 4

    del_res = client.delete(f"/api/sessions/{med_id}", headers=headers_a)
    assert del_res.status_code == 200
    assert client.get(f"/api/audio/{med_id}", headers=headers_a).status_code == 404


def test_spaced_meditation_mp3_assembly():
    from services.audio_spacing import (
        MPEG2_FRAME_DURATION_SEC,
        SILENT_FRAME_24K_16K_MONO,
        assemble_paced_meditation_mp3,
        assemble_spaced_meditation_mp3,
        split_cue_into_breath_phrases,
    )
    import struct

    # Verify phrase splitting on multi-breath cue
    phrases = split_cue_into_breath_phrases(
        "Take a slow breath in through your nose… and breathe out gently. "
        "Again, breathing in… and breathing out, as though you’re setting down a little of the day."
    )
    assert len(phrases) == 4
    assert phrases[0] == ("Take a slow breath in through your nose.", 4.0)
    assert phrases[1] == ("And breathe out gently.", 5.0)
    assert phrases[2] == ("Again, breathing in.", 4.0)
    assert phrases[3] == (
        "And breathing out, as though you’re setting down a little of the day.",
        0.0,
    )

    # Build synthetic MPEG-2 Layer III 24kHz mono speech clips (~0.5s each = 21 frames)
    sample_clip = SILENT_FRAME_24K_16K_MONO * 21
    assembled = assemble_spaced_meditation_mp3(
        clips=[sample_clip, sample_clip, sample_clip],
        target_duration_seconds=180,
    )
    assert assembled[:4] == bytes([0xFF, 0xF3, 0xC4, 0xC4])
    assert assembled[13:17] == b"Xing"
    total_frames, total_bytes = struct.unpack(">II", assembled[21:29])
    total_sec = total_frames * MPEG2_FRAME_DURATION_SEC
    assert 175.0 <= total_sec <= 185.0
    assert total_bytes == len(assembled)
    assert len(assembled) < 500_000

    # Multi-cue paced MP3 with intra-cue 4.0s breath pause in cue 1
    paced = assemble_paced_meditation_mp3(
        cue_groups=[
            [(sample_clip, 4.0), (sample_clip, 0.0)],
            [(sample_clip, 0.0)],
            [(sample_clip, 0.0)],
        ],
        target_duration_seconds=180,
    )
    assert paced[:4] == bytes([0xFF, 0xF3, 0xC4, 0xC4])
    assert paced[13:17] == b"Xing"
    paced_frames, paced_bytes = struct.unpack(">II", paced[21:29])
    paced_sec = paced_frames * MPEG2_FRAME_DURATION_SEC
    assert 175.0 <= paced_sec <= 185.0
    assert paced_bytes == len(paced)
    assert len(paced) < 500_000

    # Single-cue multi-phrase breath MP3 includes intro + speech + 4s breath pause + outro
    single_paced = assemble_paced_meditation_mp3(
        cue_groups=[[(sample_clip, 4.0), (sample_clip, 0.0)]],
        target_duration_seconds=60,
    )
    single_frames, single_bytes = struct.unpack(">II", single_paced[21:29])
    single_sec = single_frames * MPEG2_FRAME_DURATION_SEC
    expected_speech_sec = 2 * 21 * MPEG2_FRAME_DURATION_SEC
    assert 2.5 + expected_speech_sec + 4.0 + 5.0 - 0.2 <= single_sec <= 2.5 + expected_speech_sec + 4.0 + 5.0 + 0.2
    assert single_bytes == len(single_paced)


def test_fellow_meditators_search_request_accept_decline_and_privacy(test_env):
    client, _app, _audio, session_maker = test_env
    token_one = _signup(client, "user_one", "Shivam Bhagwani", email="one@example.com")
    token_two = _signup(client, "user_two", "Maya Lin", email="two@example.com")
    headers_one = {"Authorization": f"Bearer {token_one}"}
    headers_two = {"Authorization": f"Bearer {token_two}"}

    with session_maker() as db:
        u1 = db.query(User).filter(User.username == "user_one").first()
        u2 = db.query(User).filter(User.username == "user_two").first()
        assert u1 is not None and u2 is not None
        u1_id, u2_id = u1.id, u2.id

    # Log breathing sessions with explicit moods (must NEVER leak to fellows)
    assert (
        client.post(
            "/api/sessions/breathing",
            headers=headers_one,
            json={
                "pattern": "Box 4-4-4-4",
                "duration_seconds": 300,
                "cycles_completed": 10,
                "mood": "Anxious",
                "mood_intensity": 4,
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/sessions/breathing",
            headers=headers_two,
            json={
                "pattern": "4-7-8",
                "duration_seconds": 420,
                "cycles_completed": 12,
                "mood": "Grateful",
                "mood_intensity": 5,
            },
        ).status_code
        == 201
    )

    # Search excludes self, excludes email, and starts with relationship_status="none"
    search = client.get("/api/connections/search?q=user_", headers=headers_one)
    assert search.status_code == 200
    items = search.json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == u2_id
    assert items[0]["username"] == "user_two"
    assert items[0]["relationship_status"] == "none"
    assert "email" not in items[0]

    # Self-invite rejected
    self_req = client.post(
        "/api/connections/request",
        headers=headers_one,
        json={"recipient_id": u1_id},
    )
    assert self_req.status_code == 400

    # user_one sends request -> user_two sees pending_incoming_count == 1
    req_res = client.post(
        "/api/connections/request",
        headers=headers_one,
        json={"recipient_id": u2_id},
    )
    assert req_res.status_code == 201
    conn_id = req_res.json()["id"]
    assert req_res.json()["status"] == "pending"

    assert client.get("/api/connections/pending-count", headers=headers_two).json()["pending_incoming_count"] == 1
    assert client.get("/api/connections/pending-count", headers=headers_one).json()["pending_incoming_count"] == 0

    # Requester cannot accept their own sent request
    assert (
        client.post(
            f"/api/connections/{conn_id}/respond",
            headers=headers_one,
            json={"action": "accept"},
        ).status_code
        == 404
    )

    # user_two declines -> count drops to 0, no fellows
    dec_res = client.post(
        f"/api/connections/{conn_id}/respond",
        headers=headers_two,
        json={"action": "decline"},
    )
    assert dec_res.status_code == 200
    assert dec_res.json()["status"] == "declined"
    assert client.get("/api/connections/pending-count", headers=headers_two).json()["pending_incoming_count"] == 0
    assert client.get("/api/connections", headers=headers_one).json()["fellows"] == []
    assert client.get("/api/connections", headers=headers_two).json()["fellows"] == []

    # user_one re-requests -> user_two accepts -> mutual progress without mood!
    req2 = client.post(
        "/api/connections/request",
        headers=headers_one,
        json={"recipient_id": u2_id},
    )
    assert req2.status_code == 201
    conn_id2 = req2.json()["id"]

    acc_res = client.post(
        f"/api/connections/{conn_id2}/respond",
        headers=headers_two,
        json={"action": "accept"},
    )
    assert acc_res.status_code == 200
    assert acc_res.json()["status"] == "accepted"
    assert client.get("/api/connections/pending-count", headers=headers_two).json()["pending_incoming_count"] == 0

    ov1 = client.get("/api/connections", headers=headers_one).json()
    ov2 = client.get("/api/connections", headers=headers_two).json()

    assert len(ov1["fellows"]) == 1
    assert ov1["fellows"][0]["username"] == "user_two"
    assert ov1["fellows"][0]["progress"] == {
        "total_sessions": 1,
        "total_minutes": 7,
        "current_streak_days": 1,
        "longest_streak_days": 1,
    }
    assert "mood" not in ov1["fellows"][0]
    assert "mood_counts" not in ov1["fellows"][0]
    assert "email" not in ov1["fellows"][0]

    assert len(ov2["fellows"]) == 1
    assert ov2["fellows"][0]["username"] == "user_one"
    assert ov2["fellows"][0]["progress"] == {
        "total_sessions": 1,
        "total_minutes": 5,
        "current_streak_days": 1,
        "longest_streak_days": 1,
    }
    assert "mood" not in ov2["fellows"][0]
    assert "mood_counts" not in ov2["fellows"][0]
    assert "email" not in ov2["fellows"][0]

    # Disconnect removes fellowship from both sides
    assert client.delete(f"/api/connections/{conn_id2}", headers=headers_one).status_code == 200
    assert client.get("/api/connections", headers=headers_one).json()["fellows"] == []
    assert client.get("/api/connections", headers=headers_two).json()["fellows"] == []
