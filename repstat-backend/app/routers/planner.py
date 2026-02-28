from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.exercise import Exercise
from app.schemas.planner import (
    WorkoutPlanCreate,
    WorkoutPlanRead,
    PlanDayCreate,
    PlanDayRead,
    PlanExerciseCreate,
    PlanExerciseRead,
    WorkoutPlanDetail,
    PlanDayWithExercises,
)
from app.crud import planner as planner_crud

router = APIRouter(
    prefix="/planner",
    tags=["planner"],
)


# ---------- Workout Plans ----------


@router.post(
    "/plans",
    response_model=WorkoutPlanRead,
    status_code=status.HTTP_201_CREATED,
)
def create_plan(
    plan_in: WorkoutPlanCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return planner_crud.create_workout_plan(
        db,
        user_id=current_user.id,
        plan_in=plan_in,
    )


@router.get(
    "/plans",
    response_model=List[WorkoutPlanRead],
)
def list_plans(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return planner_crud.get_user_plans(
        db,
        user_id=current_user.id,
    )


# ---------- Plan Days ----------


@router.post(
    "/plans/{plan_id}/days",
    response_model=PlanDayRead,
    status_code=status.HTTP_201_CREATED,
)
def create_day_for_plan(
    plan_id: int,
    day_in: PlanDayCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    plan = planner_crud.get_plan_by_id(
        db,
        user_id=current_user.id,
        plan_id=plan_id,
    )
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Plan not found",
        )

    return planner_crud.create_plan_day(
        db,
        plan=plan,
        day_in=day_in,
    )


@router.get(
    "/plans/{plan_id}/days",
    response_model=List[PlanDayRead],
)
def list_days_for_plan(
    plan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    plan = planner_crud.get_plan_by_id(
        db,
        user_id=current_user.id,
        plan_id=plan_id,
    )
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Plan not found",
        )

    return planner_crud.get_plan_days(
        db,
        plan=plan,
    )


# ---------- Plan Exercises ----------


@router.post(
    "/days/{day_id}/exercises",
    response_model=PlanExerciseRead,
    status_code=status.HTTP_201_CREATED,
)
def add_exercise_to_day(
    day_id: int,
    ex_in: PlanExerciseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    day = planner_crud.get_day_by_id(
        db,
        user_id=current_user.id,
        day_id=day_id,
    )
    if not day:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Day not found",
        )

    db_exercise = (
        db.query(Exercise)
        .filter(
            Exercise.id == ex_in.exercise_id,
            or_(Exercise.user_id == current_user.id, Exercise.user_id.is_(None)),
        )
        .first()
    )
    if not db_exercise:
        raise HTTPException(status_code=404, detail="Exercise not found")

    return planner_crud.create_plan_exercise(
        db,
        day=day,
        ex_in=ex_in,
    )


@router.get(
    "/days/{day_id}/exercises",
    response_model=List[PlanExerciseRead],
)
def list_exercises_for_day(
    day_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    day = planner_crud.get_day_by_id(
        db,
        user_id=current_user.id,
        day_id=day_id,
    )
    if not day:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Day not found",
        )

    return planner_crud.get_day_exercises(
        db,
        day=day,
    )


# ---------- Full plan detail (plan + days + exercises) ----------


@router.get(
    "/plans/{plan_id}/detail",
    response_model=WorkoutPlanDetail,
)
def get_plan_detail(
    plan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Egy teljes edzésterv lekérése napokkal és napok gyakorlataival együtt.

    Struktúra:
    - plan
      - days[]
        - exercises[]
    """
    plan = planner_crud.get_plan_by_id(
        db,
        user_id=current_user.id,
        plan_id=plan_id,
    )
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Plan not found",
        )

    # A kapcsolatok (days, exercises) lazy módon betöltődnek,
    # a Pydantic séma pedig a from_attributes miatt tudja kezelni.
    return plan


@router.delete(
    "/plans/{plan_id}",
    status_code=204
)
def delete_plan(
    plan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    plan = planner_crud.get_plan_by_id(
        db, user_id=current_user.id, plan_id=plan_id
    )
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")

    db.delete(plan)
    db.commit()
    return


@router.delete(
    "/days/{day_id}",
    status_code=204
)
def delete_day(
    day_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    day = planner_crud.get_day_by_id(
        db, user_id=current_user.id, day_id=day_id
    )
    if not day:
        raise HTTPException(status_code=404, detail="Day not found")

    db.delete(day)
    db.commit()
    return


@router.delete(
    "/exercises/{plan_exercise_id}",
    status_code=204
)
def delete_plan_exercise(
    plan_exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    exercise = planner_crud.get_plan_exercise_by_id(
        db, user_id=current_user.id, plan_exercise_id=plan_exercise_id
    )
    if not exercise:
        raise HTTPException(status_code=404, detail="Exercise not found")

    db.delete(exercise)
    db.commit()
    return
