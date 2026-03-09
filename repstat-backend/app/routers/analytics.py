from collections import defaultdict
from datetime import datetime, timedelta, date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.core.auth import get_current_user
from app.core.dependencies import get_db
from app.crud import workout as workout_crud
from app.models.user import User
from app.schemas.analytics import (
    SetsPerMuscleGroupItem,
    RepMaxItem,
    TopSetHistoryItem,
    PRResponse,
    PRItem,
    WeeklyVolumeResponse,
    VolumeItem,
    MuscleGroupVolumeItem,
    TrendResponse,
    TrendItem,
    Point,
    OneRMResponse,
    OneRMItem,
    HighestVolumeSession,
    LastWorkoutSummary,
    DashboardStats,
    LastPerformanceItem,
)
from app.models.workout import WorkoutSet, WorkoutSession
from app.models.planner import PlanDay
from app.services.analytics import (
    build_1rm_series_by_exercise,
    build_pr_summary_by_exercise,
    build_trend_series_by_exercise,
    build_weekly_volume,
)
from app.services.analytics.common import decode_cursor_token, encode_cursor_token


router = APIRouter(
    prefix="/analytics",
    tags=["analytics"],
)


def calculate_estimated_1rm(weight: float, reps: int) -> float:
    if reps == 1:
        return weight
    return weight * (1 + reps / 30.0)


