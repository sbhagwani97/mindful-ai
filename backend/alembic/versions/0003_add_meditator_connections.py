"""Add meditator_connections table for fellow meditator requests and progress sharing.

Revision ID: 0003_add_meditator_connections
Revises: 0002_add_audio_data
Create Date: 2026-12-16
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_add_meditator_connections"
down_revision: Union[str, Sequence[str], None] = "0002_add_audio_data"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "meditator_connections",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), nullable=False),
        sa.Column("requester_id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), nullable=False),
        sa.Column("recipient_id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="pending"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("requester_id <> recipient_id", name="ck_meditator_connections_distinct_users"),
        sa.ForeignKeyConstraint(["requester_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["recipient_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("requester_id", "recipient_id", name="uq_meditator_connections_req_rec"),
    )
    op.create_index("ix_meditator_connections_id", "meditator_connections", ["id"], unique=False)
    op.create_index("ix_meditator_connections_requester_id", "meditator_connections", ["requester_id"], unique=False)
    op.create_index("ix_meditator_connections_recipient_id", "meditator_connections", ["recipient_id"], unique=False)
    op.create_index(
        "ix_meditator_connections_recipient_status",
        "meditator_connections",
        ["recipient_id", "status"],
        unique=False,
    )
    op.create_index(
        "ix_meditator_connections_requester_status",
        "meditator_connections",
        ["requester_id", "status"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_meditator_connections_requester_status", table_name="meditator_connections")
    op.drop_index("ix_meditator_connections_recipient_status", table_name="meditator_connections")
    op.drop_index("ix_meditator_connections_recipient_id", table_name="meditator_connections")
    op.drop_index("ix_meditator_connections_requester_id", table_name="meditator_connections")
    op.drop_index("ix_meditator_connections_id", table_name="meditator_connections")
    op.drop_table("meditator_connections")
