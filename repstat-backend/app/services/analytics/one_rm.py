from datetime import datetime
from typing import Optional

from app.models.workout import WorkoutSet, WorkoutSession
from app.services.analytics.common import resolve_set_timestamp, resolve_time_window


def estimate_1rm(weight: Optional[float], reps: Optional[int]) -> Optional[float]:
    if weight is None or reps is None or reps <= 0:
        return None
    return weight * (1 + reps / 30.0)


def _bucket_key(ts: datetime, downsample: str) -> tuple[int, ...]:
    if downsample == "day":
        return (ts.year, ts.month, ts.day)
    week_start = ts.date().toordinal() - ts.weekday()
    return (week_start,)


def _downsample_points(points: list[dict], downsample: str | None) -> list[dict]:
    if downsample not in {"day", "week"}:
        return points

    by_bucket: dict[tuple[int, ...], dict] = {}
    for point in points:
        key = _bucket_key(point["timestamp"], downsample)
        current = by_bucket.get(key)
        if current is None:
            by_bucket[key] = point
            continue
        if point["estimated_1rm"] > current["estimated_1rm"] or (
            point["estimated_1rm"] == current["estimated_1rm"] and point["timestamp"] > current["timestamp"]
        ):
            by_bucket[key] = point

    sampled = list(by_bucket.values())
    sampled.sort(key=lambda p: p["timestamp"])
    return sampled


def build_1rm_series_by_exercise(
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
    from_cutoff, to_cutoff = resolve_time_window(days=days, from_at=from_at, to_at=to_at)
    by_exercise: dict[int, dict] = {}

    for db_set, db_session in rows:
        ts, source = resolve_set_timestamp(db_set, db_session)
        if from_cutoff is not None and ts < from_cutoff:
            continue
        if to_cutoff is not None and ts > to_cutoff:
            continue

        est_1rm = estimate_1rm(db_set.weight, db_set.reps)
        if est_1rm is None:
            continue

        exercise = db_set.exercise
        bucket = by_exercise.setdefault(
            db_set.exercise_id,
            {
                "exercise_id": db_set.exercise_id,
                "exercise_name": exercise.name if exercise else None,
                "is_strength_exercise": bool(getattr(exercise, "is_strength_exercise", False)),
                "points": [],
            },
        )
        bucket["points"].append(
            {
                "set_id": db_set.id,
                "timestamp": ts,
                "timestamp_source": source,
                "weight": float(db_set.weight),
                "reps": int(db_set.reps),
                "estimated_1rm": round(float(est_1rm), 2),
            }
        )

    items = []
    for item in by_exercise.values():
        item["points"].sort(key=lambda p: p["timestamp"])
        item["points"] = _downsample_points(item["points"], downsample)
        if points_limit is not None and points_limit > 0:
            item["points"] = item["points"][-points_limit:]
        if item["points"]:
            items.append(item)
    items.sort(key=lambda item: (item["exercise_name"] or "", item["exercise_id"]))

    start = cursor if cursor is not None else offset
    start = max(start, 0)
    if limit is None:
        return items[start:], None

    stop = start + max(limit, 0)
    paged = items[start:stop]
    next_cursor = stop if stop < len(items) else None
    return paged, next_cursor
