from collections.abc import Generator

import pytest
from fastapi import Depends, FastAPI
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.auth import get_current_user
from app.core.dependencies import get_db
from app.db import base as _model_registry  # noqa: F401 - ensure model registration
from app.db.session import Base
from app.models.user import User
from app.routers.analytics import router as analytics_router


@pytest.fixture()
def engine():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    try:
        yield engine
    finally:
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def db_session(engine) -> Generator[Session, None, None]:
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def test_user(db_session: Session) -> User:
    user = User(email="analytics-test@example.com", hashed_password="x")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture()
def app(db_session: Session, test_user: User) -> FastAPI:
    app = FastAPI()
    app.include_router(analytics_router)

    def override_get_db() -> Generator[Session, None, None]:
        # Use the same test session for the whole test to keep objects bound.
        yield db_session

    def override_get_current_user(db: Session = Depends(override_get_db)) -> User:
        # Always return a session-bound instance from this request-scoped DB session.
        user = db.get(User, test_user.id)
        assert user is not None
        return user

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_get_current_user
    return app


@pytest.fixture()
def client(app: FastAPI):
    pytest.importorskip("httpx")
    from fastapi.testclient import TestClient

    with TestClient(app) as test_client:
        yield test_client
