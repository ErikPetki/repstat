from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, desc
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.workout import WorkoutSession, WorkoutSet
from app.models.exercise import Exercise
from app.models.planner import WorkoutPlan, PlanDay, PlanExercise
from app.schemas.workout import (
    WorkoutSessionCreate,
    WorkoutSessionRead,
    WorkoutSetCreate,
    WorkoutSetUpdate,
    WorkoutSetRead,
)
from app.crud import workout as workout_crud

router = APIRouter(
    prefix="/workouts",
    tags=["workouts"],
)


# ---------- Workout Sessions ----------


@router.post(
    "/sessions",
    response_model=WorkoutSessionRead,
    status_code=status.HTTP_201_CREATED,
)
def create_workout_session(
    session_in: WorkoutSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Új edzésalkalom létrehozása.
    """
    return workout_crud.create_session(
        db,
        user_id=current_user.id,
        session_in=session_in,
    )


@router.get(
    "/sessions",
    response_model=List[WorkoutSessionRead],
)
def list_workout_sessions(
    limit: int = 50,
    skip: int = 0,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Aktuális user edzéseinek listázása (legutóbbi elöl).
    """
    sessions = workout_crud.get_user_sessions(
        db,
        user_id=current_user.id,
        limit=limit,
        skip=skip,
    )
    # A modellre helyezett property-k miatt a Pydantic automatikusan
    # kitölti a plan_name és day_name mezőket.
    return sessions


@router.get(
    "/sessions/{session_id}",
    response_model=WorkoutSessionRead,
)
def get_workout_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Egy konkrét edzésalkalom adatainak lekérése.
    """
    session = workout_crud.get_session_by_id(
        db,
        user_id=current_user.id,
        session_id=session_id,
    )
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found",
        )
    return session


# ---------- Workout Sets ----------


@router.post(
    "/sessions/{session_id}/sets",
    response_model=WorkoutSetRead,
    status_code=status.HTTP_201_CREATED,
)
def add_set_to_session(
    session_id: int,
    set_in: WorkoutSetCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Új szett hozzáadása egy meglévő session-höz.
    """
    session = workout_crud.get_session_by_id(
        db,
        user_id=current_user.id,
        session_id=session_id,
    )
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found",
        )

    # Ensure users can only link sets to their own (or legacy) exercises.
    db_exercise = (
        db.query(Exercise)
        .filter(
            Exercise.id == set_in.exercise_id,
            or_(Exercise.user_id == current_user.id, Exercise.user_id.is_(None)),
        )
        .first()
    )
    if not db_exercise:
        raise HTTPException(status_code=404, detail="Exercise not found")

    try:
        return workout_crud.create_set(
            db,
            session=session,
            set_in=set_in,
        )
    except ValueError as create_error:
        raise HTTPException(status_code=409, detail=str(create_error))


@router.get(
    "/sessions/{session_id}/sets",
    response_model=List[WorkoutSetRead],
)
def list_sets_for_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Egy edzéshez tartozó összes szett listázása.
    """
    session = workout_crud.get_session_by_id(
        db,
        user_id=current_user.id,
        session_id=session_id,
    )
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found",
        )

    return workout_crud.get_session_sets(
        db,
        session=session,
    )


@router.get(
    "/sessions/{session_id}/detail",
    response_model=dict,
)
def get_workout_session_detail(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Egy session részletes lekérése:
    - maga a session (id, date, notes)
    - az összes hozzá tartozó set
    - a setekhez tartozó exercise nevek
    """

    session = workout_crud.get_session_by_id(
        db, user_id=current_user.id, session_id=session_id
    )
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    sets = workout_crud.get_session_sets(db, session=session)

    # PlanExercise lookup előkészítése egyetlen lekérdezéssel.
    # Több azonos exercise_id esetén order szerint párosítunk.
    candidates_by_exercise_id = {}
    active_plan_exercise_by_exercise_id = {}
    if session.day_id:
        day_plan_exercises = (
            db.query(PlanExercise)
            .filter(PlanExercise.day_id == session.day_id)
            .order_by(PlanExercise.order_index.asc(), PlanExercise.id.asc())
            .all()
        )
        for plan_exercise in day_plan_exercises:
            candidates_by_exercise_id.setdefault(plan_exercise.exercise_id, []).append(plan_exercise)

    # Exercise nevekkel és superset infóval együtt visszaadjuk
    sets_with_exercise = []
    for s in sets:
        plan_exercise = None
        if session.day_id:
            bucket = candidates_by_exercise_id.get(s.exercise_id, [])
            current = active_plan_exercise_by_exercise_id.get(s.exercise_id)
            should_advance = current is None or (s.set_index == 1 and len(bucket) > 0)
            if should_advance and len(bucket) > 0:
                current = bucket.pop(0)
                active_plan_exercise_by_exercise_id[s.exercise_id] = current
            plan_exercise = current

        sets_with_exercise.append({
            "id": s.id,
            "exercise_id": s.exercise_id,
            "exercise_name": s.exercise.name,
            # Hozzáadjuk a superset group id-t, ha létezik
            "superset_group_id": plan_exercise.superset_group_id if plan_exercise else None,
            "plan_order_index": plan_exercise.order_index if plan_exercise else None,
            "target_sets": plan_exercise.target_sets if plan_exercise else None,
            "target_reps": plan_exercise.target_reps if plan_exercise else None,
            "target_reps_min": plan_exercise.target_reps_min if plan_exercise else None,
            "target_reps_max": plan_exercise.target_reps_max if plan_exercise else None,
            "target_rir": plan_exercise.target_rir if plan_exercise else None,
            "target_rest_seconds": plan_exercise.target_rest_seconds if plan_exercise else None,
            "set_index": s.set_index,
            "weight": s.weight,
            "reps": s.reps,
            "rir": s.rir,
            "created_at": s.created_at,
            "logged_at": s.logged_at,
            "tempo": s.tempo,
            "notes": s.notes
        })

    return {
        "session": {
            "id": session.id,
            "session_date": session.session_date,
            "notes": session.notes,
            "plan_id": session.plan_id,
            "day_id": session.day_id,
            # Az új property-k használata
            "plan_name": session.plan_name,
            "day_name": session.day_name
        },
        "sets": sets_with_exercise
    }
    
    
