"""HTTP integration tests for LAN media servers."""

import pytest
from fastapi.testclient import TestClient

from tests.helpers import (
    audio_item,
    create_server,
    make_catalogue,
    patch_catalogue,
    patch_catalogue_failure,
    register_user,
    setup_library,
    video_item,
)


def _server_url(server: dict, suffix: str = "") -> str:
    return f"/api/v1/servers/{server['id']}{suffix}"


def test_server_routes_require_authentication(client: TestClient) -> None:
    response = client.get("/api/v1/servers")

    assert response.status_code == 401


def test_register_and_get_server(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    server = create_server(
        client,
        auth_headers,
        name="Salon",
        host="192.168.1.50",
        port=8080,
    )

    assert server["name"] == "Salon"
    assert server["host"] == "192.168.1.50"
    assert server["port"] == 8080
    assert server["status"] == "unknown"
    assert server["protocols"] == {}

    response = client.get(
        _server_url(server),
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["id"] == server["id"]


@pytest.mark.parametrize(
    "host",
    ["http://192.168.1.50", "192.168.1.50/path", "host name"],
)
def test_register_rejects_invalid_host(
    client: TestClient,
    auth_headers: dict[str, str],
    host: str,
) -> None:
    response = client.post(
        "/api/v1/servers",
        json={"name": "Invalid", "host": host, "port": 8080},
        headers=auth_headers,
    )

    assert response.status_code == 422


@pytest.mark.parametrize("port", [0, 65_536])
def test_register_rejects_invalid_port(
    client: TestClient,
    auth_headers: dict[str, str],
    port: int,
) -> None:
    response = client.post(
        "/api/v1/servers",
        json={
            "name": "Invalid",
            "host": "192.168.1.50",
            "port": port,
        },
        headers=auth_headers,
    )

    assert response.status_code == 422


def test_register_rejects_duplicate_target(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    create_server(client, auth_headers)

    response = client.post(
        "/api/v1/servers",
        json={
            "name": "Duplicate",
            "host": "192.168.1.50",
            "port": 8080,
        },
        headers=auth_headers,
    )

    assert response.status_code == 409
    assert response.json()["detail"]


def test_list_servers_returns_only_owned_servers(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    own_server = create_server(client, auth_headers)

    other_headers = register_user(
        client,
        email="other@example.com",
        username="other_user",
    )
    create_server(
        client,
        other_headers,
        name="Autre",
        host="10.0.0.20",
    )

    response = client.get("/api/v1/servers", headers=auth_headers)

    assert response.status_code == 200
    servers = response.json()
    assert [server["id"] for server in servers] == [own_server["id"]]


def test_get_server_of_another_user_returns_404(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    server = create_server(client, auth_headers)

    other_headers = register_user(
        client,
        email="other@example.com",
        username="other_user",
    )

    response = client.get(
        _server_url(server),
        headers=other_headers,
    )

    assert response.status_code == 404


def test_delete_server(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    server = create_server(client, auth_headers)

    response = client.delete(
        _server_url(server),
        headers=auth_headers,
    )

    assert response.status_code == 204

    response = client.get(
        _server_url(server),
        headers=auth_headers,
    )

    assert response.status_code == 404


def test_health_check_persists_online_status(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    server = create_server(client, auth_headers)
    patch_catalogue(monkeypatch, make_catalogue())

    response = client.get(
        _server_url(server, "/health"),
        headers=auth_headers,
    )

    assert response.status_code == 200

    health = response.json()
    assert health["status"] == "online"
    assert health["latency_ms"] is not None
    assert health["protocols"]["hls"]["port"] == 8888
    assert health["error"] is None

    stored = client.get(
        _server_url(server),
        headers=auth_headers,
    ).json()

    assert stored["status"] == "online"
    assert stored["last_checked_at"] is not None


def test_health_check_returns_offline_without_api_error(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    server = create_server(client, auth_headers)
    patch_catalogue_failure(monkeypatch)

    response = client.get(
        _server_url(server, "/health"),
        headers=auth_headers,
    )

    assert response.status_code == 200

    health = response.json()
    assert health["status"] == "offline"
    assert health["error"] == "Server unreachable"

    stored = client.get(
        _server_url(server),
        headers=auth_headers,
    ).json()

    assert stored["status"] == "offline"
    assert stored["last_error"] == "Server unreachable"


def test_health_check_rejects_disallowed_target(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    server = create_server(
        client,
        auth_headers,
        host="8.8.8.8",
    )

    response = client.get(
        _server_url(server, "/health"),
        headers=auth_headers,
    )

    assert response.status_code == 200

    health = response.json()
    assert health["status"] == "error"
    assert "not allowed" in health["error"]


def test_connect_server_success(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    server = create_server(client, auth_headers)
    patch_catalogue(monkeypatch, make_catalogue())

    response = client.post(
        _server_url(server, "/connect"),
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["status"] == "online"


def test_connect_server_failure_returns_502(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    server = create_server(client, auth_headers)
    patch_catalogue_failure(monkeypatch)

    response = client.post(
        _server_url(server, "/connect"),
        headers=auth_headers,
    )

    assert response.status_code == 502
    assert response.json()["detail"] == "Server unreachable"


def test_connect_server_of_another_user_returns_404(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    server = create_server(client, auth_headers)

    other_headers = register_user(
        client,
        email="other@example.com",
        username="other_user",
    )

    response = client.post(
        _server_url(server, "/connect"),
        headers=other_headers,
    )

    assert response.status_code == 404


def test_sync_imports_media(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    server = create_server(client, auth_headers)
    patch_catalogue(
        monkeypatch,
        make_catalogue([video_item(), audio_item()]),
    )

    response = client.post(
        _server_url(server, "/sync"),
        headers=auth_headers,
    )

    assert response.status_code == 200

    summary = response.json()
    assert summary["added"] == 2
    assert summary["updated"] == 0
    assert summary["marked_unavailable"] == 0
    assert summary["total"] == 2

    media_response = client.get(
        "/api/v1/media",
        params={"page_size": 100},
        headers=auth_headers,
    )

    assert media_response.status_code == 200

    payload = media_response.json()
    assert payload["total"] == 2

    by_external_id = {item["external_id"]: item for item in payload["items"]}

    assert by_external_id["fable"]["container"] == "mp4"
    assert by_external_id["fable"]["server_name"] == "Maison"
    assert by_external_id["fable"]["paths"]["hls_vod"]
    assert by_external_id["ambiance"]["container"] == "mp3"
    assert by_external_id["ambiance"]["audio_codec"] == "mp3"


def test_sync_marks_missing_media_unavailable(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    server, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item(), audio_item()],
    )
    audio_id = media["ambiance"]["id"]

    patch_catalogue(monkeypatch, make_catalogue([video_item()]))

    response = client.post(
        _server_url(server, "/sync"),
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["marked_unavailable"] == 1

    available = client.get(
        "/api/v1/media",
        headers=auth_headers,
    ).json()
    assert available["total"] == 1

    all_media = client.get(
        "/api/v1/media",
        params={"available_only": False},
        headers=auth_headers,
    ).json()
    assert all_media["total"] == 2

    audio = client.get(
        f"/api/v1/media/{audio_id}",
        headers=auth_headers,
    )

    assert audio.status_code == 200
    assert audio.json()["is_available"] is False


def test_sync_failure_returns_502(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    server = create_server(client, auth_headers)
    patch_catalogue_failure(monkeypatch)

    response = client.post(
        _server_url(server, "/sync"),
        headers=auth_headers,
    )

    assert response.status_code == 502


def test_sync_requires_ownership(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    server = create_server(client, auth_headers)

    other_headers = register_user(
        client,
        email="other@example.com",
        username="other_user",
    )

    response = client.post(
        _server_url(server, "/sync"),
        headers=other_headers,
    )

    assert response.status_code == 404


def test_delete_server_cascades_media_and_sessions(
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
    media_id = media["fable"]["id"]

    stream_response = client.post(
        "/api/v1/streams",
        json={"media_id": media_id},
        headers=auth_headers,
    )

    assert stream_response.status_code == 201
    stream_id = stream_response.json()["id"]

    response = client.delete(
        _server_url(server),
        headers=auth_headers,
    )

    assert response.status_code == 204

    assert (
        client.get(
            f"/api/v1/media/{media_id}",
            headers=auth_headers,
        ).status_code
        == 404
    )
    assert (
        client.get(
            f"/api/v1/streams/{stream_id}",
            headers=auth_headers,
        ).status_code
        == 404
    )
