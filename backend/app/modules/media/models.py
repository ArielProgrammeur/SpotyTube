"""SQLAlchemy model for catalogued media."""

from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.modules.servers.models import Server
    from app.modules.streaming.models import StreamSession


class Media(Base):
    """A media entry synchronized from a server catalogue."""

    __tablename__ = "media"
    __table_args__ = (
        UniqueConstraint(
            "server_id",
            "external_id",
            name="uq_media_server_external_id",
        ),
        Index(
            "ix_media_server_available",
            "server_id",
            "is_available",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )

    server_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("servers.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    external_id: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    type: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
    )

    title: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    duration: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False,
    )

    size_bytes: Mapped[int] = mapped_column(
        BigInteger,
        default=0,
        nullable=False,
    )

    bitrate_kbps: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    video_codec: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True,
    )

    audio_codec: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True,
    )

    width: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    height: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    container: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
    )

    thumbnail_path: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True,
    )

    paths: Mapped[dict[str, str]] = mapped_column(
        JSON,
        default=dict,
        nullable=False,
    )

    is_available: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        server_default=func.now(),
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    server: Mapped[Server] = relationship(back_populates="media")

    stream_sessions: Mapped[list[StreamSession]] = relationship(
        back_populates="media",
        cascade="all, delete-orphan",
    )

    @property
    def server_name(self) -> str | None:
        """Return the source server name when the relation is loaded."""

        return self.server.name if self.server is not None else None
