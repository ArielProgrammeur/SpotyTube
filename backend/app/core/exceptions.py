"""Domain exceptions and their HTTP translation.

The API keeps the ``{"detail": "..."}`` error shape already used by the
authentication module and the mobile client. These handlers only translate
the new business exceptions; they do not change the existing routes.
"""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class DomainError(Exception):
    """Base class for business errors raised by the service layer."""


class NotFoundError(DomainError):
    """The requested resource does not exist or is not owned by the user."""


class ConflictError(DomainError):
    """The request conflicts with the current state of the resource."""


class ExternalServiceError(DomainError):
    """A dependency could not fulfil the request."""


def install_exception_handlers(app: FastAPI) -> None:
    """Register the HTTP translation for domain errors."""

    @app.exception_handler(NotFoundError)
    async def _handle_not_found(
        request: Request,
        exc: NotFoundError,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=404,
            content={"detail": str(exc)},
        )

    @app.exception_handler(ConflictError)
    async def _handle_conflict(
        request: Request,
        exc: ConflictError,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=409,
            content={"detail": str(exc)},
        )

    @app.exception_handler(ExternalServiceError)
    async def _handle_external_service(
        request: Request,
        exc: ExternalServiceError,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=502,
            content={"detail": str(exc)},
        )
