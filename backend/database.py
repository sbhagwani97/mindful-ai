"""SQLAlchemy 2.0 engine (Supabase PostgreSQL + SQLite test fallback) and session helper."""

from collections.abc import Generator
import os

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

from config import get_settings


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""


settings = get_settings()
_db_url = settings.normalized_database_url
_is_sqlite = _db_url.startswith("sqlite")

if _is_sqlite:
    engine = create_engine(
        _db_url,
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()
else:
    _pg_connect_args: dict[str, object] = {}
    if "supabase" in _db_url.lower() and "sslmode=" not in _db_url.lower():
        _pg_connect_args["sslmode"] = "require"
    # Transaction pooler (PgBouncer on port 6543) requires disabling server prepared statements.
    if ":6543/" in _db_url:
        _pg_connect_args["prepare_threshold"] = None

    if os.environ.get("VERCEL"):
        engine = create_engine(
            _db_url,
            connect_args=_pg_connect_args,
            poolclass=NullPool,
            future=True,
        )
    else:
        engine = create_engine(
            _db_url,
            connect_args=_pg_connect_args,
            pool_pre_ping=True,
            pool_size=5,
            max_overflow=10,
            pool_recycle=300,
            future=True,
        )


SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)


def init_db() -> None:
    """Create tables if running against local SQLite; Supabase schema is managed via migrations."""
    import models  # noqa: F401

    if _is_sqlite:
        Base.metadata.create_all(bind=engine)


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
