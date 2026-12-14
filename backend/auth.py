"""Argon2id password hashing (OWASP gold standard), legacy verification, JWTs, and revocation."""

from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import uuid

from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
import jwt
from sqlalchemy.orm import Session

from config import get_settings
from database import get_db
from models import RevokedToken, User

LEGACY_PBKDF2_ITERATIONS = 600_000
VERY_OLD_PBKDF2_ITERATIONS = 100_000

# OWASP Argon2id configuration: 64 MiB memory, 3 iterations, 4 lanes, 32-byte hash, 16-byte random salt.
_argon2 = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
    hash_len=32,
    salt_len=16,
    type=Type.ID,
)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def hash_password(password: str) -> str:
    """Hash password with Argon2id ($argon2id$...) using a unique cryptographic salt."""
    return _argon2.hash(password)


def verify_password(plain_password: str, stored_hash: str) -> bool:
    """Verify password in constant time across Argon2id and legacy PBKDF2 formats."""
    try:
        if stored_hash.startswith("$argon2"):
            return _argon2.verify(stored_hash, plain_password)

        if stored_hash.startswith("pbkdf2_sha256$"):
            _, iter_str, salt_hex, hash_hex = stored_hash.split("$", 3)
            iterations = int(iter_str)
            salt = bytes.fromhex(salt_hex)
            expected = bytes.fromhex(hash_hex)
        elif ":" in stored_hash:
            salt_hex, hash_hex = stored_hash.split(":", 1)
            iterations = VERY_OLD_PBKDF2_ITERATIONS
            salt = bytes.fromhex(salt_hex)
            expected = bytes.fromhex(hash_hex)
        else:
            return False

        derived = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(derived, expected)
    except (VerifyMismatchError, VerificationError, InvalidHashError, ValueError, TypeError):
        return False


def needs_rehash(stored_hash: str) -> bool:
    """Return True if stored hash is legacy PBKDF2 or uses weaker Argon2id parameters."""
    if not stored_hash.startswith("$argon2id$"):
        return True
    try:
        return _argon2.check_needs_rehash(stored_hash)
    except InvalidHashError:
        return True


def create_access_token(user_id: int) -> str:
    """Mint a signed JWT carrying user id and unique jti."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.jwt_access_token_expire_minutes)
    payload = {
        "sub": str(user_id),
        "jti": str(uuid.uuid4()),
        "iat": now,
        "exp": expire,
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    """Decode and validate JWT signature and expiry."""
    settings = get_settings()
    return jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[settings.jwt_algorithm],
    )


def revoke_token(db: Session, token: str) -> None:
    """Persist token JTI in revoked_tokens and prune expired rows."""
    try:
        payload = decode_access_token(token)
    except jwt.PyJWTError:
        return

    jti = payload.get("jti")
    exp_ts = payload.get("exp")
    if not jti:
        return

    expires_at = (
        datetime.fromtimestamp(exp_ts, tz=timezone.utc)
        if isinstance(exp_ts, (int, float))
        else datetime.now(timezone.utc) + timedelta(days=1)
    )

    now = datetime.now(timezone.utc)
    db.query(RevokedToken).filter(RevokedToken.expires_at < now).delete()

    existing = db.get(RevokedToken, jti)
    if not existing:
        db.add(RevokedToken(jti=jti, expires_at=expires_at))
    db.commit()


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve authenticated user from Bearer JWT after revocation check."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication credentials.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        payload = decode_access_token(token)
        sub = payload.get("sub")
        jti = payload.get("jti")
        if not sub or not jti:
            raise credentials_exception
        user_id = int(sub)
    except (jwt.PyJWTError, ValueError):
        raise credentials_exception

    if db.get(RevokedToken, jti) is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been signed out.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.get(User, user_id)
    if user is None:
        raise credentials_exception
    return user
