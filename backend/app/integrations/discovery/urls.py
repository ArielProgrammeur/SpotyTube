"""Network target validation used to prevent SSRF.

A media server is expected to live on the local network. The default policy
therefore accepts private addresses and rejects public, link-local,
multicast, reserved and unspecified addresses. Loopback is accepted only when
``ALLOW_LOOPBACK_SERVER_HOSTS`` is explicitly enabled (useful for local tests).
"""

import ipaddress
import re
import socket

SUPPORTED_PROTOCOLS = frozenset({"http", "https"})

_HOSTNAME_PATTERN = re.compile(r"^[A-Za-z0-9_.-]+$")


class TargetValidationError(ValueError):
    """The target is syntactically invalid or cannot be resolved."""


class InvalidTargetError(TargetValidationError):
    """The target host, port or protocol is invalid."""


class DisallowedTargetError(TargetValidationError):
    """The target resolves to an address that the SSRF policy forbids."""


def normalize_host(host: str) -> str:
    """Strip whitespace and IPv6 brackets from a host value."""

    normalized = host.strip()

    if normalized.startswith("[") and normalized.endswith("]"):
        normalized = normalized[1:-1]

    return normalized


def format_host_for_url(host: str) -> str:
    """Return a host safe to embed in a URL (IPv6 gets brackets)."""

    if ":" in host and not host.startswith("["):
        return f"[{host}]"

    return host


def validate_catalog_path(path: str) -> str:
    """Validate a catalogue path used to build an HTTP request."""

    normalized = path.strip()

    if not normalized or len(normalized) > 255:
        raise InvalidTargetError("The catalogue path is invalid")

    if not normalized.startswith("/"):
        raise InvalidTargetError("The catalogue path must start with '/'")

    forbidden = ("://", "\\", "..", "?", "#")

    if any(token in normalized for token in forbidden):
        raise InvalidTargetError("The catalogue path contains forbidden characters")

    if any(character.isspace() for character in normalized):
        raise InvalidTargetError("The catalogue path must not contain whitespace")

    return normalized


def _is_allowed_address(
    address: ipaddress.IPv4Address | ipaddress.IPv6Address,
    *,
    allow_loopback: bool,
) -> bool:
    if address.is_loopback:
        return allow_loopback

    if (
        address.is_link_local
        or address.is_multicast
        or address.is_reserved
        or address.is_unspecified
    ):
        return False

    return address.is_private


def _normalize_address(
    address: ipaddress.IPv4Address | ipaddress.IPv6Address,
) -> ipaddress.IPv4Address | ipaddress.IPv6Address:
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        return address.ipv4_mapped

    return address


def _validate_hostname(host: str) -> None:
    if len(host) > 253 or not _HOSTNAME_PATTERN.fullmatch(host):
        raise InvalidTargetError("The server host is invalid")

    for label in host.rstrip(".").split("."):
        if not label or len(label) > 63:
            raise InvalidTargetError("The server host is invalid")


def resolve_target(
    host: str,
    port: int,
    *,
    allow_loopback: bool,
) -> list[ipaddress.IPv4Address | ipaddress.IPv6Address]:
    """Resolve a host and validate every returned address."""

    normalized = normalize_host(host)

    if not normalized or len(normalized) > 255:
        raise InvalidTargetError("The server host is invalid")

    if not isinstance(port, int) or isinstance(port, bool) or not 1 <= port <= 65535:
        raise InvalidTargetError("The server port is invalid")

    try:
        literal = ipaddress.ip_address(normalized)

    except ValueError:
        _validate_hostname(normalized)

        try:
            records = socket.getaddrinfo(
                normalized,
                port,
                type=socket.SOCK_STREAM,
            )
        except socket.gaierror as exc:
            raise InvalidTargetError("The server host cannot be resolved") from exc

        addresses = {
            _normalize_address(ipaddress.ip_address(record[4][0].split("%", 1)[0]))
            for record in records
        }

    else:
        addresses = {_normalize_address(literal)}

    if not addresses:
        raise InvalidTargetError("The server host cannot be resolved")

    for address in addresses:
        if not _is_allowed_address(address, allow_loopback=allow_loopback):
            raise DisallowedTargetError(
                "The server address is not allowed by the network policy"
            )

    return sorted(addresses, key=str)


def validate_target(
    host: str,
    port: int,
    protocol: str,
    *,
    allow_loopback: bool,
) -> list[ipaddress.IPv4Address | ipaddress.IPv6Address]:
    """Validate the protocol and network target of a media server."""

    if protocol not in SUPPORTED_PROTOCOLS:
        raise InvalidTargetError("The server protocol is not supported")

    return resolve_target(host, port, allow_loopback=allow_loopback)


def build_base_url(protocol: str, host: str, port: int) -> str:
    """Build a base URL from a previously validated target."""

    return f"{protocol}://{format_host_for_url(normalize_host(host))}:{port}"
