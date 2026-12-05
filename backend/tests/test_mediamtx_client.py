"""Unit tests for the MediaMTX control API client."""

import httpx
import pytest

from app.integrations.mediamtx import (
    MediaMTXClient,
    MediaMTXUnavailableError,
)


def _client(handler) -> MediaMTXClient:
    """Build a client whose HTTP layer is fully mocked."""

    return MediaMTXClient(
        base_url="http://mediamtx.test",
        timeout=1.0,
        transport=httpx.MockTransport(handler),
    )


def _path_payload(readers: list[dict[str, str]] | None = None) -> dict:
    return {
        "name": "fable",
        "online": True,
        "available": True,
        "readers": readers or [],
        "source": {"id": "source-1", "type": "rtspSession"},
    }


def test_get_path_parses_online_state_and_readers() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.method == "GET"
        assert request.url.path == "/v3/paths/get/fable"
        return httpx.Response(
            200,
            json=_path_payload([{"id": "reader-1", "type": "hlsSession"}]),
        )

    path = _client(handler).get_path("fable")

    assert path is not None
    assert path.name == "fable"
    assert path.online is True
    assert path.available is True
    assert [reader.type for reader in path.readers] == ["hlsSession"]
    assert path.source == {"id": "source-1", "type": "rtspSession"}


def test_get_path_returns_none_when_mediamtx_does_not_know_it() -> None:
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"error": "path not found"})

    assert _client(handler).get_path("missing") is None


def test_kick_readers_targets_each_supported_reader_type() -> None:
    calls: list[tuple[str, str]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append((request.method, request.url.path))

        if request.method == "GET":
            return httpx.Response(
                200,
                json=_path_payload(
                    [
                        {"id": "hls-1", "type": "hlsSession"},
                        {"id": "rtsp-1", "type": "rtspSession"},
                        {"id": "rtc-1", "type": "webRTCSession"},
                        {"id": "internal-1", "type": "hidden"},
                    ]
                ),
            )

        return httpx.Response(200, json={"status": "ok"})

    kicked = _client(handler).kick_readers("fable")

    assert kicked == 3
    assert calls == [
        ("GET", "/v3/paths/get/fable"),
        ("POST", "/v3/hls/sessions/kick/hls-1"),
        ("POST", "/v3/rtsp/sessions/kick/rtsp-1"),
        ("POST", "/v3/webrtc/sessions/kick/rtc-1"),
    ]


def test_kick_readers_ignores_reader_that_disappeared() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.method == "GET":
            return httpx.Response(
                200,
                json=_path_payload([{"id": "hls-1", "type": "hlsSession"}]),
            )

        return httpx.Response(404, json={"error": "session not found"})

    assert _client(handler).kick_readers("fable") == 0


def test_transport_failure_raises_domain_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    with pytest.raises(MediaMTXUnavailableError, match="unreachable"):
        _client(handler).get_path("fable")


def test_unexpected_status_raises_domain_error() -> None:
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="internal failure")

    with pytest.raises(MediaMTXUnavailableError, match="500"):
        _client(handler).get_path("fable")
