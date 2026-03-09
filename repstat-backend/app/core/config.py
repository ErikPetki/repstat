import secrets

from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "RepStat API"
    DB_URL: str = "sqlite:///./repstat.db"
    AUTH_SECRET_KEY: str = secrets.token_urlsafe(64)
    AUTH_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    AUTH_COOKIE_SECURE: bool = False
    ACCESS_COOKIE_NAME: str = "repstat_access_token"
    REFRESH_COOKIE_NAME: str = "repstat_refresh_token"
    AUTH_RATE_LIMIT_WINDOW_SECONDS: int = 60
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: int = 5
    REQUIRE_EMAIL_VERIFICATION: bool = False
    APP_BASE_URL: str = "http://localhost:3000"
    SEED_DEMO_HISTORY: bool = False
    DEMO_HISTORY_WORKOUT_COUNT: int = 9
    ENABLE_DEV_AUTH_BYPASS: bool = False
    DEV_AUTH_BYPASS_USER_ID: int = 1

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
