from datetime import date, datetime, timedelta

from app.models.workout import WorkoutSet, WorkoutSession
from app.services.analytics.common import resolve_set_timestamp, resolve_time_window, to_utc


def _week_bounds(ts: datetime) -> tuple[date, date]:
    week_start = (ts - timedelta(days=ts.weekday())).date()
    return week_start, week_start + timedelta(days=6)


def build_weekly_volume(
    rows: list[tuple[WorkoutSet, WorkoutSession]],
    *,
    days: int | None = None,
    from_at: datetime | None = None,
    to_at: datetime | None = None,
    exercise_offset: int = 0,
    exercise_limit: int | None = None,
    muscle_offset: int = 0,
    muscle_limit: int | None = None,
) -> dict:
    from_cutoff, to_cutoff = resolve_time_window(days=days, from_at=from_at, to_at=to_at)
    weekly_by_exercise: dict[tuple[int, date], dict] = {}
    weekly_by_muscle: dict[tuple[int, date], dict] = {}

    for db_set, db_session in rows:
        # Volume trendhez a session dátuma a stabil forrás.
        # A set szintű logged_at/created_at értékek utólagos módosításkor torzíthatnak.
        if db_session.session_date is not None:
            ts = to_utc(db_session.session_date)
        else:
            ts, _ = resolve_set_timestamp(db_set, db_session)
        if from_cutoff is not None and ts < from_cutoff:
            continue
        if to_cutoff is not None and ts > to_cutoff:
            continue
        week_start, week_end = _week_bounds(ts)

        exercise = db_set.exercise
        if not exercise:
            continue

        set_volume = float((db_set.weight or 0.0) * (db_set.reps or 0))

        ex_key = (exercise.id, week_start)
        ex_bucket = weekly_by_exercise.setdefault(
            ex_key,
            {
                "exercise_id": exercise.id,
                "exercise_name": exercise.name,
                "week_start": week_start,
                "week_end": week_end,
                "volume": 0.0,
            },
        )
        ex_bucket["volume"] += set_volume

        muscle_group = exercise.muscle_group
        if not muscle_group:
            continue

        mg_key = (muscle_group.id, week_start)
        mg_bucket = weekly_by_muscle.setdefault(
            mg_key,
            {
                "muscle_group_id": muscle_group.id,
                "muscle_group_name": muscle_group.name,
                "week_start": week_start,
                "week_end": week_end,
                "volume": 0.0,
            },
        )
        mg_bucket["volume"] += set_volume

    weekly_volume_per_exercise = sorted(
        (
            {
                **item,
                "volume": round(float(item["volume"]), 2),
            }
            for item in weekly_by_exercise.values()
        ),
        key=lambda item: (item["week_start"], item["exercise_name"], item["exercise_id"]),
    )
    weekly_volume_per_muscle_group = sorted(
        (
            {
                **item,
                "volume": round(float(item["volume"]), 2),
            }
            for item in weekly_by_muscle.values()
        ),
        key=lambda item: (
            item["week_start"],
            item["muscle_group_name"],
            item["muscle_group_id"],
        ),
    )
    if exercise_offset > 0:
        weekly_volume_per_exercise = weekly_volume_per_exercise[exercise_offset:]
    if exercise_limit is not None and exercise_limit >= 0:
        weekly_volume_per_exercise = weekly_volume_per_exercise[:exercise_limit]
    if muscle_offset > 0:
        weekly_volume_per_muscle_group = weekly_volume_per_muscle_group[muscle_offset:]
    if muscle_limit is not None and muscle_limit >= 0:
        weekly_volume_per_muscle_group = weekly_volume_per_muscle_group[:muscle_limit]

    return {
        "weekly_volume_per_exercise": weekly_volume_per_exercise,
        "weekly_volume_per_muscle_group": weekly_volume_per_muscle_group,
    }
