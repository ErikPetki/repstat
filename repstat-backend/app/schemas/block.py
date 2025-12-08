from typing import List, Optional
from pydantic import BaseModel, ConfigDict
from app.schemas.exercise import ExerciseRead


class BlockExerciseBase(BaseModel):
    exercise_id: int
    order_index: int = 0
    target_sets: Optional[int] = None
    target_reps: Optional[int] = None


class BlockExerciseCreate(BlockExerciseBase):
    pass


class BlockExerciseRead(BlockExerciseBase):
    id: int
    exercise: Optional[ExerciseRead] = None

    model_config = ConfigDict(from_attributes=True)


class WorkoutBlockBase(BaseModel):
    name: str
    description: Optional[str] = None


class WorkoutBlockCreate(WorkoutBlockBase):
    exercises: List[BlockExerciseCreate] = []


class WorkoutBlockRead(WorkoutBlockBase):
    id: int
    exercises: List[BlockExerciseRead] = []

    model_config = ConfigDict(from_attributes=True)
