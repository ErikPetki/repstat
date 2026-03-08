from collections import defaultdict
from datetime import datetime, timedelta, date
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.dependencies import get_db
from app.crud import workout as workout_crud
from app.models.user import User
from app.schemas.analytics import (
    SetsPerMuscleGroupItem,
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
)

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
    days: int = Query(30, ge=1, le=365),
    exercise_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sets_with_sessions = workout_crud.get_user_sets_for_analytics(
        db, user_id=current_user.id, exercise_id=exercise_id, include_muscle_group=True
    )
    cutoff_date = datetime.utcnow().date() - timedelta(days=days)

    stats = {}
    # (exercise_id, date) -> (weight, reps)
    daily_top_sets = {}

    for workout_set, workout_session in sets_with_sessions:
        if workout_session.session_date.date() < cutoff_date:
            continue
        
        eid = workout_set.exercise_id
        ename = workout_set.exercise.name if workout_set.exercise else f"Exercise #{eid}"
        is_strength = workout_set.exercise.is_strength_exercise if workout_set.exercise else False
        
        if eid not in stats:
            stats[eid] = {
                "exercise_id": eid,
                "exercise_name": ename,
                "is_strength_exercise": is_strength,
                "heaviest_weight": 0.0,
                "max_reps": 0,
                "best_volume": 0.0,
                "best_estimated_1rm": 0.0,
            }
        
        s = stats[eid]
        weight = workout_set.weight or 0.0
        reps = workout_set.reps or 0
        volume = weight * reps

        if weight > s["heaviest_weight"]:
            s["heaviest_weight"] = weight
        if reps > s["max_reps"]:
            s["max_reps"] = reps
        if volume > s["best_volume"]:
            s["best_volume"] = volume
            
        # Daily top set logic for 1RM
        if is_strength:
            key = (eid, workout_session.session_date.date())
            current = daily_top_sets.get(key, (0.0, 0))
            # Top set: max weight, then max reps
            if weight > current[0] or (weight == current[0] and reps > current[1]):
                daily_top_sets[key] = (weight, reps)

    # Calculate best 1RM from daily top sets
    for (eid, _), (w, r) in daily_top_sets.items():
        if eid in stats:
            est_1rm = calculate_estimated_1rm(w, r)
            if est_1rm > stats[eid]["best_estimated_1rm"]:
                stats[eid]["best_estimated_1rm"] = est_1rm

    return PRResponse(items=[PRItem(**item) for item in stats.values()])


