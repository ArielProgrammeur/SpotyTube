"""Business logic for the media library."""

from math import ceil
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import NotFoundError
from app.modules.media.models import Media
from app.modules.media.schemas import (
    MediaCategoriesResponse,
    MediaCategory,
    MediaListResponse,
    MediaResponse,
    MediaType,
)
from app.modules.servers.models import Server
from app.modules.servers.services import get_server


class MediaNotFoundError(NotFoundError):
    """The media does not exist or belongs to another user."""


def _like_pattern(value: str) -> str:
    """Build a safe SQL LIKE pattern from user input."""

    escaped = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")

    return f"%{escaped}%"


def _build_conditions(
    user_id: UUID,
    *,
    media_type: MediaType | None,
    server_id: UUID | None,
    query: str | None,
    available_only: bool,
) -> list[object]:
    """Build the shared filtering conditions for list and count queries."""

    conditions: list[object] = [Server.user_id == user_id]

    if media_type is not None:
        conditions.append(Media.type == media_type)

    if server_id is not None:
        conditions.append(Media.server_id == server_id)

    if query:
        pattern = _like_pattern(query)
        conditions.append(
            or_(
                Media.title.ilike(pattern, escape="\\"),
                Media.external_id.ilike(pattern, escape="\\"),
            )
        )

    if available_only:
        conditions.append(Media.is_available.is_(True))

    return conditions


def list_media(
    db: Session,
    user_id: UUID,
    *,
    page: int,
    page_size: int,
    media_type: MediaType | None = None,
    server_id: UUID | None = None,
    query: str | None = None,
    available_only: bool = True,
) -> MediaListResponse:
    """Return a paginated, filtered media library."""

    if server_id is not None:
        # Raise a 404 when the requested server is not owned by the user.
        get_server(db, user_id, server_id)

    conditions = _build_conditions(
        user_id,
        media_type=media_type,
        server_id=server_id,
        query=query,
        available_only=available_only,
    )

    total = (
        db.scalar(
            select(func.count(Media.id))
            .join(Server, Media.server_id == Server.id)
            .where(*conditions)
        )
        or 0
    )

    items = list(
        db.scalars(
            select(Media)
            .join(Server, Media.server_id == Server.id)
            .options(joinedload(Media.server))
            .where(*conditions)
            .order_by(Media.title.asc(), Media.id.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )

    pages = ceil(total / page_size) if total else 0

    return MediaListResponse(
        items=[MediaResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


def get_media(db: Session, user_id: UUID, media_id: UUID) -> Media:
    """Return one owned media or raise a not-found error."""

    media = db.scalar(
        select(Media)
        .join(Server, Media.server_id == Server.id)
        .options(joinedload(Media.server))
        .where(
            Media.id == media_id,
            Server.user_id == user_id,
        )
    )

    if media is None:
        raise MediaNotFoundError("Media not found")

    return media


def list_categories(
    db: Session,
    user_id: UUID,
) -> MediaCategoriesResponse:
    """Return available categories and their media counts."""

    rows = db.execute(
        select(Media.type, func.count(Media.id))
        .join(Server, Media.server_id == Server.id)
        .where(
            Server.user_id == user_id,
            Media.is_available.is_(True),
        )
        .group_by(Media.type)
    ).all()

    counts = {row[0]: row[1] for row in rows}
    total = sum(counts.values())

    return MediaCategoriesResponse(
        categories=[
            MediaCategory(id="all", label="Tout", count=total),
            MediaCategory(
                id="video",
                label="Vidéos",
                count=counts.get("video", 0),
            ),
            MediaCategory(
                id="audio",
                label="Audio",
                count=counts.get("audio", 0),
            ),
        ]
    )
