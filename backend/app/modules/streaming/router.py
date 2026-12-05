"""HTTP endpoints for playback sessions."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.auth.dependencies import get_current_user
from app.modules.streaming.schemas import (
    StreamCreateRequest,
    StreamSessionResponse,
    StreamStatusResponse,
)
from app.modules.streaming.services import (
    create_stream_session,
    get_stream_session,
    get_stream_status,
    refresh_stream_session,
    stop_stream_session,
)
from app.modules.users.models import User

router = APIRouter(
    prefix="/streams",
    tags=["Streams"],
)


@router.post(
    "",
    response_model=StreamSessionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a playback session",
)
def create_user_stream(
    payload: StreamCreateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> StreamSessionResponse:
    """Create a logical session and compute its playback URL."""

    session = create_stream_session(db, current_user.id, payload)

    return StreamSessionResponse.model_validate(session)


@router.get(
    "/{stream_id}",
    response_model=StreamSessionResponse,
    summary="Get a playback session",
)
def get_user_stream(
    stream_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> StreamSessionResponse:
    """Return one session owned by the authenticated user."""

    session = get_stream_session(db, current_user.id, stream_id)
    session = refresh_stream_session(db, session)

    return StreamSessionResponse.model_validate(session)


@router.get(
    "/{stream_id}/status",
    response_model=StreamStatusResponse,
    summary="Get the status of a playback session",
)
def get_user_stream_status(
    stream_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> StreamStatusResponse:
    """Return the compact status of an owned session."""

    return get_stream_status(db, current_user.id, stream_id)


@router.delete(
    "/{stream_id}",
    response_model=StreamSessionResponse,
    summary="Stop a playback session",
)
def stop_user_stream(
    stream_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> StreamSessionResponse:
    """Stop an owned session. Repeating the call is safe."""

    session = stop_stream_session(db, current_user.id, stream_id)

    return StreamSessionResponse.model_validate(session)
