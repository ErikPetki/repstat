from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.crud import workout as workout_crud
from app.core.auth import get_current_user
from app.core.dependencies import get_db
from app.models.exercise import Exercise
from app.models.user import User
from app.models.workout import WorkoutSet, WorkoutSession
from app.schemas.analytics import (
    PRResponse,
    OneRMResponse,
    TrendResponse,
    WeeklyVolumeResponse,
    VolumeResponse,
)
from app.services.analytics.common import (
    decode_cursor_token,
    encode_cursor_token,
    resolve_set_timestamp,
    resolve_time_window,
)
from app.services.analytics.one_rm import build_1rm_series_by_exercise
from app.services.analytics.pr import build_pr_summary_by_exercise
from app.services.analytics.trend import build_trend_series_by_exercise
from app.services.analytics.volume import build_weekly_volume

router = APIRouter(prefix="/analytics", tags=["analytics"])
TIME_FILTER_DESCRIPTION = (
    "Time filtering in UTC. If `from` or `to` is provided, explicit range has priority over `days`. "
    "If only `to` and `days` are provided, `from` is computed as `to - days`."
)
EXERCISE_FILTER_DESCRIPTION = "Optional exercise filter. If omitted, all user exercises are included."
CURSOR_DESCRIPTION = (
    "Index-based cursor pagination start index. For backward compatibility. "
    "If both `cursor_token` and `cursor` are provided, `cursor_token` has priority."
)
CURSOR_TOKEN_DESCRIPTION = "Opaque cursor token. Preferred over raw numeric cursor for frontend integrations."
DOWNSAMPLE_DESCRIPTION = (
    "Optional downsampling for chart rendering (`day` or `week`). "
    "For each bucket the highest estimated_1rm point is retained."
)


def _set_timestamp(db_set: WorkoutSet, db_session: WorkoutSession) -> datetime:
    ts, _ = resolve_set_timestamp(db_set, db_session)
    return ts


