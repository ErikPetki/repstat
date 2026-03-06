import base64
from datetime import datetime, timedelta, timezone

from app.models.workout import WorkoutSet, WorkoutSession


def to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def resolve_set_timestamp(db_set: WorkoutSet, db_session: WorkoutSession) -> tuple[datetime, str]:
    if db_set.logged_at is not None:
        return to_utc(db_set.logged_at), "logged_at"
    if db_set.created_at is not None:
        return to_utc(db_set.created_at), "created_at"
    if db_session.session_date is not None:
        return to_utc(db_session.session_date), "session_date"
    return datetime.now(timezone.utc), "generated"


def resolve_time_window(
    *,
    days: int | None,
    from_at: datetime | None,
    to_at: datetime | None,
) -> tuple[datetime | None, datetime | None]:
    now = datetime.now(timezone.utc)
    from_utc = to_utc(from_at) if from_at is not None else None
    to_utc_value = to_utc(to_at) if to_at is not None else None

    # Explicit range has priority over days.
    if from_utc is not None or to_utc_value is not None:
        if to_utc_value is None:
            to_utc_value = now
        if from_utc is None and days is not None:
            from_utc = to_utc_value - timedelta(days=days)
        return from_utc, to_utc_value

    if days is not None:
        return now - timedelta(days=days), now

    return None, None


def encode_cursor_token(cursor: int) -> str:
    raw = f"v1:{cursor}".encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def decode_cursor_token(token: str) -> int:
    padding = "=" * (-len(token) % 4)
    decoded = base64.urlsafe_b64decode(f"{token}{padding}".encode("ascii")).decode("utf-8")
    if not decoded.startswith("v1:"):
        raise ValueError("Unsupported cursor token version.")
    value = int(decoded.split(":", 1)[1])
    if value < 0:
        raise ValueError("Cursor token must be non-negative.")
    return value
