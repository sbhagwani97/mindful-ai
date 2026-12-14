"""Add nullable audio_data BYTEA column for serverless-safe audio storage.

Revision ID: 0002_add_audio_data
Revises: 0001_initial_schema
Create Date: 2026-12-15
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_add_audio_data"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "mindfulness_sessions",
        sa.Column("audio_data", sa.LargeBinary(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("mindfulness_sessions", "audio_data")
