from typing import Optional, List

from pydantic import BaseModel, ConfigDict


# --------- WorkoutPlan ---------


class WorkoutPlanBase(BaseModel):
    name: str
    description: Optional[str] = None


class WorkoutPlanCreate(WorkoutPlanBase):
    """Új edzésterv létrehozásához."""
    pass


class WorkoutPlanRead(WorkoutPlanBase):
    id: int
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


# --------- PlanDay ---------


class PlanDayBase(BaseModel):
    name: str
    order_index: int = 0


class PlanDayCreate(PlanDayBase):
    """Új nap létrehozásához egy terven belül."""
    pass


class PlanDayRead(PlanDayBase):
    id: int
    plan_id: int

    model_config = ConfigDict(from_attributes=True)


# --------- PlanExercise ---------


class PlanExerciseBase(BaseModel):
    exercise_id: int
    order_index: int = 0
    target_sets: Optional[int] = None
    target_reps: Optional[int] = None
    notes: Optional[str] = None


class PlanExerciseCreate(PlanExerciseBase):
    """Új gyakorlat egy naphoz."""
    pass


class PlanExerciseRead(PlanExerciseBase):
    id: int
    day_id: int

    model_config = ConfigDict(from_attributes=True)
    
    
# --------- Nested struktúra: Plan + Days + Exercises ---------


class PlanDayWithExercises(PlanDayRead):
    exercises: List[PlanExerciseRead] = []


class WorkoutPlanDetail(WorkoutPlanRead):
    days: List[PlanDayWithExercises] = []

