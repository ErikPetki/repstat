from sqlalchemy import inspect, text

from app.db.base import Base  # noqa: F401 - ensures model metadata is fully loaded
from app.db.session import engine


def _sqlite_add_column_if_missing(table_name: str, column_sql: str, column_name: str) -> None:
    inspector = inspect(engine)
    columns = {col["name"] for col in inspector.get_columns(table_name)}
    if column_name in columns:
        return

    with engine.begin() as conn:
        conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {column_sql}"))


def bootstrap_database() -> None:
    """
    Ensures all tables exist and applies lightweight additive migrations for sqlite.
    This keeps local/dev startup resilient on a fresh or partially older database.
    """
    Base.metadata.create_all(bind=engine)

    if not engine.url.drivername.startswith("sqlite"):
        return

    _sqlite_add_column_if_missing("users", "is_email_verified BOOLEAN DEFAULT 1", "is_email_verified")
    _sqlite_add_column_if_missing("users", "email_verification_token VARCHAR", "email_verification_token")
    _sqlite_add_column_if_missing("users", "email_verification_sent_at DATETIME", "email_verification_sent_at")

    _sqlite_add_column_if_missing("muscle_groups", "user_id INTEGER", "user_id")
    _sqlite_add_column_if_missing("exercises", "user_id INTEGER", "user_id")
    _sqlite_add_column_if_missing("workout_blocks", "user_id INTEGER", "user_id")
