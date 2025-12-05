from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "RepStat API"
    DB_URL: str = "sqlite:///./repstat.db"

    class Config:
        env_file = ".env"


settings = Settings()

