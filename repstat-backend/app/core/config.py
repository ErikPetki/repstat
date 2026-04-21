from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    APP_ENV: str = "development"
    PROJECT_NAME: str = "RepStat API"
    DB_URL: str = Field(
        default="sqlite:///./repstat.db",
        validation_alias=AliasChoices("DB_URL", "DATABASE_URL"),
    )
    AUTH_SECRET_KEY: str | None = None
    AUTH_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    AUTH_COOKIE_SECURE: bool = False
    ENFORCE_HTTPS_AUTH: bool = False
    ACCESS_COOKIE_NAME: str = "repstat_access_token"
    REFRESH_COOKIE_NAME: str = "repstat_refresh_token"
    ALLOW_PUBLIC_REGISTRATION: bool = True
    AUTH_ALLOWED_EMAILS: str | None = None
    CORS_ALLOWED_ORIGINS: str | None = None
    AUTH_RATE_LIMIT_WINDOW_SECONDS: int = 60
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: int = 5
    AUTH_RATE_LIMIT_BACKEND: str = "memory"
    AUTH_RATE_LIMIT_REDIS_URL: str | None = None
    API_SLOW_REQUEST_WARN_MS: int = 600
    REQUIRE_EMAIL_VERIFICATION: bool = False
    APP_BASE_URL: str = "http://localhost:3000"
    SEED_DEMO_HISTORY: bool = False
    DEMO_HISTORY_WORKOUT_COUNT: int = 9
    ENABLE_DEV_AUTH_BYPASS: bool = False
    DEV_AUTH_BYPASS_USER_ID: int = 1
    STARTUP_DB_SYNC: bool = False
    RUN_DB_SEED_ON_BOOTSTRAP: bool = False
    DEV_SEED_ADMIN_USER: bool = False
    DEV_ADMIN_EMAIL: str = "repstat-dev@example.com"
    DEV_ADMIN_PASSWORD: str = "dev-only-change-me"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @model_validator(mode="after")
    def apply_environment_defaults(self):
        env = (self.APP_ENV or "development").strip().lower()
        is_dev_like = env in {"development", "dev", "local", "test"}

        # Stable dev default for local runs, strict requirement outside dev/test.
        if not self.AUTH_SECRET_KEY:
            if is_dev_like:
                self.AUTH_SECRET_KEY = "repstat-dev-auth-secret-change-me"
            else:
                raise ValueError("AUTH_SECRET_KEY must be set when APP_ENV is not development/test.")

        if not is_dev_like and self.ENABLE_DEV_AUTH_BYPASS:
            raise ValueError("ENABLE_DEV_AUTH_BYPASS cannot be enabled outside development/test.")
        if not is_dev_like and self.DEV_SEED_ADMIN_USER:
            raise ValueError("DEV_SEED_ADMIN_USER cannot be enabled outside development/test.")
        if not is_dev_like and not self.AUTH_COOKIE_SECURE:
            raise ValueError("AUTH_COOKIE_SECURE must be true outside development/test.")
        if not is_dev_like and not self.ENFORCE_HTTPS_AUTH:
            raise ValueError("ENFORCE_HTTPS_AUTH must be true outside development/test.")

        return self

    @property
    def auth_allowed_emails(self) -> set[str]:
        if not self.AUTH_ALLOWED_EMAILS:
            return set()
        return {
            item.strip().lower()
            for item in self.AUTH_ALLOWED_EMAILS.split(",")
            if item.strip()
        }

    @property
    def cors_allowed_origins(self) -> list[str]:
        if not self.CORS_ALLOWED_ORIGINS:
            return []
        return [
            item.strip()
            for item in self.CORS_ALLOWED_ORIGINS.split(",")
            if item.strip()
        ]


settings = Settings()
