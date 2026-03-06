from datetime import datetime

from app.models.workout import WorkoutSet, WorkoutSession
from app.services.analytics.common import resolve_set_timestamp, resolve_time_window
from app.services.analytics.one_rm import estimate_1rm


def build_pr_summary_by_exercise(
    rows: list[tuple[WorkoutSet, WorkoutSession]],
    *,
    days: int | None = None,
    from_at: datetime | None = None,
    to_at: datetime | None = None,
    exercise_offset: int = 0,
    exercise_limit: int | None = None,
) -> list[dict]:
    from_cutoff, to_cutoff = resolve_time_window(days=days, from_at=from_at, to_at=to_at)
    by_exercise: dict[int, dict] = {}

    for db_set, db_session in rows:
        exercise = db_set.exercise
        if not exercise:
            continue

        ts, _ = resolve_set_timestamp(db_set, db_session)
        if from_cutoff is not None and ts < from_cutoff:
            continue
        if to_cutoff is not None and ts > to_cutoff:
            continue

        reps = int(db_set.reps or 0)
        weight = float(db_set.weight or 0.0)
        volume = float(weight * reps)
        est_1rm = estimate_1rm(db_set.weight, db_set.reps)

        current = by_exercise.get(exercise.id)
        if current is None:
            by_exercise[exercise.id] = {
                "exercise_id": exercise.id,
                "exercise_name": exercise.name,
                "is_strength_exercise": bool(getattr(exercise, "is_strength_exercise", False)),
                "heaviest_weight": weight,
                "heaviest_reps": reps,
                "heaviest_at": ts,
                "max_reps": reps,
                "max_reps_weight": weight,
                "max_reps_at": ts,
                "best_volume": volume,
                "best_volume_weight": weight,
                "best_volume_reps": reps,
                "best_volume_at": ts,
                "best_estimated_1rm": float(est_1rm) if est_1rm is not None else None,
                "best_1rm_at": ts if est_1rm is not None else None,
            }
            continue

        if weight > current["heaviest_weight"]:
            current["heaviest_weight"] = weight
            current["heaviest_reps"] = reps
            current["heaviest_at"] = ts

        if reps > current["max_reps"]:
            current["max_reps"] = reps
            current["max_reps_weight"] = weight
            current["max_reps_at"] = ts

        if volume > current["best_volume"]:
            current["best_volume"] = volume
            current["best_volume_weight"] = weight
            current["best_volume_reps"] = reps
            current["best_volume_at"] = ts

        if est_1rm is not None and (
            current["best_estimated_1rm"] is None or est_1rm > current["best_estimated_1rm"]
        ):
            current["best_estimated_1rm"] = float(est_1rm)
            current["best_1rm_at"] = ts

    items = list(by_exercise.values())
    for item in items:
        item["best_volume"] = round(float(item["best_volume"]), 2)
        if item["best_estimated_1rm"] is not None:
            item["best_estimated_1rm"] = round(float(item["best_estimated_1rm"]), 2)
    items.sort(
        key=lambda item: (
            -float(item["heaviest_weight"]),
            item["exercise_name"] or "",
            item["exercise_id"],
        )
    )
    if exercise_offset > 0:
        items = items[exercise_offset:]
    if exercise_limit is not None and exercise_limit >= 0:
        items = items[:exercise_limit]
    return items
