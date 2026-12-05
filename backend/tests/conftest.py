"""Shared pytest fixtures for backend tests."""

import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

os.environ["MEDIAMTX_API_ENABLED"] = "false"

from app import models as _models  # noqa: F401
from app.core.database import Base, get_db
from app.main import app


@pytest.fixture
def db_session():
    """Create an isolated in-memory SQLite database for each test."""

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    Base.metadata.create_all(bind=engine)

    TestingSessionLocal = sessionmaker(
        bind=engine,
        class_=Session,
        expire_on_commit=False,
    )

    with TestingSessionLocal() as session:
        yield session

    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture
def client(db_session):
    """Provide a FastAPI test client using the isolated test database."""

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)


@pytest.fixture
def auth_headers(client):
    """Register a default user and return its authorization header."""

    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": "fixture_user",
            "email": "fixture@example.com",
            "password": "StrongTestPassword123!",
        },
    )

    assert response.status_code == 201, response.text

    token = response.json()["access_token"]

    return {"Authorization": f"Bearer {token}"}