@router.get("/pr", response_model=PRResponse)
def get_pr_summary(
    exercise_id: Optional[int] = Query(default=None, description=EXERCISE_FILTER_DESCRIPTION),
    days: Optional[int] = Query(default=None, ge=1, le=3650, description=TIME_FILTER_DESCRIPTION),
    from_at: Optional[datetime] = Query(default=None, alias="from", description=TIME_FILTER_DESCRIPTION),
    to_at: Optional[datetime] = Query(default=None, alias="to", description=TIME_FILTER_DESCRIPTION),
    exercise_offset: int = Query(default=0, ge=0),
    exercise_limit: Optional[int] = Query(default=None, ge=1, le=1000),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = workout_crud.get_user_sets_for_analytics(
        db,
        user_id=current_user.id,
        exercise_id=exercise_id,
    )
    items = build_pr_summary_by_exercise(
        rows,
        days=days,
        from_at=from_at,
        to_at=to_at,
        exercise_offset=exercise_offset,
        exercise_limit=exercise_limit,
    )
    return {"items": items}


@router.get("/1rm", response_model=OneRMResponse)
def get_1rm_series(
    exercise_id: Optional[int] = Query(default=None, description=EXERCISE_FILTER_DESCRIPTION),
    days: int = Query(default=120, ge=1, le=3650, description=TIME_FILTER_DESCRIPTION),
    from_at: Optional[datetime] = Query(default=None, alias="from", description=TIME_FILTER_DESCRIPTION),
    to_at: Optional[datetime] = Query(default=None, alias="to", description=TIME_FILTER_DESCRIPTION),
    offset: int = Query(default=0, ge=0, description="Offset pagination start index."),
    limit: Optional[int] = Query(default=None, ge=1, le=1000, description="Maximum exercise series per page."),
    cursor: Optional[int] = Query(default=None, ge=0, description=CURSOR_DESCRIPTION),
    cursor_token: Optional[str] = Query(default=None, description=CURSOR_TOKEN_DESCRIPTION),
    points_limit: Optional[int] = Query(default=None, ge=1, le=5000),
    downsample: Optional[str] = Query(
        default=None,
        pattern="^(day|week)$",
        description=DOWNSAMPLE_DESCRIPTION,
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = workout_crud.get_user_sets_for_analytics(
        db,
        user_id=current_user.id,
        exercise_id=exercise_id,
    )
    resolved_cursor = cursor
    if cursor_token is not None:
        try:
            resolved_cursor = decode_cursor_token(cursor_token)
        except Exception as exc:
            raise HTTPException(status_code=422, detail="Invalid cursor_token.") from exc

    items, next_cursor = build_1rm_series_by_exercise(
        rows,
        days=days,
        from_at=from_at,
        to_at=to_at,
        offset=offset,
        limit=limit,
        cursor=resolved_cursor,
        points_limit=points_limit,
        downsample=downsample,
    )
    return {
        "days": days,
        "next_cursor": next_cursor,
        "next_cursor_token": encode_cursor_token(next_cursor) if next_cursor is not None else None,
        "items": items,
    }


@router.get("/volume", response_model=VolumeResponse)
def get_volume_summary(
    days: int = Query(default=7, ge=1, le=3650, description=TIME_FILTER_DESCRIPTION),
    exercise_id: Optional[int] = Query(default=None, description=EXERCISE_FILTER_DESCRIPTION),
    from_at: Optional[datetime] = Query(default=None, alias="from", description=TIME_FILTER_DESCRIPTION),
    to_at: Optional[datetime] = Query(default=None, alias="to", description=TIME_FILTER_DESCRIPTION),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from_cutoff, to_cutoff = resolve_time_window(days=days, from_at=from_at, to_at=to_at)
    query = (
        db.query(WorkoutSet, WorkoutSession, Exercise)
        .join(WorkoutSession, WorkoutSet.session_id == WorkoutSession.id)
        .join(Exercise, WorkoutSet.exercise_id == Exercise.id)
        .options(joinedload(Exercise.muscle_group))
        .filter(WorkoutSession.user_id == current_user.id)
    )
    if exercise_id is not None:
        query = query.filter(WorkoutSet.exercise_id == exercise_id)

    rows = query.all()

    by_muscle: dict[str, dict] = {}
    total_sets = 0
    total_volume = 0.0

    for db_set, db_session, exercise in rows:
        ts = _set_timestamp(db_set, db_session)
        if from_cutoff is not None and ts < from_cutoff:
            continue
        if to_cutoff is not None and ts > to_cutoff:
            continue

        reps = db_set.reps or 0
        weight = db_set.weight or 0.0
        set_volume = float(weight * reps)
        muscle_name = exercise.muscle_group.name if exercise.muscle_group else "Unknown"

        if muscle_name not in by_muscle:
            by_muscle[muscle_name] = {
                "muscle_group": muscle_name,
                "sets": 0,
                "volume": 0.0,
            }

        by_muscle[muscle_name]["sets"] += 1
        by_muscle[muscle_name]["volume"] += set_volume
        total_sets += 1
        total_volume += set_volume

    items = sorted(by_muscle.values(), key=lambda x: x["volume"], reverse=True)
    for item in items:
        item["volume"] = round(item["volume"], 2)

    return {
        "days": days,
        "total_sets": total_sets,
        "total_volume": round(total_volume, 2),
        "by_muscle_group": items,
    }


@router.get("/trend", response_model=TrendResponse)
def get_trend(
    exercise_id: Optional[int] = Query(default=None, description=EXERCISE_FILTER_DESCRIPTION),
    days: int = Query(default=90, ge=1, le=3650, description=TIME_FILTER_DESCRIPTION),
    from_at: Optional[datetime] = Query(default=None, alias="from", description=TIME_FILTER_DESCRIPTION),
    to_at: Optional[datetime] = Query(default=None, alias="to", description=TIME_FILTER_DESCRIPTION),
    offset: int = Query(default=0, ge=0, description="Offset pagination start index."),
    limit: Optional[int] = Query(default=None, ge=1, le=1000, description="Maximum exercise series per page."),
    cursor: Optional[int] = Query(default=None, ge=0, description=CURSOR_DESCRIPTION),
    cursor_token: Optional[str] = Query(default=None, description=CURSOR_TOKEN_DESCRIPTION),
    points_limit: Optional[int] = Query(default=None, ge=1, le=5000),
    downsample: Optional[str] = Query(
        default=None,
        pattern="^(day|week)$",
        description=DOWNSAMPLE_DESCRIPTION,
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = workout_crud.get_user_sets_for_analytics(
        db,
        user_id=current_user.id,
        exercise_id=exercise_id,
    )
    resolved_cursor = cursor
    if cursor_token is not None:
        try:
            resolved_cursor = decode_cursor_token(cursor_token)
        except Exception as exc:
            raise HTTPException(status_code=422, detail="Invalid cursor_token.") from exc

    items, next_cursor = build_trend_series_by_exercise(
        rows,
        days=days,
        from_at=from_at,
        to_at=to_at,
        offset=offset,
        limit=limit,
        cursor=resolved_cursor,
        points_limit=points_limit,
        downsample=downsample,
    )
    return {
        "days": days,
        "next_cursor": next_cursor,
        "next_cursor_token": encode_cursor_token(next_cursor) if next_cursor is not None else None,
        "items": items,
    }


@router.get("/weekly-volume", response_model=WeeklyVolumeResponse)
def get_weekly_volume(
    exercise_id: Optional[int] = Query(default=None, description=EXERCISE_FILTER_DESCRIPTION),
    days: Optional[int] = Query(default=None, ge=1, le=3650, description=TIME_FILTER_DESCRIPTION),
    from_at: Optional[datetime] = Query(default=None, alias="from", description=TIME_FILTER_DESCRIPTION),
    to_at: Optional[datetime] = Query(default=None, alias="to", description=TIME_FILTER_DESCRIPTION),
    exercise_offset: int = Query(default=0, ge=0),
    exercise_limit: Optional[int] = Query(default=None, ge=1, le=5000),
    muscle_offset: int = Query(default=0, ge=0),
    muscle_limit: Optional[int] = Query(default=None, ge=1, le=5000),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = workout_crud.get_user_sets_for_analytics(
        db,
        user_id=current_user.id,
        exercise_id=exercise_id,
        include_muscle_group=True,
    )
    return build_weekly_volume(
        rows,
        days=days,
        from_at=from_at,
        to_at=to_at,
        exercise_offset=exercise_offset,
        exercise_limit=exercise_limit,
        muscle_offset=muscle_offset,
        muscle_limit=muscle_limit,
    )
