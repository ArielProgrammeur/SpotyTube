"""Default protocol configuration used when a server has not been synced."""

from app.integrations.discovery.urls import format_host_for_url, normalize_host

DEFAULT_PROTOCOL_SCHEMES: dict[str, str] = {
    "http": "http",
    "hls": "http",
    "hls_vod": "http",
    "rtsp": "rtsp",
    "webrtc": "http",
}

DEFAULT_PROTOCOL_PORTS: dict[str, int] = {
    "http": 8080,
    "hls": 8888,
    "hls_vod": 8080,
    "rtsp": 8554,
    "webrtc": 8889,
}

# HLS first for mobile playback, then progressively heavier protocols.
AUTO_MODE_PRIORITY: tuple[str, ...] = (
    "hls_vod",
    "hls",
    "http",
    "rtsp",
    "webrtc",
)

# Modes served by MediaMTX and the reader type each one creates.
MEDIAMTX_READER_TYPES: dict[str, str] = {
    "hls": "hlsSession",
    "rtsp": "rtspSession",
    "webrtc": "webRTCSession",
}

MEDIAMTX_MODES = frozenset(MEDIAMTX_READER_TYPES)


def mediamtx_path_for_mode(mode: str, path: str) -> str | None:
    """Return the MediaMTX path name used by a catalogue media path.

    HTTP and HLS VOD are served by Nginx, not MediaMTX, so they return
    ``None``. HLS uses the first segment of ``/<name>/index.m3u8`` while RTSP
    and WebRTC use the whole trimmed path.
    """

    if mode not in MEDIAMTX_MODES:
        return None

    clean_path = path.split("?", 1)[0].strip("/")

    if not clean_path:
        return None

    if mode == "hls":
        return clean_path.split("/", 1)[0] or None

    return clean_path


def build_stream_url(
    *,
    host: str,
    protocol: str,
    path: str,
    protocols: dict[str, dict[str, object]] | None = None,
) -> str:
    """Build a playback URL from the LAN host and the catalogue protocol map."""

    config = (protocols or {}).get(protocol, {})

    scheme = str(config.get("scheme") or DEFAULT_PROTOCOL_SCHEMES.get(protocol, ""))
    port = int(config.get("port") or DEFAULT_PROTOCOL_PORTS.get(protocol, 0))

    if not scheme or port <= 0:
        raise ValueError(f"Unsupported stream protocol: {protocol}")

    return f"{scheme}://{format_host_for_url(normalize_host(host))}:{port}{path}"
