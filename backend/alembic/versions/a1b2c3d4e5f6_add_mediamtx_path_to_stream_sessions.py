"""add mediamtx path to stream sessions

Revision ID: a1b2c3d4e5f6
Revises: fc4d0b1c583e
Create Date: 2026-12-04 08:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e5f6"
down_revision: str | Sequence[str] | None = "fc4d0b1c583e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Store the MediaMTX path controlled by a playback session."""

    op.add_column(
        "stream_sessions",
        sa.Column("mediamtx_path", sa.String(length=255), nullable=True),
    )


def downgrade() -> None:
    """Remove the MediaMTX path column."""

    op.drop_column("stream_sessions", "mediamtx_path")
