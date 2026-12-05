"""HTTP endpoints for the media library."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.modules.auth.dependencies import get_current_user
from app.modules.media.schemas import (
    MediaCategoriesResponse,
    MediaListResponse,
    MediaResponse,
    MediaType,
)
from app.modules.media.services import (
    get_media,
    list_categories,
    list_media,
)
from app.modules.users.models import User

router = APIRouter(
    prefix="/media",
    tags=["Media"],
)


@router.get(
    "",
    response_model=MediaListResponse,
    summary="List the media library",
)
def list_user_media(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[
        int,
        Query(ge=1, le=settings.media_max_page_size),
    ] = settings.media_default_page_size,
    media_type: Annotated[
        MediaType | None,
        Query(alias="type"),
    ] = None,
    server_id: Annotated[UUID | None, Query()] = None,
    q: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    available_only: Annotated[bool, Query()] = True,
) -> MediaListResponse:
    """Return a paginated library with optional filters."""

    return list_media(
        db,
        current_user.id,
        page=page,
        page_size=page_size,
        media_type=media_type,
        server_id=server_id,
        query=q,
        available_only=available_only,
    )


@router.get(
    "/search",
    response_model=MediaListResponse,
    summary="Search the media library",
)
def search_user_media(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    q: Annotated[str, Query(min_length=1, max_length=100)],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[
        int,
        Query(ge=1, le=settings.media_max_page_size),
    ] = settings.media_default_page_size,
    media_type: Annotated[
        MediaType | None,
        Query(alias="type"),
    ] = None,
    server_id: Annotated[UUID | None, Query()] = None,
    available_only: Annotated[bool, Query()] = True,
) -> MediaListResponse:
    """Search media titles and catalogue identifiers."""

    return list_media(
        db,
        current_user.id,
        page=page,
        page_size=page_size,
        media_type=media_type,
        server_id=server_id,
        query=q,
        available_only=available_only,
    )


@router.get(
    "/categories",
    response_model=MediaCategoriesResponse,
    summary="List media categories",
)
def list_user_media_categories(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> MediaCategoriesResponse:
    """Return the available categories and their counts."""

    return list_categories(db, current_user.id)


@router.get(
    "/{media_id}",
    response_model=MediaResponse,
    summary="Get a media entry",
)
def get_user_media(
    media_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> MediaResponse:
    """Return one media entry owned by the authenticated user."""

    media = get_media(db, current_user.id, media_id)

    return MediaResponse.model_validate(media)
