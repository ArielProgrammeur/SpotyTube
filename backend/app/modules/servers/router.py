"""HTTP endpoints for LAN media servers."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.auth.dependencies import get_current_user
from app.modules.servers.schemas import (
    ServerCreate,
    ServerHealthResponse,
    ServerResponse,
    ServerSyncResponse,
)
from app.modules.servers.services import (
    check_server_health,
    connect_server,
    create_server,
    delete_server,
    get_server,
    list_servers,
    sync_server_media,
)
from app.modules.users.models import User

router = APIRouter(
    prefix="/servers",
    tags=["Servers"],
)


@router.get(
    "",
    response_model=list[ServerResponse],
    summary="List the current user's media servers",
)
def list_user_servers(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[ServerResponse]:
    """Return every server owned by the authenticated user."""

    return [
        ServerResponse.model_validate(server)
        for server in list_servers(db, current_user.id)
    ]


@router.post(
    "",
    response_model=ServerResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a media server",
)
def register_server(
    payload: ServerCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> ServerResponse:
    """Register a server after syntactic validation."""

    server = create_server(db, current_user.id, payload)

    return ServerResponse.model_validate(server)


@router.get(
    "/{server_id}",
    response_model=ServerResponse,
    summary="Get a media server",
)
def get_user_server(
    server_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> ServerResponse:
    """Return one server owned by the authenticated user."""

    server = get_server(db, current_user.id, server_id)

    return ServerResponse.model_validate(server)


@router.delete(
    "/{server_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a media server",
)
def remove_server(
    server_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    """Delete a server and its dependent media and sessions."""

    delete_server(db, current_user.id, server_id)

    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/{server_id}/health",
    response_model=ServerHealthResponse,
    summary="Test a media server",
)
def check_user_server_health(
    server_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> ServerHealthResponse:
    """Check the catalogue endpoint and persist the resulting state."""

    return check_server_health(db, current_user.id, server_id)


@router.post(
    "/{server_id}/connect",
    response_model=ServerResponse,
    summary="Establish a logical connection",
)
def connect_user_server(
    server_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> ServerResponse:
    """Validate that the server answers with a valid catalogue."""

    server = connect_server(db, current_user.id, server_id)

    return ServerResponse.model_validate(server)


@router.post(
    "/{server_id}/sync",
    response_model=ServerSyncResponse,
    summary="Synchronize the media library",
)
def sync_user_server(
    server_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> ServerSyncResponse:
    """Import or refresh media metadata from the server catalogue."""

    return sync_server_media(db, current_user.id, server_id)
