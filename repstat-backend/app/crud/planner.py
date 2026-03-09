from typing import List, Optional

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.planner import WorkoutPlan, PlanDay, PlanExercise
from app.schemas.planner import (
    WorkoutPlanCreate,
    WorkoutPlanUpdate,
    PlanDayCreate,
    PlanDayUpdate,
    PlanExerciseCreate,
    PlanExerciseUpdate,
)


# --------- WorkoutPlan ---------


def create_workout_plan(
    db: Session,
    *,
    user_id: int,
    plan_in: WorkoutPlanCreate,
) -> WorkoutPlan:
    db_plan = WorkoutPlan(
        user_id=user_id,
        name=plan_in.name,
        description=plan_in.description,
    )
    db.add(db_plan)
    db.commit()
    db.refresh(db_plan)
    return db_plan


def get_user_plans(
    db: Session,
    *,
    user_id: int,
) -> List[WorkoutPlan]:
    return (
        db.query(WorkoutPlan)
        .filter(
            or_(WorkoutPlan.user_id == user_id, WorkoutPlan.user_id.is_(None))
        )
        .order_by(WorkoutPlan.created_at.desc())
        .all()
    )


def get_plan_by_id(
    db: Session,
    *,
    user_id: int,
    plan_id: int,
) -> Optional[WorkoutPlan]:
    return (
        db.query(WorkoutPlan)
        .filter(
            WorkoutPlan.id == plan_id,
            or_(WorkoutPlan.user_id == user_id, WorkoutPlan.user_id.is_(None)),
        )
        .first()
    )


def update_workout_plan(
    db: Session,
    *,
    plan: WorkoutPlan,
    plan_in: WorkoutPlanUpdate,
) -> WorkoutPlan:
    if plan_in.name is not None:
        plan.name = plan_in.name
    if plan_in.description is not None:
        plan.description = plan_in.description

    db.commit()
    db.refresh(plan)
    return plan


# --------- PlanDay ---------


def create_plan_day(
    db: Session,
    *,
    plan: WorkoutPlan,
    day_in: PlanDayCreate,
) -> PlanDay:
    db_day = PlanDay(
        plan_id=plan.id,
        name=day_in.name,
        order_index=day_in.order_index,
    )
    db.add(db_day)
    db.commit()
    db.refresh(db_day)
    return db_day


def get_plan_days(
    db: Session,
    *,
    plan: WorkoutPlan,
) -> List[PlanDay]:
    return (
        db.query(PlanDay)
        .filter(PlanDay.plan_id == plan.id)
        .order_by(PlanDay.order_index.asc(), PlanDay.id.asc())
        .all()
    )


def get_day_by_id(
    db: Session,
    *,
    user_id: int,
    day_id: int,
) -> Optional[PlanDay]:
    # Biztosítjuk, hogy a nap a felhasználó egyik tervéhez tartozzon
    return (
        db.query(PlanDay)
        .join(WorkoutPlan, PlanDay.plan_id == WorkoutPlan.id)
        .filter(
            PlanDay.id == day_id,
            or_(WorkoutPlan.user_id == user_id, WorkoutPlan.user_id.is_(None)),
        )
        .first()
    )


def update_plan_day(
    db: Session,
    *,
    day: PlanDay,
    day_in: PlanDayUpdate,
) -> PlanDay:
    if day_in.name is not None:
        day.name = day_in.name
    if day_in.order_index is not None:
        day.order_index = day_in.order_index

    db.commit()
    db.refresh(day)
    return day


