"""Business logic for registered LAN media servers."""

import logging
from pathlib import PurePosixPath
from time import perf_counter
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import ConflictError, ExternalServiceError, NotFoundError
from app.core.time import utc_now_naive
from app.integrations.discovery.client import (
    CatalogueInvalidError,
    CatalogueUnavailableError,
    fetch_catalogue,
)
from app.integrations.discovery.schemas import Catalogue, CatalogueItem
from app.integrations.discovery.urls import TargetValidationError
from app.modules.media.models import Media
from app.modules.servers.models import Server
from app.modules.servers.schemas import (
    ServerCreate,
    ServerHealthResponse,
    ServerSyncResponse,
)

logger = logging.getLogger(__name__)


class ServerNotFoundError(NotFoundError):
    """The server does not exist or belongs to another user."""


class DuplicateServerError(ConflictError):
    """A server with the same target is already registered."""


class ServerUnavailableError(ExternalServiceError):
    """The remote server could not be reached or validated."""


def _fetch_server_catalogue(server: Server) -> Catalogue:
    """Fetch the catalogue using the configured security policy."""

    return fetch_catalogue(
        host=server.host,
        port=server.port,
        protocol=server.protocol,
        path=server.catalog_path,
        timeout=settings.server_request_timeout_seconds,
        max_bytes=settings.catalogue_max_bytes,
        allow_loopback=settings.allow_loopback_server_hosts,
    )


def _apply_catalogue(server: Server, catalogue: Catalogue) -> None:
    """Persist a successful catalogue check."""

    server.protocols = {
        name: {
            "scheme": protocol.scheme,
            "port": protocol.port,
        }
        for name, protocol in catalogue.protocols.items()
    }
    server.status = "online"
    server.last_checked_at = utc_now_naive()
    server.last_error = None


def _mark_failure(server: Server, status: str, message: str) -> None:
    """Persist a failed catalogue check."""

    server.status = status
    server.last_checked_at = utc_now_naive()
    server.last_error = message


def _derive_container(paths: dict[str, str]) -> str | None:
    """Derive a short container name from a media path."""

    path = paths.get("http") or next(iter(paths.values()), None)

    if path is None:
        return None

    suffix = PurePosixPath(path).suffix

    return suffix[1:].lower() if suffix else None


def _apply_item(media: Media, item: CatalogueItem) -> None:
    """Copy validated catalogue metadata onto a media row."""

    media.type = item.type
    media.title = item.title
    media.duration = item.duration
    media.size_bytes = item.size_bytes
    media.bitrate_kbps = item.bitrate_kbps
    media.video_codec = item.video_codec
    media.audio_codec = item.audio_codec
    media.width = item.width
    media.height = item.height
    media.container = _derive_container(item.paths)
    media.thumbnail_path = item.thumbnail
    media.paths = dict(item.paths)
    media.is_available = True


def list_servers(db: Session, user_id: UUID) -> list[Server]:
    """Return every server owned by a user."""

    return list(
        db.scalars(
            select(Server)
            .where(Server.user_id == user_id)
            .order_by(Server.created_at.asc(), Server.name.asc())
        )
    )


def get_server(db: Session, user_id: UUID, server_id: UUID) -> Server:
    """Return one owned server or raise a not-found error."""

    server = db.scalar(
        select(Server).where(
            Server.id == server_id,
            Server.user_id == user_id,
        )
    )

    if server is None:
        raise ServerNotFoundError("Server not found")

    return server


def create_server(
    db: Session,
    user_id: UUID,
    payload: ServerCreate,
) -> Server:
    """Register a server after syntactic validation.

    Network resolution and the SSRF policy are applied when the user runs a
    health check, a connection test or a catalogue synchronization.
    """

    existing = db.scalar(
        select(Server.id).where(
            Server.user_id == user_id,
            Server.host == payload.host,
            Server.port == payload.port,
            Server.catalog_path == payload.catalog_path,
        )
    )

    if existing is not None:
        raise DuplicateServerError(
            "A server with the same target is already registered"
        )

    server = Server(
        user_id=user_id,
        **payload.model_dump(),
    )

    db.add(server)

    try:
        db.commit()

    except IntegrityError as exc:
        db.rollback()
        raise DuplicateServerError(
            "A server with the same target is already registered"
        ) from exc

    except Exception:
        db.rollback()
        raise

    db.refresh(server)

    logger.info("Registered server %s for user %s", server.id, user_id)

    return server


def delete_server(db: Session, user_id: UUID, server_id: UUID) -> None:
    """Delete a server and its dependent media and sessions."""

    server = get_server(db, user_id, server_id)

    db.delete(server)

    try:
        db.commit()

    except Exception:
        db.rollback()
        raise

    logger.info("Deleted server %s for user %s", server_id, user_id)


