from datetime import datetime

from app.models.workout import WorkoutSet, WorkoutSession
from app.services.analytics.one_rm import build_1rm_series_by_exercise


def build_trend_series_by_exercise(
    rows: list[tuple[WorkoutSet, WorkoutSession]],
    *,
    days: int | None = None,
    from_at: datetime | None = None,
    to_at: datetime | None = None,
    offset: int = 0,
    limit: int | None = None,
    cursor: int | None = None,
    points_limit: int | None = None,
    downsample: str | None = None,
) -> tuple[list[dict], int | None]:
    return build_1rm_series_by_exercise(
        rows,
        days=days,
        from_at=from_at,
        to_at=to_at,
        offset=offset,
        limit=limit,
        cursor=cursor,
        points_limit=points_limit,
        downsample=downsample,
    )
