from typing import List

from fastapi import APIRouter, Depends, HTTPException, status, Body
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.models.exercise import Exercise
from app.models.planner import PlanExercise
from app.schemas.planner import (
    WorkoutPlanCreate,
    WorkoutPlanUpdate,
    WorkoutPlanRead,
    PlanDayCreate,
    PlanDayUpdate,
    PlanDayRead,
    PlanExerciseCreate,
    PlanExerciseUpdate,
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


@router.put(
    "/plans/{plan_id}",
    response_model=WorkoutPlanRead,
)
def update_plan(
    plan_id: int,
    plan_in: WorkoutPlanUpdate,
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

    return planner_crud.update_workout_plan(
        db,
        plan=plan,
        plan_in=plan_in,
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


@router.put(
    "/days/{day_id}",
    response_model=PlanDayRead,
)
def update_day(
    day_id: int,
    day_in: PlanDayUpdate,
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

    return planner_crud.update_plan_day(
        db,
        day=day,
        day_in=day_in,
    )


@router.post(
    "/days/{day_id}/duplicate",
    response_model=PlanDayRead,
    status_code=status.HTTP_201_CREATED,
)
def duplicate_day(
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

    return planner_crud.duplicate_plan_day(
        db,
        source_day=day,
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


@router.post("/exercises/link", response_model=List[PlanExerciseRead])
def link_plan_exercises(
    exercise_ids: List[int] = Body(..., embed=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    unique_exercise_ids = list(dict.fromkeys(exercise_ids))
    if len(unique_exercise_ids) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least two unique exercises are required to form a superset.",
        )

    exercises = db.query(PlanExercise).filter(PlanExercise.id.in_(unique_exercise_ids)).all()

    if len(exercises) != len(unique_exercise_ids):
        raise HTTPException(status_code=404, detail="One or more exercises not found.")

    # Verify ownership and that they are in the same day
    day_id = exercises[0].day_id
    for ex in exercises:
        # Check if the plan belongs to the user or is a system plan (user_id is None)
        if ex.day.plan.user_id != current_user.id and ex.day.plan.user_id is not None:
            raise HTTPException(status_code=403, detail="Not authorized to modify these exercises.")
        if ex.day_id != day_id:
            raise HTTPException(status_code=400, detail="Exercises must be in the same day to be linked.")

    # Use the ID of the first exercise as the group ID
    superset_id = exercises[0].id
    for ex in exercises:
        ex.superset_group_id = superset_id
    
    db.commit()
    for ex in exercises:
        db.refresh(ex)
        
    return exercises


@router.post("/exercises/unlink", response_model=List[PlanExerciseRead])
def unlink_plan_exercises(
    superset_group_id: int = Body(..., embed=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exercises = db.query(PlanExercise).filter(PlanExercise.superset_group_id == superset_group_id).all()

    if not exercises:
        return []

    # Verify ownership
    for ex in exercises:
        if ex.day.plan.user_id != current_user.id and ex.day.plan.user_id is not None:
            raise HTTPException(status_code=403, detail="Not authorized to modify these exercises.")

    for ex in exercises:
        ex.superset_group_id = None
    
    db.commit()
    for ex in exercises:
        db.refresh(ex)
        
    return exercises

@router.delete("/exercises/{plan_exercise_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_plan_exercise_endpoint(
    plan_exercise_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Töröl egy gyakorlatot egy edzésterv napjáról.
    """
    db_plan_exercise = planner_crud.get_plan_exercise_by_id(
        db, user_id=current_user.id, plan_exercise_id=plan_exercise_id
    )
    if not db_plan_exercise:
        raise HTTPException(status_code=404, detail="Plan exercise not found")

    # Ha a törölt elem egy szuperszett utolsó előtti tagja volt,
    # a megmaradó egy elemet "felszabadítjuk", hogy ne legyen egyedül egy szuperszettben.
    superset_id = db_plan_exercise.superset_group_id
    if superset_id:
        remaining_in_superset = db.query(PlanExercise).filter( # type: ignore
            PlanExercise.superset_group_id == superset_id,
            PlanExercise.id != plan_exercise_id
        ).all()
        if len(remaining_in_superset) == 1:
            remaining_in_superset[0].superset_group_id = None
            db.add(remaining_in_superset[0])

    planner_crud.delete_plan_exercise(db, db_plan_exercise)
    db.commit()
    return


@router.put("/exercises/{plan_exercise_id}", response_model=PlanExerciseRead)
def update_plan_exercise_endpoint(
    plan_exercise_id: int,
    ex_in: PlanExerciseUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db_plan_exercise = planner_crud.get_plan_exercise_by_id(
        db, user_id=current_user.id, plan_exercise_id=plan_exercise_id
    )
    if not db_plan_exercise:
        raise HTTPException(status_code=404, detail="Plan exercise not found")

    if ex_in.exercise_id is not None:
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

    return planner_crud.update_plan_exercise(
        db,
        plan_exercise=db_plan_exercise,
        ex_in=ex_in,
    )


@router.post("/days/{day_id}/exercises/reorder", status_code=status.HTTP_204_NO_CONTENT)
def reorder_day_exercises(
    day_id: int,
    exercise_ids: List[int] = Body(..., embed=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    day = planner_crud.get_day_by_id(db, user_id=current_user.id, day_id=day_id)
    if not day:
        raise HTTPException(status_code=404, detail="Day not found")
    
    planner_crud.reorder_exercises(db, day_id, exercise_ids)
    return
