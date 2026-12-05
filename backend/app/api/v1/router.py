from fastapi import APIRouter

from app.api.v1.endpoints import health
from app.modules.auth.router import router as auth_router
from app.modules.media.router import router as media_router
from app.modules.servers.router import router as servers_router
from app.modules.streaming.router import router as streaming_router

api_router = APIRouter()

api_router.include_router(health.router)

# Authentication endpoints
api_router.include_router(auth_router)

# Business modules
api_router.include_router(servers_router)
api_router.include_router(media_router)
api_router.include_router(streaming_router)