@router.get("/weekly-volume", response_model=WeeklyVolumeResponse)
def get_weekly_volume(
    days: int = Query(30, ge=1, le=365),
    exercise_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sets_with_sessions = workout_crud.get_user_sets_for_analytics(
        db, user_id=current_user.id, exercise_id=exercise_id, include_muscle_group=True
    )
    cutoff_date = datetime.utcnow().date() - timedelta(days=days)
    
    # (week_start_date, id) -> volume
    ex_volume_map = defaultdict(float)
    mg_volume_map = defaultdict(float)
    
    # Metadata cache
    ex_names = {}
    mg_names = {}

    for workout_set, workout_session in sets_with_sessions:
        s_date = workout_session.session_date.date()
        if s_date < cutoff_date:
            continue
            
        # Hét kezdőnapja (Hétfő)
        week_start = s_date - timedelta(days=s_date.weekday())
        
        weight = workout_set.weight or 0.0
        reps = workout_set.reps or 0
        vol = weight * reps
        
        eid = workout_set.exercise_id
        ex_volume_map[(week_start, eid)] += vol
        if eid not in ex_names and workout_set.exercise:
            ex_names[eid] = workout_set.exercise.name
            
        if workout_set.exercise and workout_set.exercise.muscle_group_id:
            mid = workout_set.exercise.muscle_group_id
            mg_volume_map[(week_start, mid)] += vol
            if mid not in mg_names and workout_set.exercise.muscle_group:
                mg_names[mid] = workout_set.exercise.muscle_group.name

    weekly_ex_items = []
    for (w_start, eid), vol in ex_volume_map.items():
        weekly_ex_items.append(VolumeItem(
            exercise_id=eid,
            exercise_name=ex_names.get(eid, f"Exercise #{eid}"),
            week_start=w_start,
            week_end=w_start + timedelta(days=6),
            volume=vol
        ))
        
    weekly_mg_items = []
    for (w_start, mid), vol in mg_volume_map.items():
        weekly_mg_items.append(MuscleGroupVolumeItem(
            muscle_group_id=mid,
            muscle_group_name=mg_names.get(mid, f"Muscle #{mid}"),
            week_start=w_start,
            week_end=w_start + timedelta(days=6),
            volume=vol
        ))

    return WeeklyVolumeResponse(
        weekly_volume_per_exercise=weekly_ex_items,
        weekly_volume_per_muscle_group=weekly_mg_items
    )


@router.get("/trend", response_model=TrendResponse)
def get_trend(
    days: int = Query(30, ge=1, le=365),
    exercise_id: Optional[int] = None,
    downsample: Optional[str] = None,
    points_limit: Optional[int] = None,
    limit: Optional[int] = None,
    cursor: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sets_with_sessions = workout_crud.get_user_sets_for_analytics(
        db, user_id=current_user.id, exercise_id=exercise_id, include_muscle_group=True
    )
    cutoff_date = datetime.utcnow().date() - timedelta(days=days)

    # exercise_id -> list of Points
    # Group by exercise and date to find top set
    # (exercise_id, date) -> top_set (WorkoutSet)
    daily_top_sets = {}
    ex_info = {}

    for workout_set, workout_session in sets_with_sessions:
        s_date = workout_session.session_date.date()
        if s_date < cutoff_date:
            continue
            
        eid = workout_set.exercise_id
        if eid not in ex_info and workout_set.exercise:
            ex_info[eid] = {
                "name": workout_set.exercise.name,
                "is_strength": workout_set.exercise.is_strength_exercise
            }
            
        weight = workout_set.weight or 0.0
        reps = workout_set.reps or 0
        
        key = (eid, s_date)
        current_top = daily_top_sets.get(key)
        
        # Logic: max weight, then max reps
        is_better = False
        if not current_top:
            is_better = True
        else:
            top_w = current_top.weight or 0.0
            top_r = current_top.reps or 0
            if weight > top_w:
                is_better = True
            elif weight == top_w and reps > top_r:
                is_better = True
        
        if is_better:
            daily_top_sets[key] = workout_set

    # Build series_map from daily_top_sets
    series_map = defaultdict(list)
    
    for (eid, s_date), workout_set in daily_top_sets.items():
        weight = workout_set.weight or 0.0
        reps = workout_set.reps or 0
        
        info = ex_info.get(eid, {"name": f"Exercise #{eid}", "is_strength": False})
        is_strength = info["is_strength"]
        
        est_1rm = calculate_estimated_1rm(weight, reps) if is_strength else None
        
        series_map[eid].append(Point(
            timestamp=s_date,
            weight=weight,
            reps=reps,
            estimated_1rm=est_1rm
        ))

    items = []
    for eid, points in series_map.items():
        # Sort points by date
        points.sort(key=lambda p: p.timestamp)
        
        info = ex_info.get(eid, {"name": f"Exercise #{eid}", "is_strength": False})
        items.append(TrendItem(
            exercise_id=eid,
            exercise_name=info["name"],
            is_strength_exercise=info["is_strength"],
            points=points
        ))

    # Simple limit logic (top N by latest performance or just first N)
    if limit:
        items = items[:limit]

    return TrendResponse(days=days, items=items)


@router.get("/1rm", response_model=OneRMResponse)
def get_one_rm(
    days: int = Query(30, ge=1, le=365),
    exercise_id: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Reuse trend logic but specific for one exercise
    trend_resp = get_trend(days=days, exercise_id=exercise_id, db=db, current_user=current_user)
    
    # Convert TrendResponse to OneRMResponse (structures are very similar)
    one_rm_items = []
    for item in trend_resp.items:
        one_rm_items.append(OneRMItem(
            exercise_id=item.exercise_id,
            exercise_name=item.exercise_name,
            points=item.points
        ))
        
    return OneRMResponse(days=days, items=one_rm_items)


@router.get("/top-set-history", response_model=List[TopSetHistoryItem])
def get_top_set_history(
    exercise_id: int,
    days: int = Query(30, ge=1, le=365),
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


@router.get("/sets-per-muscle-group", response_model=List[SetsPerMuscleGroupItem])
def get_sets_per_muscle_group(
    days: int = Query(30, ge=1, le=365),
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
    set_counts = defaultdict(lambda: {"total": 0, "strength": 0, "isolation": 0})

    for workout_set, workout_session in sets_with_sessions:
        if workout_session.session_date.date() < cutoff_date:
            continue

        if workout_set.exercise and workout_set.exercise.muscle_group:
            muscle_group_name = workout_set.exercise.muscle_group.name
            set_counts[muscle_group_name]["total"] += 1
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
            isolation_set_count=counts["isolation"]
        )
        for name, counts in set_counts.items()
    ]

    result.sort(key=lambda x: x.set_count, reverse=True)
    return result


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