@router.delete("/sessions/{session_id}", status_code=204)
def delete_workout_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # 1) Megkeressük a sessiont a bejelentkezett userhez
    db_session = workout_crud.get_session_by_id(
        db=db,
        user_id=current_user.id,
        session_id=session_id,
    )
    if not db_session:
        raise HTTPException(status_code=404, detail="Session not found")

    # 2) Törlés (a DB cascade majd viszi a szetteket is)
    workout_crud.delete_session(db, db_session)

    # 3) Siker
    return


@router.put(
    "/sessions/{session_id}/sets/{set_id}",
    response_model=WorkoutSetRead,
)
def update_workout_set(
    session_id: int,
    set_id: int,
    set_in: WorkoutSetUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db_exercise = (
        db.query(Exercise)
        .filter(
            Exercise.id == set_in.exercise_id,
            or_(Exercise.user_id == current_user.id, Exercise.user_id.is_(None)),
        )
        .first()
    )
    if not db_exercise:
        raise HTTPException(status_code=404, detail="Exercise not found")

    db_set = workout_crud.get_set_by_id(
        db,
        user_id=current_user.id,
        session_id=session_id,
        set_id=set_id,
    )
    if not db_set:
        raise HTTPException(status_code=404, detail="Set not found")

    updated = workout_crud.update_set(db, db_set, set_in)
    return updated


@router.delete(
    "/sessions/{session_id}/sets/{set_id}",
    status_code=204,
)
def delete_workout_set(
    session_id: int,
    set_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db_set = workout_crud.get_set_by_id(
        db,
        user_id=current_user.id,
        session_id=session_id,
        set_id=set_id,
    )
    if not db_set:
        raise HTTPException(status_code=404, detail="Set not found")

    workout_crud.delete_set(db, db_set)
    return


@router.get("/history/{exercise_id}", response_model=List[WorkoutSetRead])
def get_exercise_history(
    exercise_id: int,
    limit: int = 1,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Visszaadja a legutóbbi szetteket egy adott gyakorlathoz a korábbi edzésekből.
    """
    # 1. Keressük meg a legutóbbi session-t, ahol ez a gyakorlat szerepelt
    last_session_subquery = (
        db.query(WorkoutSession.id)
        .join(WorkoutSet, WorkoutSet.session_id == WorkoutSession.id)
        .filter(
            WorkoutSession.user_id == current_user.id,
            WorkoutSet.exercise_id == exercise_id
        )
        .order_by(desc(WorkoutSession.session_date))
        .limit(limit)
        .subquery()
    )

    # 2. Kérjük le a szetteket ahhoz a session-höz
    sets = (
        db.query(WorkoutSet)
        .filter(
            WorkoutSet.session_id.in_(last_session_subquery),
            WorkoutSet.exercise_id == exercise_id
        )
        .order_by(WorkoutSet.set_index)
        .all()
    )

    return sets
