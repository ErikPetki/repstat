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

    results = []
    for session in sessions:
        plan_name = None
        day_name = None
        if session.plan_id:
            p = db.query(WorkoutPlan).filter(WorkoutPlan.id == session.plan_id).first()
            if p: plan_name = p.name
        if session.day_id:
            d = db.query(PlanDay).filter(PlanDay.id == session.day_id).first()
            if d: day_name = d.name
        
        session_dict = {
            "id": session.id, "session_date": session.session_date,
            "notes": session.notes, "plan_id": session.plan_id,
            "day_id": session.day_id, "plan_name": plan_name, "day_name": day_name,
        }
        results.append(session_dict)
    return results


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

    plan_name = None
    day_name = None
    if session.plan_id:
        p = db.query(WorkoutPlan).filter(WorkoutPlan.id == session.plan_id).first()
        if p: plan_name = p.name
    if session.day_id:
        d = db.query(PlanDay).filter(PlanDay.id == session.day_id).first()
        if d: day_name = d.name

    return {
        "id": session.id,
        "session_date": session.session_date,
        "notes": session.notes,
        "plan_id": session.plan_id,
        "day_id": session.day_id,
        "plan_name": plan_name,
        "day_name": day_name,
    }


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

    return workout_crud.create_set(
        db,
        session=session,
        set_in=set_in,
    )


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

    # Exercise nevekkel és superset infóval együtt visszaadjuk
    sets_with_exercise = []
    for s in sets:
        # Keressük meg a megfelelő PlanExercise-t, ha van
        plan_exercise = None
        if session.day_id:
            plan_exercise = (
                db.query(PlanExercise)
                .filter_by(day_id=session.day_id, exercise_id=s.exercise_id)
                .first()
            )

        sets_with_exercise.append({
            "id": s.id,
            "exercise_id": s.exercise_id,
            "exercise_name": s.exercise.name,
            # Hozzáadjuk a superset group id-t, ha létezik
            "superset_group_id": plan_exercise.superset_group_id if plan_exercise else None,
            "set_index": s.set_index,
            "weight": s.weight,
            "reps": s.reps,
            "rir": s.rir,
            "notes": s.notes
        })

    plan_name = None
    day_name = None
    if session.plan_id:
        p = db.query(WorkoutPlan).filter(WorkoutPlan.id == session.plan_id).first()
        if p: plan_name = p.name
    if session.day_id:
        d = db.query(PlanDay).filter(PlanDay.id == session.day_id).first()
        if d: day_name = d.name

    return {
        "session": {
            "id": session.id,
            "session_date": session.session_date,
            "notes": session.notes,
            "plan_id": session.plan_id,
            "day_id": session.day_id,
            "plan_name": plan_name,
            "day_name": day_name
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
    set_in: WorkoutSetCreate,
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
