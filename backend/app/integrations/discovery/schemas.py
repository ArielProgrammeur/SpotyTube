"""Validated representation of a media server catalogue."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

KNOWN_PROTOCOLS = frozenset({"http", "hls", "hls_vod", "rtsp", "webrtc"})


def _validate_media_path(value: str) -> str:
    """Validate a path taken from an untrusted catalogue."""

    if not value or len(value) > 500:
        raise ValueError("A media path is invalid")

    if not value.startswith("/"):
        raise ValueError("A media path must start with '/'")

    forbidden = ("://", "\\", "..", "?", "#")

    if any(token in value for token in forbidden):
        raise ValueError("A media path contains forbidden characters")

    if any(character.isspace() for character in value):
        raise ValueError("A media path must not contain whitespace")

    return value


class CatalogueProtocol(BaseModel):
    """A protocol exposed by the catalogue."""

    model_config = ConfigDict(extra="ignore")

    scheme: Literal["http", "https", "rtsp", "rtmp"]
    port: int = Field(ge=1, le=65535)


class CatalogueItem(BaseModel):
    """A media entry exposed by the catalogue."""

    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=1, max_length=255)
    type: Literal["video", "audio"]
    title: str = Field(min_length=1, max_length=255)
    duration: float = Field(ge=0)
    size_bytes: int = Field(ge=0)
    bitrate_kbps: int = Field(ge=0)
    audio_codec: str | None = Field(default=None, max_length=50)
    video_codec: str | None = Field(default=None, max_length=50)
    width: int | None = Field(default=None, gt=0)
    height: int | None = Field(default=None, gt=0)
    thumbnail: str | None = Field(default=None, max_length=500)
    paths: dict[str, str] = Field(default_factory=dict)

    @field_validator("paths")
    @classmethod
    def validate_paths(cls, value: dict[str, str]) -> dict[str, str]:
        if not value:
            raise ValueError("A media entry must expose at least one path")

        if "http" not in value:
            raise ValueError("A media entry must expose an HTTP path")

        unknown = set(value) - KNOWN_PROTOCOLS

        if unknown:
            raise ValueError(f"Unknown media protocols: {sorted(unknown)}")

        return {
            protocol: _validate_media_path(path) for protocol, path in value.items()
        }

    @field_validator("thumbnail")
    @classmethod
    def validate_thumbnail(cls, value: str | None) -> str | None:
        if value is None:
            return None

        return _validate_media_path(value)


class Catalogue(BaseModel):
    """Complete catalogue returned by a media server."""

    model_config = ConfigDict(extra="ignore")

    version: int = Field(ge=1)
    generated: str | None = None
    protocols: dict[str, CatalogueProtocol]
    items: list[CatalogueItem]

    @field_validator("protocols")
    @classmethod
    def validate_protocols(
        cls,
        value: dict[str, CatalogueProtocol],
    ) -> dict[str, CatalogueProtocol]:
        if "http" not in value:
            raise ValueError("The catalogue must expose an HTTP protocol")

        unknown = set(value) - KNOWN_PROTOCOLS

        if unknown:
            raise ValueError(f"Unknown catalogue protocols: {sorted(unknown)}")

        return value

    @model_validator(mode="after")
    def validate_unique_ids(self) -> "Catalogue":
        seen: set[str] = set()
        duplicates: set[str] = set()

        for item in self.items:
            if item.id in seen:
                duplicates.add(item.id)
            seen.add(item.id)

        if duplicates:
            raise ValueError(f"Duplicate media identifiers: {sorted(duplicates)}")

        return self
