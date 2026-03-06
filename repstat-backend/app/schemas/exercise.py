from pydantic import BaseModel, ConfigDict


# --------- Muscle Group ---------


class MuscleGroupBase(BaseModel):
    name: str


class MuscleGroupCreate(MuscleGroupBase):
    pass


class MuscleGroupRead(MuscleGroupBase):
    id: int

    # ORM objektumból is tud tölteni (SQLAlchemy)
    model_config = ConfigDict(from_attributes=True)


# --------- Exercise ---------


class ExerciseBase(BaseModel):
    name: str
    muscle_group_id: int
    is_strength_exercise: bool = False


class ExerciseCreate(ExerciseBase):
    pass


class ExerciseRead(ExerciseBase):
    id: int

    model_config = ConfigDict(from_attributes=True)
