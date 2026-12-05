"""Unit tests for MediaMTX path derivation."""

import pytest

from app.integrations.protocols.modes import mediamtx_path_for_mode


@pytest.mark.parametrize(
    ("mode", "path", "expected"),
    [
        ("hls", "/fable/index.m3u8", "fable"),
        ("hls", "/nested/fable/index.m3u8", "nested"),
        ("rtsp", "/fable", "fable"),
        ("rtsp", "/fable?token=1", "fable"),
        ("webrtc", "/webrtc-fable", "webrtc-fable"),
        ("http", "/videos/fable.mp4", None),
        ("hls_vod", "/hls-vod/fable/index.m3u8", None),
        ("hls", "/", None),
    ],
)
def test_mediamtx_path_for_mode(
    mode: str,
    path: str,
    expected: str | None,
) -> None:
    assert mediamtx_path_for_mode(mode, path) == expected
