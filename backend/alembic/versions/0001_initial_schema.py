"""Initial Mindful AI v2.0 Supabase Postgres schema.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-14
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), nullable=False),
        sa.Column("username", sa.String(length=64), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("password_algorithm", sa.String(length=32), nullable=False, server_default="argon2id"),
        sa.Column("default_voice", sa.String(length=32), nullable=False, server_default="sage"),
        sa.Column("default_duration_min", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("theme_preference", sa.String(length=16), nullable=False, server_default="system"),
        sa.Column("ambient_chime", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_login", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_users_id", "users", ["id"], unique=False)
    op.create_index("ix_users_username", "users", ["username"], unique=True)
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "revoked_tokens",
        sa.Column("jti", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("jti"),
    )

    op.create_table(
        "mindfulness_sessions",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), nullable=False),
        sa.Column("user_id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), nullable=False),
        sa.Column("session_type", sa.String(length=32), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("mood", sa.String(length=64), nullable=False, server_default="Calm"),
        sa.Column("mood_intensity", sa.Integer(), nullable=True),
        sa.Column("duration_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("user_input", sa.Text(), nullable=False),
        sa.Column("ai_response", sa.Text(), nullable=False),
        sa.Column("messages_json", sa.Text(), nullable=True),
        sa.Column("voice", sa.String(length=32), nullable=True),
        sa.Column("audio_filename", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_mindfulness_sessions_id", "mindfulness_sessions", ["id"], unique=False)
    op.create_index("ix_mindfulness_sessions_user_id", "mindfulness_sessions", ["user_id"], unique=False)
    op.create_index("ix_mindfulness_sessions_session_type", "mindfulness_sessions", ["session_type"], unique=False)
    op.create_index("ix_mindfulness_sessions_created_at", "mindfulness_sessions", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_mindfulness_sessions_created_at", table_name="mindfulness_sessions")
    op.drop_index("ix_mindfulness_sessions_session_type", table_name="mindfulness_sessions")
    op.drop_index("ix_mindfulness_sessions_user_id", table_name="mindfulness_sessions")
    op.drop_index("ix_mindfulness_sessions_id", table_name="mindfulness_sessions")
    op.drop_table("mindfulness_sessions")
    op.drop_table("revoked_tokens")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_index("ix_users_username", table_name="users")
    op.drop_index("ix_users_id", table_name="users")
    op.drop_table("users")
