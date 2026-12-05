"""Request and response schemas for the media library."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

MediaType = Literal["video", "audio"]


class MediaResponse(BaseModel):
    """A media entry exposed by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    server_id: UUID
    server_name: str | None
    external_id: str
    type: MediaType
    title: str
    duration: float
    size_bytes: int
    bitrate_kbps: int
    video_codec: str | None
    audio_codec: str | None
    width: int | None
    height: int | None
    container: str | None
    thumbnail_path: str | None
    paths: dict[str, str]
    is_available: bool
    created_at: datetime
    updated_at: datetime


class MediaListResponse(BaseModel):
    """Paginated media list."""

    items: list[MediaResponse]
    total: int
    page: int
    page_size: int
    pages: int


class MediaCategory(BaseModel):
    """One media category and its item count."""

    id: str
    label: str
    count: int


class MediaCategoriesResponse(BaseModel):
    """Available media categories."""

    categories: list[MediaCategory]
