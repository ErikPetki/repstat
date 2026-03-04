from sqlalchemy.orm import Session
from sqlalchemy import asc
from sqlalchemy import or_
from typing import List, Optional

from app.models.block import WorkoutBlock, BlockExercise
from app.schemas.block import WorkoutBlockCreate


def get_block(db: Session, block_id: int, *, user_id: int):
    # TODO: Revisit eager loading (selectinload/joinedload) if performance becomes an issue at larger scale.
    return (
        db.query(WorkoutBlock)
        .filter(
            WorkoutBlock.id == block_id,
            or_(WorkoutBlock.user_id == user_id, WorkoutBlock.user_id.is_(None)),
        )
        .first()
    )


def get_blocks(db: Session, *, user_id: int, skip: int = 0, limit: int = 100):
    # TODO: Revisit eager loading (selectinload/joinedload) if performance becomes an issue at larger scale.
    return (
        db.query(WorkoutBlock)
        .filter(or_(WorkoutBlock.user_id == user_id, WorkoutBlock.user_id.is_(None)))
        .order_by(asc(WorkoutBlock.name))
        .offset(skip)
        .limit(limit)
        .all()
    )


def create_block(db: Session, block: WorkoutBlockCreate, *, user_id: int):
    # 1. Block létrehozása
    db_block = WorkoutBlock(
        user_id=user_id,
        name=block.name,
        description=block.description,
    )
    db.add(db_block)
    db.commit()
    db.refresh(db_block)

    # 2. Gyakorlatok hozzáadása, ha vannak
    if block.exercises:
        for ex_data in block.exercises:
            db_exercise = BlockExercise(
                block_id=db_block.id,
                exercise_id=ex_data.exercise_id,
                order_index=ex_data.order_index,
                target_sets=ex_data.target_sets,
                target_reps=ex_data.target_reps,
            )
            db.add(db_exercise)
        db.commit()
        db.refresh(db_block) # Reload main object to reflect changes

    return db_block


def update_block(db: Session, db_block: WorkoutBlock, block_update: WorkoutBlockCreate):
    # Alapadatok frissítése
    db_block.name = block_update.name
    db_block.description = block_update.description

    # Gyakorlatok kezelése
    # Iterate over a copy of the list to safely delete items during iteration
    for old_ex in list(db_block.exercises):
        db.delete(old_ex)

    if block_update.exercises:
        for ex_data in block_update.exercises:
            new_ex = BlockExercise(
                block_id=db_block.id,
                exercise_id=ex_data.exercise_id,
                order_index=ex_data.order_index,
                target_sets=ex_data.target_sets,
                target_reps=ex_data.target_reps,
            )
            db.add(new_ex)

    db.commit()
    db.refresh(db_block)
    return db_block


def delete_block(db: Session, block_id: int, *, user_id: int):
    db_obj = get_block(db, block_id, user_id=user_id)
    if db_obj:
        db.delete(db_obj)
        db.commit()
    return db_obj