def duplicate_plan_day(
    db: Session,
    *,
    source_day: PlanDay,
) -> PlanDay:
    existing_max_order = (
        db.query(PlanDay)
        .filter(PlanDay.plan_id == source_day.plan_id)
        .order_by(PlanDay.order_index.desc(), PlanDay.id.desc())
        .first()
    )
    next_order_index = (existing_max_order.order_index + 1) if existing_max_order else 1

    duplicated_day = PlanDay(
        plan_id=source_day.plan_id,
        name=f"{source_day.name} (Másolat)",
        order_index=next_order_index,
    )
    db.add(duplicated_day)
    db.flush()

    source_exercises = (
        db.query(PlanExercise)
        .filter(PlanExercise.day_id == source_day.id)
        .order_by(PlanExercise.order_index.asc(), PlanExercise.id.asc())
        .all()
    )

    old_to_new_id: dict[int, int] = {}
    cloned_exercises: list[tuple[PlanExercise, PlanExercise]] = []

    for source_exercise in source_exercises:
        cloned = PlanExercise(
            day_id=duplicated_day.id,
            exercise_id=source_exercise.exercise_id,
            order_index=source_exercise.order_index,
            target_sets=source_exercise.target_sets,
            target_reps=source_exercise.target_reps,
            target_reps_min=source_exercise.target_reps_min,
            target_reps_max=source_exercise.target_reps_max,
            target_rir=source_exercise.target_rir,
            target_rest_seconds=source_exercise.target_rest_seconds,
            notes=source_exercise.notes,
            superset_group_id=None,
        )
        db.add(cloned)
        db.flush()
        old_to_new_id[source_exercise.id] = cloned.id
        cloned_exercises.append((source_exercise, cloned))

    # Superset csoportok átkötése az újonnan létrehozott exercise ID-kre.
    for source_exercise, cloned in cloned_exercises:
        source_group_id = source_exercise.superset_group_id
        if source_group_id is None:
            continue
        cloned.superset_group_id = old_to_new_id.get(source_group_id)

    db.commit()
    db.refresh(duplicated_day)
    return duplicated_day


# --------- PlanExercise ---------


def create_plan_exercise(
    db: Session,
    *,
    day: PlanDay,
    ex_in: PlanExerciseCreate,
) -> PlanExercise:
    db_ex = PlanExercise(
        day_id=day.id,
        exercise_id=ex_in.exercise_id,
        order_index=ex_in.order_index,
        target_sets=ex_in.target_sets,
        target_reps=ex_in.target_reps,
        target_reps_min=ex_in.target_reps_min,
        target_reps_max=ex_in.target_reps_max,
        target_rir=ex_in.target_rir,
        target_rest_seconds=ex_in.target_rest_seconds,
        notes=ex_in.notes,
        superset_group_id=ex_in.superset_group_id,
    )
    db.add(db_ex)
    db.commit()
    db.refresh(db_ex)
    return db_ex


def get_day_exercises(
    db: Session,
    *,
    day: PlanDay,
) -> List[PlanExercise]:
    return (
        db.query(PlanExercise)
        .filter(PlanExercise.day_id == day.id)
        .order_by(PlanExercise.order_index.asc(), PlanExercise.id.asc())
        .all()
    )


def get_plan_exercise_by_id(db: Session, user_id: int, plan_exercise_id: int):
    return (
        db.query(PlanExercise)
        .join(PlanDay, PlanExercise.day_id == PlanDay.id)
        .join(WorkoutPlan, PlanDay.plan_id == WorkoutPlan.id)
        .filter(
            PlanExercise.id == plan_exercise_id,
            or_(WorkoutPlan.user_id == user_id, WorkoutPlan.user_id.is_(None))
        )
        .first()
    )

def delete_plan_exercise(db: Session, plan_exercise: PlanExercise):
    """
    Töröl egy PlanExercise-t.
    """
    db.delete(plan_exercise)
    # A session commit-ot a FastAPI dependency injection rendszere kezeli.


def update_plan_exercise(
    db: Session,
    *,
    plan_exercise: PlanExercise,
    ex_in: PlanExerciseUpdate,
) -> PlanExercise:
    updates = ex_in.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(plan_exercise, field, value)

    db.commit()
    db.refresh(plan_exercise)
    return plan_exercise


def reorder_exercises(db: Session, day_id: int, exercise_ids: List[int]):
    exercises = db.query(PlanExercise).filter(PlanExercise.day_id == day_id).all()
    ex_map = {ex.id: ex for ex in exercises}
    
    for index, ex_id in enumerate(exercise_ids):
        if ex_id in ex_map:
            ex_map[ex_id].order_index = index + 1
            
    db.commit()
