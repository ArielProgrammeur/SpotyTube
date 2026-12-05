"""Shared helpers for the business API tests."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.integrations.discovery.client import (
    CatalogueUnavailableError,
)
from app.integrations.discovery.schemas import Catalogue

PASSWORD = "StrongTestPassword123!"

DEFAULT_PROTOCOLS: dict[str, dict[str, Any]] = {
    "http": {"scheme": "http", "port": 8080},
    "hls": {"scheme": "http", "port": 8888},
    "hls_vod": {"scheme": "http", "port": 8080},
    "rtsp": {"scheme": "rtsp", "port": 8554},
    "webrtc": {"scheme": "http", "port": 8889},
}


def register_user(
    client: TestClient,
    *,
    email: str = "user@example.com",
    username: str = "user",
) -> dict[str, str]:
    """Register a user and return its bearer authorization header."""

    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": email,
            "password": PASSWORD,
        },
    )

    assert response.status_code == 201, response.text

    token = response.json()["access_token"]

    return {"Authorization": f"Bearer {token}"}


def video_item(
    external_id: str = "fable",
    title: str = "Fable",
) -> dict[str, Any]:
    """Build a valid video catalogue entry."""

    return {
        "id": external_id,
        "type": "video",
        "title": title,
        "duration": 42.67,
        "size_bytes": 3_157_465,
        "bitrate_kbps": 592,
        "audio_codec": "aac",
        "video_codec": "h264",
        "width": 576,
        "height": 1024,
        "thumbnail": f"/thumbs/{external_id}.jpg",
        "paths": {
            "http": f"/videos/{external_id}.mp4",
            "hls": f"/{external_id}/index.m3u8",
            "hls_vod": f"/hls-vod/{external_id}/index.m3u8",
            "rtsp": f"/{external_id}",
            "webrtc": f"/webrtc-{external_id}",
        },
    }


def audio_item(
    external_id: str = "ambiance",
    title: str = "Ambiance",
) -> dict[str, Any]:
    """Build a valid audio catalogue entry."""

    return {
        "id": external_id,
        "type": "audio",
        "title": title,
        "duration": 120.0,
        "size_bytes": 1_920_000,
        "bitrate_kbps": 128,
        "audio_codec": "mp3",
        "paths": {
            "http": f"/audio/{external_id}.mp3",
        },
    }


def catalogue_payload(
    items: list[dict[str, Any]] | None = None,
    protocols: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Build a raw catalogue payload."""

    return {
        "version": 1,
        "generated": "2026-12-04T00:00:00+00:00",
        "protocols": DEFAULT_PROTOCOLS if protocols is None else protocols,
        "items": [video_item()] if items is None else items,
    }


def make_catalogue(
    items: list[dict[str, Any]] | None = None,
) -> Catalogue:
    """Build a validated catalogue object."""

    return Catalogue.model_validate(catalogue_payload(items))


def create_server(
    client: TestClient,
    headers: dict[str, str],
    **overrides: Any,
) -> dict[str, Any]:
    """Create a server and return its API representation."""

    payload: dict[str, Any] = {
        "name": "Maison",
        "host": "192.168.1.50",
        "port": 8080,
    }
    payload.update(overrides)

    response = client.post(
        "/api/v1/servers",
        json=payload,
        headers=headers,
    )

    assert response.status_code == 201, response.text

    return response.json()


def patch_catalogue(
    monkeypatch: pytest.MonkeyPatch,
    catalogue: Catalogue,
) -> None:
    """Replace the remote catalogue client with a fixed response."""

    monkeypatch.setattr(
        "app.modules.servers.services.fetch_catalogue",
        lambda **kwargs: catalogue,
    )


def patch_catalogue_failure(
    monkeypatch: pytest.MonkeyPatch,
    error: Exception | None = None,
) -> None:
    """Replace the remote catalogue client with a failure."""

    failure = error or CatalogueUnavailableError("Server unreachable")

    def _raise(**kwargs: Any) -> Catalogue:
        raise failure

    monkeypatch.setattr(
        "app.modules.servers.services.fetch_catalogue",
        _raise,
    )


def setup_library(
    client: TestClient,
    headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
    items: list[dict[str, Any]] | None = None,
) -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    """Create a server, synchronize a catalogue and return the media."""

    server = create_server(client, headers)
    patch_catalogue(monkeypatch, make_catalogue(items))

    sync_response = client.post(
        f"/api/v1/servers/{server['id']}/sync",
        headers=headers,
    )

    assert sync_response.status_code == 200, sync_response.text

    media_response = client.get(
        "/api/v1/media",
        params={"page_size": 100, "available_only": False},
        headers=headers,
    )

    assert media_response.status_code == 200, media_response.text

    media = {item["external_id"]: item for item in media_response.json()["items"]}

    return server, media
