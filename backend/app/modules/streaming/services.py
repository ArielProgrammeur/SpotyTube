"""Business logic for logical playback sessions."""

import logging
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.exceptions import ConflictError, NotFoundError
from app.core.time import utc_now_naive
from app.integrations.mediamtx import (
    MediaMTXClient,
    MediaMTXPath,
    MediaMTXUnavailableError,
)
from app.integrations.protocols.modes import (
    AUTO_MODE_PRIORITY,
    MEDIAMTX_READER_TYPES,
    build_stream_url,
    mediamtx_path_for_mode,
)
from app.modules.media.models import Media
from app.modules.media.services import get_media
from app.modules.streaming.models import StreamSession
from app.modules.streaming.schemas import (
    StreamCreateRequest,
    StreamStatusResponse,
)

logger = logging.getLogger(__name__)

_TERMINAL_STATUSES = frozenset({"failed", "stopped"})


class StreamNotFoundError(NotFoundError):
    """The playback session does not exist or belongs to another user."""


class MediaUnavailableError(ConflictError):
    """The media source is currently unavailable."""


class StreamModeUnavailableError(ConflictError):
    """The requested playback mode is not available for this media."""


def _choose_mode(media: Media, preferred_mode: str) -> str:
    """Select the playback mode for a media entry."""

    if preferred_mode != "auto":
        if preferred_mode not in media.paths:
            raise StreamModeUnavailableError(
                f"The '{preferred_mode}' mode is not available for this media"
            )

        return preferred_mode

    for mode in AUTO_MODE_PRIORITY:
        if media.paths.get(mode):
            return mode

    raise StreamModeUnavailableError("No playable mode is available for this media")


def _commit(db: Session, session: StreamSession) -> None:
    """Commit and refresh one session, rolling back on failure."""

    try:
        db.commit()

    except Exception:
        db.rollback()
        raise

    db.refresh(session)


def _has_reader(path: MediaMTXPath | None, reader_type: str | None) -> bool:
    """Return whether the path currently has a reader of the expected type."""

    if path is None or reader_type is None:
        return False

    return any(reader.type == reader_type for reader in path.readers)


def _session_age_seconds(session: StreamSession) -> float:
    """Return the age of a session in seconds."""

    return (utc_now_naive() - session.created_at).total_seconds()


def create_stream_session(
    db: Session,
    user_id: UUID,
    payload: StreamCreateRequest,
) -> StreamSession:
    """Create a playback session and compute its playback URL.

    MediaMTX-backed modes start as ``starting``: the first reader (the mobile
    player) triggers ``runOnDemand``. The status endpoint then observes the
    MediaMTX path and promotes the session to ``active`` once the expected
    reader exists. HTTP and HLS VOD are served by Nginx and are active
    immediately.
    """

    media = get_media(db, user_id, payload.media_id)

    if not media.is_available:
        raise MediaUnavailableError("The media source is currently unavailable")

    mode = _choose_mode(media, payload.preferred_mode)

    try:
        stream_url = build_stream_url(
            host=media.server.host,
            protocol=mode,
            path=media.paths[mode],
            protocols=media.server.protocols,
        )

    except ValueError as exc:
        raise StreamModeUnavailableError(str(exc)) from exc

    mediamtx_path = mediamtx_path_for_mode(mode, media.paths[mode])
    now = utc_now_naive()

    session = StreamSession(
        user_id=user_id,
        media_id=media.id,
        status="starting" if mediamtx_path else "active",
        mode=mode,
        preferred_mode=payload.preferred_mode,
        stream_url=stream_url,
        mediamtx_path=mediamtx_path,
        started_at=None if mediamtx_path else now,
    )

    db.add(session)
    _commit(db, session)

    return session


def get_stream_session(
    db: Session,
    user_id: UUID,
    stream_id: UUID,
) -> StreamSession:
    """Return one owned session or raise a not-found error."""

    session = db.scalar(
        select(StreamSession)
        .options(joinedload(StreamSession.media))
        .where(
            StreamSession.id == stream_id,
            StreamSession.user_id == user_id,
        )
    )

    if session is None:
        raise StreamNotFoundError("Stream session not found")

    return session


