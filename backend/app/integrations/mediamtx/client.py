"""Synchronous client for the MediaMTX control API.

The API is used only as a supervision and stop plane:

* the backend reads the state of the ephemeral paths started by ``runOnDemand``;
* it kicks the readers of a path when a logical playback session is stopped;
* it never starts ffmpeg itself, so the existing MediaMTX configuration and
  on-demand transcoding stay the single source of truth.

The client is intentionally small: it exposes the operations the API needs and
accepts an ``httpx`` transport so unit tests never touch the real server.
"""

from __future__ import annotations

import logging
from urllib.parse import quote

import httpx

from app.core.config import settings
from app.core.exceptions import ExternalServiceError
from app.integrations.mediamtx.schemas import MediaMTXPath

logger = logging.getLogger(__name__)

_KICK_ENDPOINTS: dict[str, str] = {
    "hlsSession": "/v3/hls/sessions/kick",
    "rtspConn": "/v3/rtsp/conns/kick",
    "rtspSession": "/v3/rtsp/sessions/kick",
    "webRTCSession": "/v3/webrtc/sessions/kick",
}


class MediaMTXUnavailableError(ExternalServiceError):
    """The MediaMTX control API could not be reached or answered."""


class MediaMTXClient:
    """Minimal client for the MediaMTX v3 control API."""

    def __init__(
        self,
        *,
        base_url: str | None = None,
        timeout: float | None = None,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._base_url = (base_url or settings.mediamtx_api_url).rstrip("/")
        self._timeout = (
            timeout if timeout is not None else settings.mediamtx_api_timeout_seconds
        )
        self._transport = transport

    def get_path(self, name: str) -> MediaMTXPath | None:
        """Return one path state, or ``None`` when MediaMTX does not know it."""

        path = f"/v3/paths/get/{quote(name, safe='')}"
        response = self._request("GET", path)

        if response.status_code == 404:
            return None

        self._ensure_success(response, "GET", path)

        return MediaMTXPath.model_validate(response.json())

    def kick_readers(self, name: str) -> int:
        """Kick every reader attached to a path and return the number kicked.

        The source publisher is not listed as a reader by MediaMTX, so it is
        never kicked directly. Once the last reader is gone, ``runOnDemand``
        stops ffmpeg after its configured close delay.
        """

        path = self.get_path(name)

        if path is None:
            return 0

        kicked = 0

        for reader in path.readers:
            endpoint = _KICK_ENDPOINTS.get(reader.type)

            if endpoint is None:
                logger.debug(
                    "Leaving MediaMTX reader %s of unsupported type %s",
                    reader.id,
                    reader.type,
                )
                continue

            target = f"{endpoint}/{quote(reader.id, safe='')}"
            response = self._request("POST", target)

            if response.status_code == 404:
                # The reader already disappeared between the two calls.
                continue

            self._ensure_success(response, "POST", target)
            kicked += 1

        return kicked

    def _request(self, method: str, path: str) -> httpx.Response:
        """Execute one API request and translate transport failures."""

        try:
            with httpx.Client(
                base_url=self._base_url,
                timeout=self._timeout,
                transport=self._transport,
            ) as client:
                return client.request(method, path)

        except httpx.HTTPError as exc:
            raise MediaMTXUnavailableError(
                f"MediaMTX control API is unreachable: {exc}"
            ) from exc

    @staticmethod
    def _ensure_success(
        response: httpx.Response,
        method: str,
        path: str,
    ) -> None:
        """Raise a domain error for any unexpected HTTP response."""

        if response.status_code < 400:
            return

        detail = response.text.strip().replace("\n", " ")[:200]

        raise MediaMTXUnavailableError(
            f"MediaMTX API returned {response.status_code} for "
            f"{method} {path}" + (f": {detail}" if detail else "")
        )
