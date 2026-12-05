"""Aggregate every SQLAlchemy model for Alembic and the test suite.

Importing this module guarantees that ``Base.metadata`` knows all tables
before ``create_all`` or an Alembic comparison is performed.
"""

from app.modules.auth.models import RefreshSession
from app.modules.media.models import Media
from app.modules.servers.models import Server
from app.modules.streaming.models import StreamSession
from app.modules.users.models import User

__all__ = [
    "Media",
    "RefreshSession",
    "Server",
    "StreamSession",
    "User",
]
