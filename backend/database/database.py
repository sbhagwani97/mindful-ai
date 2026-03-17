from sqlalchemy import create_engine, Column, Integer, String, Boolean, DateTime, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from datetime import datetime, timedelta
import os
from contextlib import contextmanager
from backend.config_util.config_util import Config
import hashlib
import secrets

# Create SQLAlchemy engine
database_url = Config.get_database_url()
connect_args = {"check_same_thread": False} if "sqlite" in database_url else {}
engine = create_engine(database_url, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# Password hashing configuration
SALT_LENGTH = 32
ITERATIONS = 100000

# Models
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)
    login_status = Column(Boolean, default=False)
    last_login = Column(DateTime, default=datetime.utcnow)

class BlacklistedToken(Base):
    __tablename__ = "blacklisted_tokens"

    token = Column(Text, primary_key=True)
    blacklisted_at = Column(DateTime, default=datetime.utcnow)

class MindfulnessSession(Base):
    __tablename__ = "mindfulness_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=False)  # Simple storage of user ID for segregation
    session_type = Column(String)  # 'meditation' or 'reflection'
    user_input = Column(Text)
    ai_response = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


# Initialize database
def init_db():
    Base.metadata.create_all(bind=engine)

# Database session context manager
@contextmanager
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# User operations
def get_user(username):
    with get_db() as db:
        return db.query(User).filter(User.username == username).first()

def hash_password(password: str) -> str:
    """Hash a password using PBKDF2 with SHA-256"""
    salt = secrets.token_bytes(SALT_LENGTH)
    password_hash = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, ITERATIONS)
    # Store salt + hash as hex string
    return salt.hex() + ':' + password_hash.hex()

def verify_password(plain_password: str, stored_password: str) -> bool:
    """Verify a password against stored hash"""
    try:
        salt_hex, hash_hex = stored_password.split(':')
        salt = bytes.fromhex(salt_hex)
        stored_hash = bytes.fromhex(hash_hex)
        password_hash = hashlib.pbkdf2_hmac('sha256', plain_password.encode('utf-8'), salt, ITERATIONS)
        return password_hash == stored_hash
    except (ValueError, AttributeError):
        return False

def create_user(username, password):
    with get_db() as db:
        try:
            hashed_password = hash_password(password)
            user = User(username=username, password=hashed_password)
            db.add(user)
            db.commit()
            return True
        except Exception:
            db.rollback()
            return False

def set_user_login_status(username: str, status: bool) -> bool:
    with get_db() as db:
        user = db.query(User).filter(User.username == username).first()
        if user:
            user.login_status = status
            if status:
                user.last_login = datetime.utcnow()
            db.commit()
            return True
        return False

def is_user_logged_in(username: str) -> bool:
    with get_db() as db:
        user = db.query(User).filter(User.username == username).first()
        return user.login_status if user else False

# Token blacklist operations
def add_to_blacklist(token: str) -> bool:
    with get_db() as db:
        try:
            blacklisted_token = BlacklistedToken(token=token)
            db.add(blacklisted_token)
            db.commit()
            return True
        except Exception:
            db.rollback()
            return False

def is_token_blacklisted(token: str) -> bool:
    with get_db() as db:
        return db.query(BlacklistedToken).filter(BlacklistedToken.token == token).first() is not None

def cleanup_blacklist():
    with get_db() as db:
        db.query(BlacklistedToken).filter(
            BlacklistedToken.blacklisted_at < datetime.utcnow() - timedelta(days=Config.get_token_blacklist_cleanup_days())
        ).delete()
        db.commit()

def reset_db():
    Base.metadata.drop_all(bind=engine)
    init_db()

# Session operations
def save_session(user_id: int, session_type: str, user_input: str, ai_response: str):
    with get_db() as db:
        try:
            session = MindfulnessSession(
                user_id=user_id,
                session_type=session_type,
                user_input=user_input,
                ai_response=ai_response
            )
            db.add(session)
            db.commit()
            return True
        except Exception:
            db.rollback()
            return False

def get_user_sessions(user_id: int):
    with get_db() as db:
        return db.query(MindfulnessSession).filter(MindfulnessSession.user_id == user_id).order_by(MindfulnessSession.created_at.desc()).all()