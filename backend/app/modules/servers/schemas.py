"""Request and response schemas for LAN media servers."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
)

from app.integrations.discovery.urls import (
    normalize_host,
    validate_catalog_path,
)

ServerName = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=100,
    ),
]

ServerStatus = Literal["unknown", "online", "offline", "error"]
ServerProtocol = Literal["http"]


class ServerCreate(BaseModel):
    """Payload used to register a media server."""

    name: ServerName
    host: str = Field(min_length=1, max_length=255)
    port: int = Field(default=8080, ge=1, le=65535)
    protocol: ServerProtocol = "http"
    catalog_path: str = Field(default="/catalog.json", max_length=255)

    @field_validator("host")
    @classmethod
    def validate_host(cls, value: str) -> str:
        normalized = normalize_host(value)

        if not normalized:
            raise ValueError("The server host is required")

        if any(character.isspace() for character in normalized):
            raise ValueError("The server host must not contain whitespace")

        forbidden = ("://", "/", "\\", "?", "#", "@")

        if any(token in normalized for token in forbidden):
            raise ValueError("The server host is invalid")

        return normalized

    @field_validator("catalog_path")
    @classmethod
    def validate_path(cls, value: str) -> str:
        return validate_catalog_path(value)


class ServerProtocolConfig(BaseModel):
    """Protocol configuration returned by a catalogue."""

    scheme: str
    port: int = Field(ge=1, le=65535)


class ServerResponse(BaseModel):
    """A registered server."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    host: str
    port: int
    protocol: ServerProtocol
    catalog_path: str
    protocols: dict[str, ServerProtocolConfig] = Field(default_factory=dict)
    status: ServerStatus
    last_checked_at: datetime | None
    last_error: str | None
    created_at: datetime
    updated_at: datetime


class ServerHealthResponse(BaseModel):
    """Result of a server health check."""

    id: UUID
    status: ServerStatus
    host: str
    port: int
    checked_at: datetime
    latency_ms: int | None
    error: str | None
    protocols: dict[str, ServerProtocolConfig] = Field(default_factory=dict)


class ServerSyncResponse(BaseModel):
    """Summary of a catalogue synchronization."""

    server_id: UUID
    added: int
    updated: int
    marked_unavailable: int
    total: int
    synced_at: datetime
