from typing import List, Optional

from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.models.muscle_group import MuscleGroup
from app.models.exercise import Exercise
from app.schemas.exercise import (
    MuscleGroupCreate,
    ExerciseCreate,
)


# --------- Muscle Groups ---------


def get_muscle_groups(db: Session, *, user_id: int) -> List[MuscleGroup]:
    """Userhez tartozó (és legacy global) izomcsoportok név szerint rendezve."""
    return (
        db.query(MuscleGroup)
        .filter(or_(MuscleGroup.user_id == user_id, MuscleGroup.user_id.is_(None)))
        .order_by(MuscleGroup.name)
        .all()
    )


def create_muscle_group(db: Session, mg_in: MuscleGroupCreate, *, user_id: int) -> MuscleGroup:
    """Új izomcsoport létrehozása."""
    db_mg = MuscleGroup(name=mg_in.name, user_id=user_id)
    db.add(db_mg)
    db.commit()
    db.refresh(db_mg)
    return db_mg


# --------- Exercises ---------


def get_exercises(
    db: Session,
    *,
    user_id: int,
    muscle_group_id: Optional[int] = None,
) -> List[Exercise]:
    """
    Gyakorlatok lekérése.
    Ha muscle_group_id meg van adva → csak az adott izomcsoport gyakorlatai.
    """
    query = db.query(Exercise).filter(
        or_(Exercise.user_id == user_id, Exercise.user_id.is_(None))
    )
    if muscle_group_id is not None:
        query = query.filter(Exercise.muscle_group_id == muscle_group_id)
    return query.order_by(Exercise.name).all()

def create_exercise(db: Session, ex_in: ExerciseCreate, *, user_id: int) -> Exercise:
    """Új gyakorlat létrehozása."""
    db_ex = Exercise(
        name=ex_in.name,
        user_id=user_id,
        muscle_group_id=ex_in.muscle_group_id,
        is_strength_exercise=ex_in.is_strength_exercise,
    )
    db.add(db_ex)
    db.commit()
    db.refresh(db_ex)
    return db_ex

def update_muscle_group(
    db: Session, db_group: MuscleGroup, group_in: MuscleGroupCreate
) -> MuscleGroup:
    db_group.name = group_in.name
    db.commit()
    db.refresh(db_group)
    return db_group

def delete_muscle_group(db: Session, db_group: MuscleGroup) -> None:
    db.delete(db_group)
    db.commit()

def update_exercise(
    db: Session, db_ex: Exercise, ex_in: ExerciseCreate
) -> Exercise:
    db_ex.name = ex_in.name
    db_ex.muscle_group_id = ex_in.muscle_group_id
    db_ex.is_strength_exercise = ex_in.is_strength_exercise
    db.commit()
    db.refresh(db_ex)
    return db_ex

def delete_exercise(db: Session, db_ex: Exercise) -> None:
    db.delete(db_ex)
    db.commit()
