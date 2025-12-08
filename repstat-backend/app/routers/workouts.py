from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.schemas.workout import (
    WorkoutSessionCreate,
    WorkoutSessionRead,
    WorkoutSessionUpdate,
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

    Példa body:
    {
      "session_date": "2025-12-05T18:00:00",
      "plan_id": 1,
      "day_id": 2,
      "notes": "Push nap, jó energiaszint"
    }
    (minden mező opcionális)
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
    return workout_crud.get_user_sessions(
        db,
        user_id=current_user.id,
        limit=limit,
        skip=skip,
    )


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


@router.put(
    "/sessions/{session_id}",
    response_model=WorkoutSessionRead,
)
def update_workout_session(
    session_id: int,
    session_in: WorkoutSessionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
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

    return workout_crud.update_session(db, session, session_in)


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

    # Exercise nevekkel együtt visszaadjuk
    sets_with_exercise = []
    for s in sets:
        sets_with_exercise.append({
            "id": s.id,
            "exercise_id": s.exercise_id,
            "exercise_name": s.exercise.name,
            "set_index": s.set_index,
            "weight": s.weight,
            "reps": s.reps,
            "rir": s.rir,
            "notes": s.notes
        })

    return {
        "session": {
            "id": session.id,
            "session_date": session.session_date,
            "notes": session.notes,
            "plan_id": session.plan_id,
            "day_id": session.day_id,
            "energy_level": session.energy_level,
            "sleep_quality": session.sleep_quality,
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

