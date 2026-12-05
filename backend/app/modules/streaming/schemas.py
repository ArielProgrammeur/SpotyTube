"""Request and response schemas for playback sessions."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

StreamMode = Literal["auto", "http", "hls", "hls_vod", "rtsp", "webrtc"]
SelectedStreamMode = Literal["http", "hls", "hls_vod", "rtsp", "webrtc"]
StreamStatus = Literal["created", "starting", "active", "failed", "stopped"]


class StreamCreateRequest(BaseModel):
    """Payload used to create a playback session."""

    media_id: UUID
    preferred_mode: StreamMode = "auto"


class StreamSessionResponse(BaseModel):
    """A logical playback session."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    media_id: UUID
    media_title: str | None
    status: StreamStatus
    mode: SelectedStreamMode | None
    preferred_mode: StreamMode
    stream_url: str | None
    mediamtx_path: str | None
    error_message: str | None
    started_at: datetime | None
    ended_at: datetime | None
    created_at: datetime
    updated_at: datetime


class StreamStatusResponse(BaseModel):
    """Compact status of a playback session."""

    id: UUID
    status: StreamStatus
    mode: SelectedStreamMode | None
    stream_url: str | None
    error_message: str | None
    started_at: datetime | None
    ended_at: datetime | None
