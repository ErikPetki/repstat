from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


# --------- Base Models ---------

class WorkoutPlanBase(BaseModel):
    name: str
    description: Optional[str] = None


class PlanDayBase(BaseModel):
    name: str
    order_index: int = 0


class PlanExerciseBase(BaseModel):
    exercise_id: int
    order_index: int = 0
    target_sets: Optional[int] = Field(default=None, ge=1, le=12)
    target_reps: Optional[int] = Field(default=None, ge=1, le=50)
    target_reps_min: Optional[int] = Field(default=None, ge=1, le=50)
    target_reps_max: Optional[int] = Field(default=None, ge=1, le=50)
    target_rir: Optional[int] = Field(default=None, ge=0, le=10)
    target_rest_seconds: Optional[int] = Field(default=None, ge=5, le=900)
    notes: Optional[str] = None
    superset_group_id: Optional[int] = None

    @model_validator(mode="after")
    def validate_reps_range(self):
        min_reps = self.target_reps_min
        max_reps = self.target_reps_max
        if min_reps is not None and max_reps is not None and min_reps > max_reps:
            raise ValueError("target_reps_min cannot be greater than target_reps_max.")
        return self


# --------- Create Models ---------

class WorkoutPlanCreate(WorkoutPlanBase):
    pass


class WorkoutPlanUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class PlanDayCreate(PlanDayBase):
    pass


class PlanDayUpdate(BaseModel):
    name: Optional[str] = None
    order_index: Optional[int] = None


class PlanExerciseCreate(PlanExerciseBase):
    pass


class PlanExerciseUpdate(BaseModel):
    exercise_id: Optional[int] = None
    order_index: Optional[int] = None
    target_sets: Optional[int] = Field(default=None, ge=1, le=12)
    target_reps: Optional[int] = Field(default=None, ge=1, le=50)
    target_reps_min: Optional[int] = Field(default=None, ge=1, le=50)
    target_reps_max: Optional[int] = Field(default=None, ge=1, le=50)
    target_rir: Optional[int] = Field(default=None, ge=0, le=10)
    target_rest_seconds: Optional[int] = Field(default=None, ge=5, le=900)
    notes: Optional[str] = None
    superset_group_id: Optional[int] = None

    @model_validator(mode="after")
    def validate_reps_range(self):
        min_reps = self.target_reps_min
        max_reps = self.target_reps_max
        if min_reps is not None and max_reps is not None and min_reps > max_reps:
            raise ValueError("target_reps_min cannot be greater than target_reps_max.")
        return self


# --------- Read Models ---------

class PlanExerciseRead(PlanExerciseBase):
    id: int
    day_id: int
    # exercise_id már benne van a Base-ben, de biztos ami biztos:
    exercise_id: int

    model_config = ConfigDict(from_attributes=True)


class PlanDayRead(PlanDayBase):
    id: int
    plan_id: int

    model_config = ConfigDict(from_attributes=True)


class WorkoutPlanRead(WorkoutPlanBase):
    id: int
    is_active: bool
    # user_id lehet None a gyári terveknél
    user_id: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)


# --------- Detail Models (Nested) ---------

class PlanDayWithExercises(PlanDayRead):
    exercises: List[PlanExerciseRead] = []

    model_config = ConfigDict(from_attributes=True)


class WorkoutPlanDetail(WorkoutPlanRead):
    days: List[PlanDayWithExercises] = []

    model_config = ConfigDict(from_attributes=True)
