"""HTTP integration tests for playback sessions."""

from datetime import timedelta
from typing import ClassVar
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.time import utc_now_naive
from app.integrations.mediamtx import (
    MediaMTXPath,
    MediaMTXPathReader,
    MediaMTXUnavailableError,
)
from app.modules.streaming.models import StreamSession
from app.modules.streaming.services import reconcile_stream_sessions
from tests.helpers import (
    audio_item,
    make_catalogue,
    patch_catalogue,
    register_user,
    setup_library,
    video_item,
)


def _create_stream(
    client: TestClient,
    headers: dict[str, str],
    media_id: str,
    preferred_mode: str = "auto",
):
    return client.post(
        "/api/v1/streams",
        json={
            "media_id": media_id,
            "preferred_mode": preferred_mode,
        },
        headers=headers,
    )


def test_stream_routes_require_authentication(client: TestClient) -> None:
    response = client.post(
        "/api/v1/streams",
        json={"media_id": "00000000-0000-0000-0000-000000000000"},
    )

    assert response.status_code == 401


def test_create_stream_auto_prefers_hls_vod(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    response = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
    )

    assert response.status_code == 201

    session = response.json()
    assert session["status"] == "active"
    assert session["mode"] == "hls_vod"
    assert session["preferred_mode"] == "auto"
    assert session["media_title"] == "Fable"
    assert session["stream_url"] == "http://192.168.1.50:8080/hls-vod/fable/index.m3u8"
    assert session["started_at"] is not None
    assert session["ended_at"] is None


@pytest.mark.parametrize(
    ("mode", "expected_url"),
    [
        (
            "http",
            "http://192.168.1.50:8080/videos/fable.mp4",
        ),
        (
            "hls",
            "http://192.168.1.50:8888/fable/index.m3u8",
        ),
        (
            "rtsp",
            "rtsp://192.168.1.50:8554/fable",
        ),
        (
            "webrtc",
            "http://192.168.1.50:8889/webrtc-fable",
        ),
    ],
)
def test_create_stream_explicit_mode(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
    mode: str,
    expected_url: str,
) -> None:
    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    response = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
        preferred_mode=mode,
    )

    assert response.status_code == 201
    assert response.json()["mode"] == mode
    assert response.json()["stream_url"] == expected_url


def test_audio_auto_uses_http(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [audio_item()],
    )

    response = _create_stream(
        client,
        auth_headers,
        media["ambiance"]["id"],
    )

    assert response.status_code == 201
    assert response.json()["mode"] == "http"
    assert (
        response.json()["stream_url"] == "http://192.168.1.50:8080/audio/ambiance.mp3"
    )


def test_unavailable_preferred_mode_returns_409(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [audio_item()],
    )

    response = _create_stream(
        client,
        auth_headers,
        media["ambiance"]["id"],
        preferred_mode="hls",
    )

    assert response.status_code == 409
    assert "not available" in response.json()["detail"]


