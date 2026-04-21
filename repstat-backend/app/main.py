import logging
import time

from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.db.bootstrap import bootstrap_database
from app.routers import auth, users, exercises, planner, workouts, analytics
from app.core.auth import get_current_user
from app.core.dependencies import get_db
from app.models.user import User

app = FastAPI(
    title="RepStat API",
    version="0.1.0",
    description="Backend API for the RepStat workout tracker."
)
logger = logging.getLogger("repstat.api")

@app.on_event("startup")
def startup_tasks() -> None:
    # Production-safe default: startup DB mutation is disabled unless explicitly enabled.
    if settings.STARTUP_DB_SYNC:
        bootstrap_database(run_seed=bool(settings.RUN_DB_SEED_ON_BOOTSTRAP))

origins = settings.cors_allowed_origins
allow_origin_regex = None
if not origins:
    origins = [
        "https://repstat.fit",
        "https://www.repstat.fit",
        "http://localhost:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "http://192.168.1.100:3000",
    ]
    if settings.APP_BASE_URL and settings.APP_BASE_URL not in origins:
        origins.append(settings.APP_BASE_URL)
    allow_origin_regex = r"http://192\.168\.\d+\.\d+:3000"

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=allow_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/health/live")
def health_live():
    return {"status": "ok"}


@app.get("/health/ready")
def health_ready(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError as db_error:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {db_error}")

    migration_revision = None
    try:
        row = db.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).fetchone()
        migration_revision = row[0] if row else None
    except SQLAlchemyError:
        # Legacy databases may not have alembic_version yet.
        migration_revision = None

    return {
        "status": "ready",
        "db": "ok",
        "migration_revision": migration_revision,
    }


@app.middleware("http")
async def slow_request_logger(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - start) * 1000

    if elapsed_ms >= settings.API_SLOW_REQUEST_WARN_MS:
        logger.warning(
            "Slow request method=%s path=%s status=%s duration_ms=%.1f",
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
        )

    response.headers["X-Response-Time-Ms"] = f"{elapsed_ms:.1f}"
    return response


# --- Opcionális DEV BYPASS ---
if settings.ENABLE_DEV_AUTH_BYPASS:
    def get_current_user_override(db: Session = Depends(get_db)):
        user = db.query(User).filter(User.id == settings.DEV_AUTH_BYPASS_USER_ID).first()
        if user:
            return user

        class MockUser:
            id = settings.DEV_AUTH_BYPASS_USER_ID
            email = "dev-bypass@repstat.local"
        return MockUser()

    app.dependency_overrides[get_current_user] = get_current_user_override

# --- Routerek bekötése ---
app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(users.router, prefix="/users", tags=["users"])
app.include_router(exercises.router, tags=["exercises"])
app.include_router(planner.router)
app.include_router(workouts.router)
app.include_router(analytics.router)