@router.get("/pr", response_model=PRResponse)
def get_pr_stats(
    days: int = Query(30, ge=1, le=36500),
    exercise_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sets_with_sessions = workout_crud.get_user_sets_for_analytics(
        db, user_id=current_user.id, exercise_id=exercise_id, include_muscle_group=True
    )
    items = build_pr_summary_by_exercise(sets_with_sessions, days=days)
    return PRResponse(items=[PRItem(**item) for item in items])


@router.get("/weekly-volume", response_model=WeeklyVolumeResponse)
def get_weekly_volume(
    days: int = Query(30, ge=1, le=36500),
    exercise_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sets_with_sessions = workout_crud.get_user_sets_for_analytics(
        db, user_id=current_user.id, exercise_id=exercise_id, include_muscle_group=True
    )
    payload = build_weekly_volume(sets_with_sessions, days=days)
    return WeeklyVolumeResponse(
        weekly_volume_per_exercise=[VolumeItem(**item) for item in payload["weekly_volume_per_exercise"]],
        weekly_volume_per_muscle_group=[
            MuscleGroupVolumeItem(**item) for item in payload["weekly_volume_per_muscle_group"]
        ],
    )


@router.get("/trend", response_model=TrendResponse)
def get_trend(
    days: int = Query(90, ge=1, le=36500),
    exercise_id: Optional[int] = None,
    downsample: Optional[str] = None,
    points_limit: Optional[int] = None,
    limit: Optional[int] = None,
    offset: int = Query(0, ge=0),
    cursor: Optional[int] = Query(None, ge=0),
    cursor_token: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    effective_cursor = cursor
    if cursor_token is not None:
        try:
            effective_cursor = decode_cursor_token(cursor_token)
        except (ValueError, TypeError):
            raise HTTPException(status_code=422, detail="Invalid cursor token.")

    sets_with_sessions = workout_crud.get_user_sets_for_analytics(
        db, user_id=current_user.id, exercise_id=exercise_id, include_muscle_group=True
    )
    items_raw, next_cursor = build_trend_series_by_exercise(
        sets_with_sessions,
        days=days,
        offset=offset,
        limit=limit,
        cursor=effective_cursor,
        points_limit=points_limit,
        downsample=downsample,
    )
    items = [TrendItem(**item) for item in items_raw]
    return TrendResponse(
        days=days,
        next_cursor=next_cursor,
        next_cursor_token=encode_cursor_token(next_cursor) if next_cursor is not None else None,
        items=items,
    )


@router.get("/1rm", response_model=OneRMResponse)
def get_one_rm(
    days: int = Query(90, ge=1, le=36500),
    exercise_id: Optional[int] = None,
    downsample: Optional[str] = None,
    points_limit: Optional[int] = None,
    limit: Optional[int] = None,
    offset: int = Query(0, ge=0),
    cursor: Optional[int] = Query(None, ge=0),
    cursor_token: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    effective_cursor = cursor
    if cursor_token is not None:
        try:
            effective_cursor = decode_cursor_token(cursor_token)
        except (ValueError, TypeError):
            raise HTTPException(status_code=422, detail="Invalid cursor token.")

    sets_with_sessions = workout_crud.get_user_sets_for_analytics(
        db, user_id=current_user.id, exercise_id=exercise_id, include_muscle_group=True
    )
    items_raw, next_cursor = build_1rm_series_by_exercise(
        sets_with_sessions,
        days=days,
        offset=offset,
        limit=limit,
        cursor=effective_cursor,
        points_limit=points_limit,
        downsample=downsample,
    )
    items = [OneRMItem(**item) for item in items_raw]
    return OneRMResponse(
        days=days,
        next_cursor=next_cursor,
        next_cursor_token=encode_cursor_token(next_cursor) if next_cursor is not None else None,
        items=items,
    )


@router.get("/top-set-history", response_model=List[TopSetHistoryItem])
def get_top_set_history(
    exercise_id: int,
    days: int = Query(30, ge=1, le=36500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Visszaadja egy adott gyakorlatnál a legnehezebb szettet minden napra
    a megadott időintervallumon belül.
    """
    sets_with_sessions = workout_crud.get_user_sets_for_analytics(
        db, user_id=current_user.id, exercise_id=exercise_id
    )

    cutoff_date = datetime.utcnow().date() - timedelta(days=days)

    # Dátum szerint csoportosítjuk és megkeressük a legjobb szettet
    top_sets_by_date = defaultdict(lambda: {"weight": -1.0, "reps": -1, "rir": None})

    for workout_set, workout_session in sets_with_sessions:
        session_date = workout_session.session_date.date()
        if session_date < cutoff_date:
            continue

        # A súly az elsődleges, az ismétlés a másodlagos rendezési szempont
        current_top = top_sets_by_date[session_date]
        if workout_set.weight > current_top["weight"]:
            top_sets_by_date[session_date] = {
                "weight": workout_set.weight,
                "reps": workout_set.reps,
                "rir": workout_set.rir,
            }
        elif (
            workout_set.weight == current_top["weight"]
            and workout_set.reps > current_top["reps"]
        ):
            top_sets_by_date[session_date] = {
                "weight": workout_set.weight,
                "reps": workout_set.reps,
                "rir": workout_set.rir,
            }

    # Formázzuk a kimenetet a Pydantic modell szerint
    result = [
        TopSetHistoryItem(date=date, weight=data["weight"], reps=data["reps"], rir=data["rir"])
        for date, data in top_sets_by_date.items()
    ]

    result.sort(key=lambda x: x.date)
    return result


@router.get("/last-performance", response_model=List[LastPerformanceItem])
def get_last_performance(
    exercise_ids: List[int] = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    unique_exercise_ids = [exercise_id for exercise_id in dict.fromkeys(exercise_ids) if exercise_id > 0]
    if not unique_exercise_ids:
        return []

    if len(unique_exercise_ids) > 200:
        raise HTTPException(status_code=422, detail="Maximum 200 exercise ids are allowed.")

    ranked_sets = (
        db.query(
            WorkoutSet.exercise_id.label("exercise_id"),
            WorkoutSet.id.label("set_id"),
            WorkoutSet.session_id.label("session_id"),
            WorkoutSession.session_date.label("session_date"),
            WorkoutSet.weight.label("weight"),
            WorkoutSet.reps.label("reps"),
            WorkoutSet.rir.label("rir"),
            func.row_number()
            .over(
                partition_by=WorkoutSet.exercise_id,
                order_by=(
                    WorkoutSession.session_date.desc(),
                    WorkoutSession.id.desc(),
                    WorkoutSet.set_index.desc(),
                    WorkoutSet.id.desc(),
                ),
            )
            .label("rn"),
        )
        .join(WorkoutSession, WorkoutSet.session_id == WorkoutSession.id)
        .filter(
            WorkoutSession.user_id == current_user.id,
            WorkoutSet.exercise_id.in_(unique_exercise_ids),
        )
        .subquery()
    )

    latest_rows = (
        db.query(
            ranked_sets.c.exercise_id,
            ranked_sets.c.set_id,
            ranked_sets.c.session_id,
            ranked_sets.c.session_date,
            ranked_sets.c.weight,
            ranked_sets.c.reps,
            ranked_sets.c.rir,
        )
        .filter(ranked_sets.c.rn == 1)
        .all()
    )

    by_exercise_id = {int(row.exercise_id): row for row in latest_rows}
    ordered_items: List[LastPerformanceItem] = []
    for exercise_id in unique_exercise_ids:
        row = by_exercise_id.get(exercise_id)
        if row is None:
            continue
        ordered_items.append(
            LastPerformanceItem(
                exercise_id=int(row.exercise_id),
                set_id=int(row.set_id),
                session_id=int(row.session_id),
                session_date=row.session_date,
                weight=row.weight,
                reps=row.reps,
                rir=row.rir,
            )
        )
    return ordered_items


@router.get("/sets-per-muscle-group", response_model=List[SetsPerMuscleGroupItem])
def get_sets_per_muscle_group(
    days: int = Query(30, ge=1, le=36500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Visszaadja a szettek számát izomcsoportonként csoportosítva
    a megadott időintervallumon belül.
    """
    sets_with_sessions = workout_crud.get_user_sets_for_analytics(
        db, user_id=current_user.id, include_muscle_group=True
    )

    cutoff_date = datetime.utcnow().date() - timedelta(days=days)

    # Szettek számolása izomcsoportonként
    set_counts = defaultdict(lambda: {"total": 0, "strength": 0, "isolation": 0, "sessions": set()})

    for workout_set, workout_session in sets_with_sessions:
        if workout_session.session_date.date() < cutoff_date:
            continue

        if workout_set.exercise and workout_set.exercise.muscle_group:
            muscle_group_name = workout_set.exercise.muscle_group.name
            set_counts[muscle_group_name]["total"] += 1
            set_counts[muscle_group_name]["sessions"].add(workout_session.id)
            if workout_set.exercise.is_strength_exercise:
                set_counts[muscle_group_name]["strength"] += 1
            else:
                set_counts[muscle_group_name]["isolation"] += 1

    # Formázzuk a kimenetet
    result = [
        SetsPerMuscleGroupItem(
            muscle_group=name,
            set_count=counts["total"],
            strength_set_count=counts["strength"],
            isolation_set_count=counts["isolation"],
            session_count=len(counts["sessions"])
        )
        for name, counts in set_counts.items()
    ]

    result.sort(key=lambda x: x.set_count, reverse=True)
    return result


@router.get("/rep-maxes", response_model=List[RepMaxItem])
def get_rep_maxes(
    exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),

):
    """
    Visszaadja a felhasználó legjobb súlyát minden ismétlésszámra (Rep Max Profile).
    """
    results = (
        db.query(WorkoutSet.reps, func.max(WorkoutSet.weight).label("weight"))
        .join(WorkoutSession)
        .filter(WorkoutSession.user_id == current_user.id)
        .filter(WorkoutSet.exercise_id == exercise_id)

        .group_by(WorkoutSet.reps)
        .all()
    )
    
    return [RepMaxItem(reps=r.reps, weight=r.weight) for r in results if r.reps is not None and r.weight is not None]


@router.get("/highest-volume-session", response_model=Optional[HighestVolumeSession])
def get_highest_volume_session(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Visszaadja a felhasználó valaha volt legnagyobb volumenű edzését.
    """
    sets_with_sessions = workout_crud.get_user_sets_for_analytics(
        db, user_id=current_user.id
    )

    session_volumes = defaultdict(float)
    session_dates = {}
    session_set_counts = defaultdict(int)

    for workout_set, workout_session in sets_with_sessions:
        vol = (workout_set.weight or 0.0) * (workout_set.reps or 0)
        sid = workout_session.id
        
        session_volumes[sid] += vol
        session_dates[sid] = workout_session.session_date.date()
        session_set_counts[sid] += 1

    if not session_volumes:
        return None

    best_sid = max(session_volumes, key=session_volumes.get)

    return HighestVolumeSession(
        date=session_dates[best_sid],
        volume=session_volumes[best_sid],
        set_count=session_set_counts[best_sid],
    )


@router.get("/last-workout-summary", response_model=Optional[LastWorkoutSummary])
def get_last_workout_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Visszaadja a legutóbbi edzés összefoglalóját és a rekordok számát.
    """
    sessions = workout_crud.get_user_sessions(db, user_id=current_user.id, limit=1)
    if not sessions:
        return None
    
    last_session = sessions[0]
    sets = workout_crud.get_session_sets(db, session=last_session)
    
    if not sets:
        return LastWorkoutSummary(
            id=last_session.id,
            session_date=last_session.session_date.date(),
            plan_name=last_session.plan_name,
            day_name=last_session.day_name,
            volume=0,
            pr_count=0,
            exercise_count=0
        )

    volume = sum((s.weight or 0) * (s.reps or 0) for s in sets)
    exercise_ids = {s.exercise_id for s in sets}
    exercise_count = len(exercise_ids)
    
    pr_count = 0
    
    # PR számítás: Minden gyakorlatnál megnézzük, hogy a mostani e1RM jobb-e, mint bármi korábban.
    for eid in exercise_ids:
        current_session_sets = [s for s in sets if s.exercise_id == eid]
        
        current_max_e1rm = 0.0
        for s in current_session_sets:
            if s.exercise and s.exercise.is_strength_exercise:
                w = s.weight or 0.0
                r = s.reps or 0
                e1rm = calculate_estimated_1rm(w, r)
                if e1rm > current_max_e1rm:
                    current_max_e1rm = e1rm
        
        if current_max_e1rm > 0:
            # Korábbi szettek lekérdezése
            previous_sets = (
                db.query(WorkoutSet.weight, WorkoutSet.reps)
                .join(WorkoutSession)
                .filter(
                    WorkoutSession.user_id == current_user.id,
                    WorkoutSet.exercise_id == eid,
                    WorkoutSession.session_date < last_session.session_date
                )
                .all()
            )
            
            prev_max_e1rm = 0.0
            for w, r in previous_sets:
                if w and r:
                    val = calculate_estimated_1rm(w, r)
                    if val > prev_max_e1rm:
                        prev_max_e1rm = val
            
            if current_max_e1rm > prev_max_e1rm:
                pr_count += 1
    
    next_plan_id = None
    next_day_id = None
    next_day_name = None

    if last_session.plan_id and last_session.day_id:
        plan_days = (
            db.query(PlanDay)
            .filter(PlanDay.plan_id == last_session.plan_id)
            .order_by(PlanDay.order_index)
            .all()
        )
        if plan_days:
            current_idx = -1
            for idx, d in enumerate(plan_days):
                if d.id == last_session.day_id:
                    current_idx = idx
                    break
            
            if current_idx != -1:
                next_idx = (current_idx + 1) % len(plan_days)
                next_day = plan_days[next_idx]
                next_plan_id = last_session.plan_id
                next_day_id = next_day.id
                next_day_name = next_day.name

    return LastWorkoutSummary(
        id=last_session.id,
        session_date=last_session.session_date.date(),
        plan_name=last_session.plan_name,
        day_name=last_session.day_name,
        volume=volume,
        pr_count=pr_count,
        exercise_count=exercise_count,
        next_plan_id=next_plan_id,
        next_day_id=next_day_id,
        next_day_name=next_day_name,
    )


@router.get("/dashboard-stats", response_model=DashboardStats)
def get_dashboard_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Visszaadja a dashboardhoz szükséges összesített statisztikákat:
    - Aktuális heti sorozat (streak)
    - E heti volumen
    - E heti PR-ok száma
    """
    # 1. Alapadatok lekérése (összes session és set)
    # Optimalizálás: csak a szükséges mezőket kérjük le
    sessions = (
        db.query(WorkoutSession.id, WorkoutSession.session_date)
        .filter(WorkoutSession.user_id == current_user.id)
        .order_by(WorkoutSession.session_date.asc())
        .all()
    )
    
    sets = workout_crud.get_user_sets_for_analytics(db, user_id=current_user.id)
    
    # Dátum segédváltozók
    now = datetime.utcnow().date()
    start_of_week = now - timedelta(days=now.weekday()) # Hétfő
    
    # --- Streak Számítás ---
    session_dates = {s.session_date.date() for s in sessions}
    current_streak = 0
    check_date = start_of_week
    
    # Visszafelé haladunk a heteken
    for _ in range(52): # Max 1 évre visszamenőleg nézzük
        has_workout = False
        for i in range(7):
            d = check_date + timedelta(days=i)
            if d in session_dates:
                has_workout = True
                break
        
        if has_workout:
            current_streak += 1
        elif check_date < start_of_week: # Ha megszakad és nem a mostani hét
            break
            
        check_date -= timedelta(days=7)

    # --- Heti Statisztikák (Volumen & PR) ---
    weekly_volume = 0.0
    weekly_pr_count = 0
    weekly_workout_count = 0
    
    # PR számításhoz: exercise_id -> max_e1rm
    max_e1rm_map = defaultdict(float)
    
    # Szettek iterálása időrendben a PR detektáláshoz
    # Fontos: a sets lista már időrendben van a get_user_sets_for_analytics miatt (session date szerint)
    
    for workout_set, workout_session in sets:
        s_date = workout_session.session_date.date()
        is_this_week = s_date >= start_of_week
        
        # Volumen
        if is_this_week:
            weekly_volume += (workout_set.weight or 0.0) * (workout_set.reps or 0)
            
        # PR
        if workout_set.exercise and workout_set.exercise.is_strength_exercise:
            e1rm = calculate_estimated_1rm(workout_set.weight or 0.0, workout_set.reps or 0)
            if e1rm > max_e1rm_map[workout_set.exercise_id]:
                if is_this_week:
                    weekly_pr_count += 1
                max_e1rm_map[workout_set.exercise_id] = e1rm

    # Heti edzésszám
    weekly_workout_count = sum(1 for s in sessions if s.session_date.date() >= start_of_week)

    return DashboardStats(
        current_streak_weeks=current_streak,
        weekly_volume=weekly_volume,
        weekly_pr_count=weekly_pr_count,
        weekly_workout_count=weekly_workout_count
    )
