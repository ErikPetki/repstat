from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.db.bootstrap import bootstrap_database
from app.routers import auth, users, exercises, planner, workouts, analytics

app = FastAPI(
    title="RepStat API",
    version="0.1.0",
    description="Backend API for the RepStat workout tracker."
)

# Ensures tables are available even on a brand new local database file.
bootstrap_database()

origins = [
    "https://repstat.fit",
    "https://www.repstat.fit",
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
]
if settings.APP_BASE_URL and settings.APP_BASE_URL not in origins:
    origins.append(settings.APP_BASE_URL)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {"status": "ok"}


# --- Routerek bekötése ---
app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(users.router, prefix="/users", tags=["users"])
app.include_router(exercises.router, tags=["exercises"])
app.include_router(planner.router)
app.include_router(workouts.router)
app.include_router(analytics.router)
