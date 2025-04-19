from sqlalchemy import create_engine, Column, Integer, String, Boolean, DateTime, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from datetime import datetime, timedelta
import os
from contextlib import contextmanager
from backend.config_util.config_util import Config

# Create SQLAlchemy engine
engine = create_engine(Config.get_database_url())
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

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

def create_user(username, password):
    with get_db() as db:
        try:
            user = User(username=username, password=password)
            db.add(user)
            db.commit()
            return True
        except Exception:
            db.rollback()
            return False

def set_user_login_status(username: str, status: bool):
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
def add_to_blacklist(token: str):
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