"""HTTP integration tests for the media library."""

import pytest
from fastapi.testclient import TestClient

from tests.helpers import (
    audio_item,
    make_catalogue,
    patch_catalogue,
    register_user,
    setup_library,
    video_item,
)


def test_media_routes_require_authentication(client: TestClient) -> None:
    assert client.get("/api/v1/media").status_code == 401
    assert client.get("/api/v1/media/categories").status_code == 401


def test_empty_library(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    response = client.get("/api/v1/media", headers=auth_headers)

    assert response.status_code == 200
    assert response.json() == {
        "items": [],
        "total": 0,
        "page": 1,
        "page_size": 20,
        "pages": 0,
    }


def test_list_media_returns_catalogue_entries(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, media = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item(), audio_item()],
    )

    response = client.get("/api/v1/media", headers=auth_headers)

    assert response.status_code == 200

    payload = response.json()
    assert payload["total"] == 2
    assert payload["pages"] == 1

    titles = {item["title"] for item in payload["items"]}
    assert titles == {"Ambiance", "Fable"}
    assert media["fable"]["type"] == "video"
    assert media["ambiance"]["type"] == "audio"


def test_filter_media_by_type(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item(), audio_item()],
    )

    response = client.get(
        "/api/v1/media",
        params={"type": "audio"},
        headers=auth_headers,
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["items"][0]["type"] == "audio"


def test_search_media(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item(), audio_item()],
    )

    response = client.get(
        "/api/v1/media/search",
        params={"q": "fab"},
        headers=auth_headers,
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["items"][0]["external_id"] == "fable"

    empty = client.get(
        "/api/v1/media/search",
        params={"q": "unknown"},
        headers=auth_headers,
    )

    assert empty.status_code == 200
    assert empty.json()["total"] == 0


def test_search_requires_a_query(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    response = client.get(
        "/api/v1/media/search",
        headers=auth_headers,
    )

    assert response.status_code == 422


def test_media_categories(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    setup_library(
        client,
        auth_headers,
        monkeypatch,
        [
            video_item("first", "Premier"),
            video_item("second", "Second"),
            audio_item(),
        ],
    )

    response = client.get(
        "/api/v1/media/categories",
        headers=auth_headers,
    )

    assert response.status_code == 200

    categories = {
        category["id"]: category for category in response.json()["categories"]
    }

    assert categories["all"]["count"] == 3
    assert categories["video"]["count"] == 2
    assert categories["audio"]["count"] == 1


def test_media_pagination(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    setup_library(
        client,
        auth_headers,
        monkeypatch,
        [
            video_item("alpha", "Alpha"),
            video_item("beta", "Beta"),
            audio_item("gamma", "Gamma"),
        ],
    )

    first_page = client.get(
        "/api/v1/media",
        params={"page": 1, "page_size": 2},
        headers=auth_headers,
    ).json()

    assert first_page["total"] == 3
    assert first_page["pages"] == 2
    assert len(first_page["items"]) == 2

    second_page = client.get(
        "/api/v1/media",
        params={"page": 2, "page_size": 2},
        headers=auth_headers,
    ).json()

    assert len(second_page["items"]) == 1


def test_media_page_size_is_bounded(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    response = client.get(
        "/api/v1/media",
        params={"page_size": 101},
        headers=auth_headers,
    )

    assert response.status_code == 422


def test_get_media_detail(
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
    media_id = media["fable"]["id"]

    response = client.get(
        f"/api/v1/media/{media_id}",
        headers=auth_headers,
    )

    assert response.status_code == 200

    payload = response.json()
    assert payload["id"] == media_id
    assert payload["server_name"] == "Maison"
    assert payload["video_codec"] == "h264"
    assert payload["container"] == "mp4"


def test_unknown_media_returns_404(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    response = client.get(
        "/api/v1/media/00000000-0000-0000-0000-000000000000",
        headers=auth_headers,
    )

    assert response.status_code == 404


def test_media_is_scoped_to_its_owner(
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
    media_id = media["fable"]["id"]

    other_headers = register_user(
        client,
        email="other@example.com",
        username="other_user",
    )

    detail = client.get(
        f"/api/v1/media/{media_id}",
        headers=other_headers,
    )
    assert detail.status_code == 404

    listing = client.get(
        "/api/v1/media",
        headers=other_headers,
    )
    assert listing.status_code == 200
    assert listing.json()["total"] == 0


def test_server_filter_requires_ownership(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    server, _ = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item()],
    )

    response = client.get(
        "/api/v1/media",
        params={"server_id": server["id"]},
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["total"] == 1

    other_headers = register_user(
        client,
        email="other@example.com",
        username="other_user",
    )

    forbidden_server = client.get(
        "/api/v1/media",
        params={"server_id": server["id"]},
        headers=other_headers,
    )

    assert forbidden_server.status_code == 404


def test_unavailable_media_is_hidden_by_default(
    client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    server, _ = setup_library(
        client,
        auth_headers,
        monkeypatch,
        [video_item(), audio_item()],
    )

    patch_catalogue(monkeypatch, make_catalogue([video_item()]))

    client.post(
        f"/api/v1/servers/{server['id']}/sync",
        headers=auth_headers,
    )

    available = client.get(
        "/api/v1/media",
        headers=auth_headers,
    ).json()

    assert available["total"] == 1

    every_media = client.get(
        "/api/v1/media",
        params={"available_only": False},
        headers=auth_headers,
    ).json()

    assert every_media["total"] == 2
