from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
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

# Ensures tables are available even on a brand new local database file.
bootstrap_database()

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

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"http://192\.168\.\d+\.\d+:3000",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {"status": "ok"}


# --- DEV BYPASS: Fejlesztéshez kikapcsoljuk a hitelesítést ---
# Ez a kód felülírja a get_current_user függőséget, így minden védett végpont
# azt hiszi, hogy az 1-es ID-jú felhasználó (admin) van bejelentkezve.
def get_current_user_override(db: Session = Depends(get_db)):
    # Megpróbáljuk lekérni a valódi usert az adatbázisból
    user = db.query(User).filter(User.id == 1).first()
    if user:
        return user
    
    # Ha valamiért nincs (pl. bootstrap hiba), visszaadunk egy mock objektumot
    class MockUser:
        id = 1
        email = "petkierik@gmail.com"
    return MockUser()

app.dependency_overrides[get_current_user] = get_current_user_override

# --- Routerek bekötése ---
app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(users.router, prefix="/users", tags=["users"])
app.include_router(exercises.router, tags=["exercises"])
app.include_router(planner.router)
app.include_router(workouts.router)
app.include_router(analytics.router)
