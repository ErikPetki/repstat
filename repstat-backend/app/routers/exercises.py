from typing import List, Optional

from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.muscle_group import MuscleGroup
from app.models.exercise import Exercise
from app.schemas.exercise import (
    MuscleGroupCreate,
    MuscleGroupRead,
    ExerciseCreate,
    ExerciseRead,
)
from app.crud.exercise import (
    get_muscle_groups,
    create_muscle_group,
    get_exercises,
    create_exercise,
    update_muscle_group as crud_update_muscle_group,
    delete_muscle_group as crud_delete_muscle_group,
    update_exercise as crud_update_exercise,
    delete_exercise as crud_delete_exercise,
)

router = APIRouter(prefix="/exercises", tags=["exercises"])

# ---------- Muscle Groups ----------


@router.post(
    "/muscle-groups",
    response_model=MuscleGroupRead,
)
def create_muscle_group_endpoint(
    mg_in: MuscleGroupCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Új izomcsoport létrehozása.
    Példa body:
    {
      "name": "Chest"
    }
    """
    return create_muscle_group(db, mg_in, user_id=current_user.id)


@router.get(
    "/muscle-groups",
    response_model=List[MuscleGroupRead],
)
def list_muscle_groups(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Izomcsoportok listázása.
    """
    return get_muscle_groups(db, user_id=current_user.id)


# ---------- Exercises ----------


@router.get(
    "",
    response_model=List[ExerciseRead],
)
def list_exercises(
    muscle_group_id: Optional[int] = Query(
        default=None,
        description="Opcionális szűrés muscle_group_id alapján",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Gyakorlatok listázása.
    - Ha nincs query paraméter → minden gyakorlat.
    - Ha megadod a muscle_group_id-t → csak az adott csoport gyakorlatai.
    """
    return get_exercises(db, user_id=current_user.id, muscle_group_id=muscle_group_id)


@router.post(
    "",
    response_model=ExerciseRead,
)
def create_exercise_endpoint(
    ex_in: ExerciseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Új gyakorlat létrehozása.

    Példa body:
    {
      "name": "Bench Press",
      "muscle_group_id": 1
    }
    """
    db_group = (
        db.query(MuscleGroup)
        .filter(
            MuscleGroup.id == ex_in.muscle_group_id,
            or_(MuscleGroup.user_id == current_user.id, MuscleGroup.user_id.is_(None)),
        )
        .first()
    )
    if not db_group:
        raise HTTPException(status_code=404, detail="Muscle group not found")

    return create_exercise(db, ex_in, user_id=current_user.id)


# ---------- Muscle Group UPDATE / DELETE ----------


@router.put("/muscle-groups/{group_id}", response_model=MuscleGroupRead)
def update_muscle_group(
    group_id: int,
    group_in: MuscleGroupCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db_group = (
        db.query(MuscleGroup)
        .filter(
            MuscleGroup.id == group_id,
            or_(MuscleGroup.user_id == current_user.id, MuscleGroup.user_id.is_(None)),
        )
        .first()
    )
    if not db_group:
        raise HTTPException(status_code=404, detail="Muscle group not found")

    return crud_update_muscle_group(db, db_group, group_in)


@router.delete("/muscle-groups/{group_id}", status_code=204)
def delete_muscle_group(
    group_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db_group = (
        db.query(MuscleGroup)
        .filter(
            MuscleGroup.id == group_id,
            or_(MuscleGroup.user_id == current_user.id, MuscleGroup.user_id.is_(None)),
        )
        .first()
    )
    if not db_group:
        raise HTTPException(status_code=404, detail="Muscle group not found")

    crud_delete_muscle_group(db, db_group)
    return


# ---------- Exercise UPDATE / DELETE ----------


@router.put("/{exercise_id}", response_model=ExerciseRead)
def update_exercise(
    exercise_id: int,
    ex_in: ExerciseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db_ex = (
        db.query(Exercise)
        .filter(
            Exercise.id == exercise_id,
            or_(Exercise.user_id == current_user.id, Exercise.user_id.is_(None)),
        )
        .first()
    )
    if not db_ex:
        raise HTTPException(status_code=404, detail="Exercise not found")

    db_group = (
        db.query(MuscleGroup)
        .filter(
            MuscleGroup.id == ex_in.muscle_group_id,
            or_(MuscleGroup.user_id == current_user.id, MuscleGroup.user_id.is_(None)),
        )
        .first()
    )
    if not db_group:
        raise HTTPException(status_code=404, detail="Muscle group not found")

    return crud_update_exercise(db, db_ex, ex_in)


@router.delete("/{exercise_id}", status_code=204)
def delete_exercise(
    exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db_ex = (
        db.query(Exercise)
        .filter(
            Exercise.id == exercise_id,
            or_(Exercise.user_id == current_user.id, Exercise.user_id.is_(None)),
        )
        .first()
    )
    if not db_ex:
        raise HTTPException(status_code=404, detail="Exercise not found")

    # Védelem: Csak a saját gyakorlatot törölheti (ahol van user_id)
    if db_ex.user_id is None:
        raise HTTPException(status_code=403, detail="Gyári gyakorlat nem törölhető.")

    crud_delete_exercise(db, db_ex)
    return
