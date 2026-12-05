"""HTTP client used to fetch and validate a media server catalogue."""

import json

import httpx
from pydantic import ValidationError

from app.core.config import settings
from app.integrations.discovery.schemas import Catalogue
from app.integrations.discovery.urls import (
    build_base_url,
    validate_catalog_path,
    validate_target,
)


class CatalogueError(Exception):
    """Base class for catalogue retrieval errors."""


class CatalogueUnavailableError(CatalogueError):
    """The remote catalogue could not be reached."""


class CatalogueInvalidError(CatalogueError):
    """The remote catalogue is not a valid StreamLAN catalogue."""


def fetch_catalogue(
    *,
    host: str,
    port: int,
    protocol: str = "http",
    path: str = "/catalog.json",
    timeout: float | None = None,
    max_bytes: int | None = None,
    allow_loopback: bool | None = None,
    transport: httpx.BaseTransport | None = None,
) -> Catalogue:
    """Fetch and validate a catalogue from a media server.

    The target is validated before any connection is opened. Redirects are
    disabled, and the response size is bounded to avoid memory exhaustion.
    """

    request_timeout = (
        settings.server_request_timeout_seconds if timeout is None else timeout
    )
    response_limit = settings.catalogue_max_bytes if max_bytes is None else max_bytes
    loopback_allowed = (
        settings.allow_loopback_server_hosts
        if allow_loopback is None
        else allow_loopback
    )

    validate_target(
        host,
        port,
        protocol,
        allow_loopback=loopback_allowed,
    )
    catalogue_path = validate_catalog_path(path)
    url = f"{build_base_url(protocol, host, port)}{catalogue_path}"

    try:
        with (
            httpx.Client(
                timeout=request_timeout,
                follow_redirects=False,
                trust_env=False,
                headers={"Accept": "application/json"},
                transport=transport,
            ) as client,
            client.stream("GET", url) as response,
        ):
            if response.status_code != 200:
                raise CatalogueUnavailableError(
                    f"The catalogue endpoint returned HTTP {response.status_code}"
                )

            content_length = response.headers.get("content-length")

            if content_length is not None:
                try:
                    declared_size = int(content_length)
                except ValueError:
                    declared_size = 0

                if declared_size > response_limit:
                    raise CatalogueInvalidError("The catalogue response is too large")

            content = bytearray()

            for chunk in response.iter_bytes():
                content.extend(chunk)

                if len(content) > response_limit:
                    raise CatalogueInvalidError("The catalogue response is too large")

    except httpx.TimeoutException as exc:
        raise CatalogueUnavailableError("The catalogue request timed out") from exc

    except httpx.HTTPError as exc:
        raise CatalogueUnavailableError(
            "The catalogue endpoint is unreachable"
        ) from exc

    try:
        payload = json.loads(content.decode("utf-8-sig"))

    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise CatalogueInvalidError("The catalogue response is not valid JSON") from exc

    try:
        return Catalogue.model_validate(payload)

    except ValidationError as exc:
        message = str(exc).splitlines()[0]

        raise CatalogueInvalidError(f"The catalogue is invalid: {message}") from exc
