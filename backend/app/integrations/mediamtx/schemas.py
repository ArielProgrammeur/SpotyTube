"""Validated subsets of the MediaMTX control API responses."""

from pydantic import BaseModel, ConfigDict, Field


class MediaMTXPathReader(BaseModel):
    """A reader currently attached to a MediaMTX path."""

    model_config = ConfigDict(extra="ignore")

    id: str
    type: str


class MediaMTXPath(BaseModel):
    """The state of one MediaMTX path."""

    model_config = ConfigDict(extra="ignore")

    name: str
    online: bool = False
    available: bool = False
    readers: list[MediaMTXPathReader] = Field(default_factory=list)
    source: dict[str, object] | None = None
