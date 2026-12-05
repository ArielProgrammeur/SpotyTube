"""Shared time helpers.

The project stores timestamps as naive UTC values so that SQLite and the
existing authentication sessions behave consistently.
"""

from datetime import UTC, datetime


def utc_now_naive() -> datetime:
    """Return the current UTC time without timezone information."""

    return datetime.now(UTC).replace(tzinfo=None)
