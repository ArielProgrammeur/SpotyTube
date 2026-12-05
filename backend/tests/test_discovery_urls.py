"""Tests for the SSRF and target validation helpers."""

import pytest

from app.integrations.discovery.urls import (
    DisallowedTargetError,
    InvalidTargetError,
    build_base_url,
    resolve_target,
    validate_catalog_path,
    validate_target,
)


@pytest.mark.parametrize(
    "host",
    ["192.168.1.10", "10.0.0.5", "172.16.4.20"],
)
def test_private_lan_addresses_are_allowed(host: str) -> None:
    addresses = resolve_target(host, 8080, allow_loopback=False)

    assert addresses


def test_ipv4_mapped_private_address_is_allowed() -> None:
    addresses = resolve_target(
        "::ffff:192.168.1.10",
        8080,
        allow_loopback=False,
    )

    assert addresses


def test_loopback_requires_opt_in() -> None:
    with pytest.raises(DisallowedTargetError):
        resolve_target("127.0.0.1", 8080, allow_loopback=False)

    with pytest.raises(DisallowedTargetError):
        resolve_target("::1", 8080, allow_loopback=False)


@pytest.mark.parametrize("host", ["127.0.0.1", "::1", "localhost"])
def test_loopback_is_allowed_when_enabled(host: str) -> None:
    addresses = resolve_target(host, 8080, allow_loopback=True)

    assert addresses


@pytest.mark.parametrize("host", ["8.8.8.8", "1.1.1.1"])
def test_public_addresses_are_rejected(host: str) -> None:
    with pytest.raises(DisallowedTargetError):
        resolve_target(host, 8080, allow_loopback=False)


@pytest.mark.parametrize(
    "host",
    [
        "169.254.1.1",
        "fe80::1",
        "224.0.0.1",
        "0.0.0.0",
        "240.0.0.1",
    ],
)
def test_sensitive_addresses_are_rejected(host: str) -> None:
    with pytest.raises(DisallowedTargetError):
        resolve_target(host, 8080, allow_loopback=False)


@pytest.mark.parametrize(
    "host",
    ["http://example.local", "host/path", "host name", ""],
)
def test_invalid_hosts_are_rejected(host: str) -> None:
    with pytest.raises(InvalidTargetError):
        resolve_target(host, 8080, allow_loopback=False)


@pytest.mark.parametrize("port", [0, 65_536, -1])
def test_invalid_ports_are_rejected(port: int) -> None:
    with pytest.raises(InvalidTargetError):
        resolve_target("192.168.1.10", port, allow_loopback=False)


def test_unsupported_protocol_is_rejected() -> None:
    with pytest.raises(InvalidTargetError):
        validate_target(
            "192.168.1.10",
            8080,
            "ftp",
            allow_loopback=False,
        )


def test_build_base_url_brackets_ipv6() -> None:
    assert build_base_url("http", "::1", 8080) == "http://[::1]:8080"
    assert build_base_url("http", "192.168.1.10", 8080) == "http://192.168.1.10:8080"


@pytest.mark.parametrize(
    "path",
    ["/catalog.json", "/media/catalog.json"],
)
def test_valid_catalog_paths(path: str) -> None:
    assert validate_catalog_path(path) == path


@pytest.mark.parametrize(
    "path",
    [
        "catalog.json",
        "/../secret",
        "/catalog.json?x=1",
        "/catalog with space.json",
        "/catalog\\file.json",
    ],
)
def test_invalid_catalog_paths_are_rejected(path: str) -> None:
    with pytest.raises(InvalidTargetError):
        validate_catalog_path(path)
