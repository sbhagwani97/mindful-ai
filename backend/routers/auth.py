"""Authentication and user account preference endpoints backed by Supabase Postgres."""

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from auth import (
    create_access_token,
    get_current_user,
    hash_password,
    needs_rehash,
    oauth2_scheme,
    revoke_token,
    verify_password,
)
from config import get_settings
from database import get_db
from models import User, utcnow
from schemas import (
    AuthResponse,
    ChangePasswordRequest,
    LoginRequest,
    SignupRequest,
    UserOut,
    UserPreferencesUpdate,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _safe_delete_audio(audio_dir: Path, filename: str | None) -> None:
    if not filename:
        return
    base = audio_dir.resolve()
    target = (base / filename).resolve()
    if target.parent == base and target.is_file():
        target.unlink(missing_ok=True)


@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> AuthResponse:
    existing_username = db.query(User).filter(User.username == payload.username).first()
    if existing_username is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This username is already taken.",
        )

    if payload.email:
        existing_email = db.query(User).filter(User.email == payload.email).first()
        if existing_email is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )

    user = User(
        username=payload.username,
        email=payload.email,
        display_name=payload.display_name or payload.username,
        password_hash=hash_password(payload.password),
        password_algorithm="argon2id",
        theme_preference=payload.theme_preference or "system",
        last_login=utcnow(),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    user = (
        db.query(User)
        .filter(or_(User.username == payload.username, User.email == payload.username))
        .first()
    )
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password.",
        )

    # Transparently upgrade legacy PBKDF2 hashes to Argon2id on successful login.
    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(payload.password)
        user.password_algorithm = "argon2id"

    user.last_login = utcnow()
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/logout")
def logout(
    token: str = Depends(oauth2_scheme),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    revoke_token(db, token)
    return {"message": "Signed out."}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(current_user)


@router.patch("/me", response_model=UserOut)
def update_preferences(
    payload: UserPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    if payload.display_name is not None:
        current_user.display_name = payload.display_name
    if payload.email is not None and payload.email != current_user.email:
        conflict = (
            db.query(User)
            .filter(User.email == payload.email, User.id != current_user.id)
            .first()
        )
        if conflict is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email is already linked to another account.",
            )
        current_user.email = payload.email
    if payload.default_voice is not None:
        current_user.default_voice = payload.default_voice
    if payload.default_duration_min is not None:
        current_user.default_duration_min = payload.default_duration_min
    if payload.theme_preference is not None:
        current_user.theme_preference = payload.theme_preference
    if payload.ambient_chime is not None:
        current_user.ambient_chime = payload.ambient_chime

    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return UserOut.model_validate(current_user)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    current_user.password_hash = hash_password(payload.new_password)
    current_user.password_algorithm = "argon2id"
    db.add(current_user)
    db.commit()
    return {"message": "Password updated."}


@router.delete("/me")
def delete_account(
    token: str = Depends(oauth2_scheme),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    settings = get_settings()
    for session in current_user.sessions:
        _safe_delete_audio(settings.audio_path, session.audio_filename)

    revoke_token(db, token)
    db.delete(current_user)
    db.commit()
    return {"message": "Account deleted."}