def check_server_health(
    db: Session,
    user_id: UUID,
    server_id: UUID,
) -> ServerHealthResponse:
    """Run a catalogue health check and persist its result.

    The endpoint always returns a health state, even when the server is
    unreachable, so the mobile client can display it without treating a
    network failure as an API error.
    """

    server = get_server(db, user_id, server_id)
    started_at = perf_counter()

    try:
        catalogue = _fetch_server_catalogue(server)

    except TargetValidationError as exc:
        latency_ms = int((perf_counter() - started_at) * 1000)
        message = str(exc)

        _mark_failure(server, "error", message)
        db.commit()
        db.refresh(server)

        logger.warning(
            "Server %s health check rejected: %s",
            server.id,
            message,
        )

        return ServerHealthResponse(
            id=server.id,
            status="error",
            host=server.host,
            port=server.port,
            checked_at=server.last_checked_at or utc_now_naive(),
            latency_ms=latency_ms,
            error=message,
            protocols=server.protocols,
        )

    except (CatalogueUnavailableError, CatalogueInvalidError) as exc:
        latency_ms = int((perf_counter() - started_at) * 1000)
        message = str(exc)

        _mark_failure(server, "offline", message)
        db.commit()
        db.refresh(server)

        logger.warning(
            "Server %s health check failed: %s",
            server.id,
            message,
        )

        return ServerHealthResponse(
            id=server.id,
            status="offline",
            host=server.host,
            port=server.port,
            checked_at=server.last_checked_at or utc_now_naive(),
            latency_ms=latency_ms,
            error=message,
            protocols=server.protocols,
        )

    latency_ms = int((perf_counter() - started_at) * 1000)

    _apply_catalogue(server, catalogue)
    db.commit()
    db.refresh(server)

    logger.info("Server %s is online", server.id)

    return ServerHealthResponse(
        id=server.id,
        status="online",
        host=server.host,
        port=server.port,
        checked_at=server.last_checked_at or utc_now_naive(),
        latency_ms=latency_ms,
        error=None,
        protocols=server.protocols,
    )


def connect_server(db: Session, user_id: UUID, server_id: UUID) -> Server:
    """Validate a logical connection to a server.

    This is stricter than the health endpoint: an unreachable server raises a
    502 error after its state has been persisted.
    """

    server = get_server(db, user_id, server_id)

    try:
        catalogue = _fetch_server_catalogue(server)

    except TargetValidationError as exc:
        message = str(exc)

        _mark_failure(server, "error", message)
        db.commit()

        raise ServerUnavailableError(message) from exc

    except (CatalogueUnavailableError, CatalogueInvalidError) as exc:
        message = str(exc)

        _mark_failure(server, "offline", message)
        db.commit()

        raise ServerUnavailableError(message) from exc

    _apply_catalogue(server, catalogue)
    db.commit()
    db.refresh(server)

    logger.info("Server %s connected", server.id)

    return server


def sync_server_media(
    db: Session,
    user_id: UUID,
    server_id: UUID,
) -> ServerSyncResponse:
    """Synchronize the media library from the server catalogue."""

    server = get_server(db, user_id, server_id)

    try:
        catalogue = _fetch_server_catalogue(server)

    except TargetValidationError as exc:
        message = str(exc)

        _mark_failure(server, "error", message)
        db.commit()

        raise ServerUnavailableError(message) from exc

    except (CatalogueUnavailableError, CatalogueInvalidError) as exc:
        message = str(exc)

        _mark_failure(server, "offline", message)
        db.commit()

        raise ServerUnavailableError(message) from exc

    existing_media = {
        media.external_id: media
        for media in db.scalars(select(Media).where(Media.server_id == server.id))
    }

    seen_ids: set[str] = set()
    added = 0
    updated = 0
    marked_unavailable = 0

    for item in catalogue.items:
        seen_ids.add(item.id)
        media = existing_media.get(item.id)

        if media is None:
            media = Media(
                server_id=server.id,
                external_id=item.id,
            )
            db.add(media)
            added += 1

        else:
            updated += 1

        _apply_item(media, item)

    for external_id, media in existing_media.items():
        if external_id not in seen_ids and media.is_available:
            media.is_available = False
            marked_unavailable += 1

    _apply_catalogue(server, catalogue)

    try:
        db.commit()

    except Exception:
        db.rollback()
        raise

    logger.info(
        "Synchronized server %s: %s added, %s updated, %s unavailable",
        server.id,
        added,
        updated,
        marked_unavailable,
    )

    return ServerSyncResponse(
        server_id=server.id,
        added=added,
        updated=updated,
        marked_unavailable=marked_unavailable,
        total=len(catalogue.items),
        synced_at=server.last_checked_at or utc_now_naive(),
    )
