"""Tests for the catalogue HTTP client."""

import httpx
import pytest

from app.integrations.discovery.client import (
    CatalogueInvalidError,
    CatalogueUnavailableError,
    fetch_catalogue,
)
from tests.helpers import catalogue_payload


def make_transport(
    handler,
) -> httpx.MockTransport:
    """Create an in-memory HTTP transport for the client."""

    return httpx.MockTransport(handler)


def test_fetch_catalogue_parses_valid_payload() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/catalog.json"
        return httpx.Response(200, json=catalogue_payload())

    catalogue = fetch_catalogue(
        host="192.168.1.50",
        port=8080,
        transport=make_transport(handler),
    )

    assert catalogue.version == 1
    assert catalogue.items[0].id == "fable"
    assert catalogue.protocols["hls"].port == 8888


def test_fetch_catalogue_rejects_http_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="failure")

    with pytest.raises(CatalogueUnavailableError):
        fetch_catalogue(
            host="192.168.1.50",
            port=8080,
            transport=make_transport(handler),
        )


def test_fetch_catalogue_does_not_follow_redirects() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            302,
            headers={"Location": "http://example.com/catalog.json"},
        )

    with pytest.raises(CatalogueUnavailableError):
        fetch_catalogue(
            host="192.168.1.50",
            port=8080,
            transport=make_transport(handler),
        )


def test_fetch_catalogue_rejects_invalid_json() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="not json")

    with pytest.raises(CatalogueInvalidError):
        fetch_catalogue(
            host="192.168.1.50",
            port=8080,
            transport=make_transport(handler),
        )


def test_fetch_catalogue_rejects_invalid_structure() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"version": 1, "items": []})

    with pytest.raises(CatalogueInvalidError):
        fetch_catalogue(
            host="192.168.1.50",
            port=8080,
            transport=make_transport(handler),
        )


def test_fetch_catalogue_rejects_oversized_response() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b"x" * 500)

    with pytest.raises(CatalogueInvalidError):
        fetch_catalogue(
            host="192.168.1.50",
            port=8080,
            max_bytes=100,
            transport=make_transport(handler),
        )


def test_fetch_catalogue_maps_timeout() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("timeout")

    with pytest.raises(CatalogueUnavailableError):
        fetch_catalogue(
            host="192.168.1.50",
            port=8080,
            transport=make_transport(handler),
        )


def test_fetch_catalogue_maps_connection_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("unreachable")

    with pytest.raises(CatalogueUnavailableError):
        fetch_catalogue(
            host="192.168.1.50",
            port=8080,
            transport=make_transport(handler),
        )


def test_fetch_catalogue_rejects_public_target_before_request() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise AssertionError("The request must not be sent")

    with pytest.raises(ValueError):
        fetch_catalogue(
            host="8.8.8.8",
            port=8080,
            transport=make_transport(handler),
        )


def test_fetch_catalogue_rejects_unknown_protocol() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise AssertionError("The request must not be sent")

    with pytest.raises(ValueError):
        fetch_catalogue(
            host="192.168.1.50",
            port=8080,
            protocol="ftp",
            transport=make_transport(handler),
        )