def refresh_stream_session(
    db: Session,
    session: StreamSession,
) -> StreamSession:
    """Synchronize one MediaMTX-backed session with the control API.

    The operation is best-effort: an unreachable MediaMTX API never turns a
    successful playback into an API error. It only leaves the stored state
    unchanged until the next successful refresh.
    """

    if (
        not settings.mediamtx_api_enabled
        or session.mediamtx_path is None
        or session.status in _TERMINAL_STATUSES
    ):
        return session

    reader_type = MEDIAMTX_READER_TYPES.get(session.mode or "")

    if reader_type is None:
        return session

    try:
        path = MediaMTXClient().get_path(session.mediamtx_path)

    except MediaMTXUnavailableError as exc:
        logger.warning(
            "Could not refresh MediaMTX session %s: %s",
            session.id,
            exc,
        )
        return session

    now = utc_now_naive()
    has_reader = _has_reader(path, reader_type)

    if has_reader:
        if session.status != "active" or session.started_at is None:
            session.status = "active"
            session.started_at = session.started_at or now
            session.error_message = None
            _commit(db, session)

        return session

    if session.status == "starting":
        if _session_age_seconds(session) >= settings.mediamtx_start_timeout_seconds:
            session.status = "failed"
            session.error_message = (
                "MediaMTX did not expose a "
                f"{reader_type} reader on path '{session.mediamtx_path}' in time"
            )
            session.ended_at = now
            _commit(db, session)

        return session

    if session.status == "active":
        session.status = "stopped"
        session.ended_at = now
        _commit(db, session)

    return session


def get_stream_status(
    db: Session,
    user_id: UUID,
    stream_id: UUID,
) -> StreamStatusResponse:
    """Return the current state of an owned session."""

    session = get_stream_session(db, user_id, stream_id)
    session = refresh_stream_session(db, session)

    return StreamStatusResponse(
        id=session.id,
        status=session.status,
        mode=session.mode,
        stream_url=session.stream_url,
        error_message=session.error_message,
        started_at=session.started_at,
        ended_at=session.ended_at,
    )


def _kick_mediamtx_readers(session: StreamSession) -> None:
    """Kick the readers of a session, logging but not failing on API errors."""

    if not settings.mediamtx_api_enabled or session.mediamtx_path is None:
        return

    try:
        kicked = MediaMTXClient().kick_readers(session.mediamtx_path)
        logger.info(
            "Kicked %s MediaMTX reader(s) from path %s for session %s",
            kicked,
            session.mediamtx_path,
            session.id,
        )

    except MediaMTXUnavailableError as exc:
        # The mobile player closing its own connection is enough to let
        # runOnDemand stop ffmpeg after its configured delay.
        logger.warning(
            "Could not kick MediaMTX readers for session %s: %s",
            session.id,
            exc,
        )


def stop_stream_session(
    db: Session,
    user_id: UUID,
    stream_id: UUID,
) -> StreamSession:
    """Stop a session. The operation is idempotent."""

    session = get_stream_session(db, user_id, stream_id)

    if session.status != "stopped":
        _kick_mediamtx_readers(session)

        session.status = "stopped"
        session.ended_at = utc_now_naive()
        _commit(db, session)

    return session


def reconcile_stream_sessions(db: Session) -> None:
    """Close sessions that survived a backend restart without a reader.

    Called once at application startup. Sessions without a MediaMTX path are
    left untouched: they are direct Nginx streams and have no external state
    to reconcile.
    """

    if not settings.mediamtx_api_enabled:
        return

    sessions = list(
        db.scalars(
            select(StreamSession).where(
                StreamSession.mediamtx_path.is_not(None),
                StreamSession.status.in_(("starting", "active")),
            )
        )
    )

    if not sessions:
        return

    client = MediaMTXClient()
    paths: dict[str, MediaMTXPath | None] = {}
    now = utc_now_naive()
    changed = False

    try:
        for session in sessions:
            path_name = session.mediamtx_path

            if path_name is None:
                continue

            if path_name not in paths:
                paths[path_name] = client.get_path(path_name)

            path = paths[path_name]
            reader_type = MEDIAMTX_READER_TYPES.get(session.mode or "")

            if _has_reader(path, reader_type):
                if session.status != "active" or session.started_at is None:
                    session.status = "active"
                    session.started_at = session.started_at or now
                    session.error_message = None
                    changed = True

                continue

            if (
                session.status == "starting"
                and _session_age_seconds(session)
                < settings.mediamtx_start_timeout_seconds
            ):
                continue

            session.status = "stopped"
            session.ended_at = now
            changed = True

        if changed:
            db.commit()

    except MediaMTXUnavailableError as exc:
        db.rollback()
        logger.warning(
            "MediaMTX reconciliation skipped: %s",
            exc,
        )