def test_unknown_media_returns_404(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    response = _create_stream(
        client,
        auth_headers,
        "00000000-0000-0000-0000-000000000000",
    )

    assert response.status_code == 404


def test_media_from_another_user_returns_404(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    other_headers = register_user(
        client,
        email="other@example.com",
        username="other_user",
    )

    response = _create_stream(
        client,
        other_headers,
        media["fable"]["id"],
    )

    assert response.status_code == 404


def test_unavailable_media_returns_409(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    server, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    patch_catalogue(monkeypatch, make_catalogue([]))

    client.post(
        f"/api/v1/servers/{server['id']}/sync",
        headers=auth_headers,
    )

    response = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
    )

    assert response.status_code == 409
    assert "unavailable" in response.json()["detail"]


def test_get_status_and_stop_stream(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    created = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
    ).json()
    stream_id = created["id"]

    detail = client.get(
        f"/api/v1/streams/{stream_id}",
        headers=auth_headers,
    )

    assert detail.status_code == 200
    assert detail.json()["id"] == stream_id

    stream_status = client.get(
        f"/api/v1/streams/{stream_id}/status",
        headers=auth_headers,
    )

    assert stream_status.status_code == 200
    assert stream_status.json()["status"] == "active"

    stopped = client.delete(
        f"/api/v1/streams/{stream_id}",
        headers=auth_headers,
    )

    assert stopped.status_code == 200
    assert stopped.json()["status"] == "stopped"
    assert stopped.json()["ended_at"] is not None

    repeated = client.delete(
        f"/api/v1/streams/{stream_id}",
        headers=auth_headers,
    )

    assert repeated.status_code == 200
    assert repeated.json()["status"] == "stopped"

    final_status = client.get(
        f"/api/v1/streams/{stream_id}/status",
        headers=auth_headers,
    )

    assert final_status.json()["status"] == "stopped"


def test_stream_is_scoped_to_its_owner(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    stream_id = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
    ).json()["id"]

    other_headers = register_user(
        client,
        email="other@example.com",
        username="other_user",
    )

    assert (
        client.get(
            f"/api/v1/streams/{stream_id}",
            headers=other_headers,
        ).status_code
        == 404
    )
    assert (
        client.get(
            f"/api/v1/streams/{stream_id}/status",
            headers=other_headers,
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/v1/streams/{stream_id}",
            headers=other_headers,
        ).status_code
        == 404
    )


def test_stream_url_never_uses_localhost(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    response = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
    )

    assert response.status_code == 201
    assert "localhost" not in response.json()["stream_url"]
    assert "127.0.0.1" not in response.json()["stream_url"]


def _enable_fake_mediamtx(
    monkeypatch: pytest.MonkeyPatch,
) -> type:
    """Replace the MediaMTX client with a configurable fake."""

    monkeypatch.setattr(
        "app.modules.streaming.services.settings.mediamtx_api_enabled",
        True,
    )

    class FakeMediaMTX:
        path: ClassVar[MediaMTXPath | None] = None
        kicked_paths: ClassVar[list[str]] = []
        fail_kick: ClassVar[bool] = False

        def __init__(self) -> None:
            pass

        def get_path(self, name: str) -> MediaMTXPath | None:
            return self.path

        def kick_readers(self, name: str) -> int:
            if self.fail_kick:
                raise MediaMTXUnavailableError("MediaMTX down")

            self.kicked_paths.append(name)
            return 1

    monkeypatch.setattr(
        "app.modules.streaming.services.MediaMTXClient",
        FakeMediaMTX,
    )

    return FakeMediaMTX


def test_mediamtx_mode_starts_in_starting_state(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    fake_mediamtx = _enable_fake_mediamtx(monkeypatch)
    fake_mediamtx.path = None

    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    response = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
        preferred_mode="hls",
    )

    assert response.status_code == 201
    payload = response.json()
    assert payload["status"] == "starting"
    assert payload["started_at"] is None
    assert payload["mediamtx_path"] == "fable"

    session = db_session.get(StreamSession, UUID(payload["id"]))
    assert session is not None
    assert session.mediamtx_path == "fable"


def test_status_promotes_session_when_mediamtx_has_a_reader(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_mediamtx = _enable_fake_mediamtx(monkeypatch)
    fake_mediamtx.path = MediaMTXPath(
        name="fable",
        online=True,
        available=True,
        readers=[MediaMTXPathReader(id="reader-1", type="hlsSession")],
    )

    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    created = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
        preferred_mode="hls",
    ).json()

    response = client.get(
        f"/api/v1/streams/{created['id']}",
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["status"] == "active"
    assert response.json()["started_at"] is not None


def test_status_fails_starting_session_after_timeout(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    fake_mediamtx = _enable_fake_mediamtx(monkeypatch)
    fake_mediamtx.path = MediaMTXPath(name="fable", online=False)

    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    created = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
        preferred_mode="hls",
    ).json()

    session = db_session.get(StreamSession, UUID(created["id"]))
    assert session is not None
    session.created_at = utc_now_naive() - timedelta(seconds=60)
    db_session.commit()

    response = client.get(
        f"/api/v1/streams/{created['id']}/status",
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["status"] == "failed"
    assert "did not expose" in response.json()["error_message"]
    assert response.json()["ended_at"] is not None


def test_stop_kicks_mediamtx_readers(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_mediamtx = _enable_fake_mediamtx(monkeypatch)

    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    created = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
        preferred_mode="rtsp",
    ).json()

    response = client.delete(
        f"/api/v1/streams/{created['id']}",
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["status"] == "stopped"
    assert fake_mediamtx.kicked_paths == ["fable"]


def test_stop_succeeds_when_mediamtx_is_unavailable(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_mediamtx = _enable_fake_mediamtx(monkeypatch)
    fake_mediamtx.fail_kick = True

    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    created = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
        preferred_mode="webrtc",
    ).json()

    response = client.delete(
        f"/api/v1/streams/{created['id']}",
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["status"] == "stopped"


def test_startup_reconciliation_closes_orphan_mediamtx_session(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    fake_mediamtx = _enable_fake_mediamtx(monkeypatch)
    fake_mediamtx.path = MediaMTXPath(name="fable", online=False)

    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    created = _create_stream(
        client,
        auth_headers,
        media["fable"]["id"],
        preferred_mode="hls",
    ).json()

    session = db_session.get(StreamSession, UUID(created["id"]))
    assert session is not None
    session.created_at = utc_now_naive() - timedelta(seconds=60)
    db_session.commit()

    reconcile_stream_sessions(db_session)

    db_session.refresh(session)
    assert session.status == "stopped"
    assert session.ended_at is not None
