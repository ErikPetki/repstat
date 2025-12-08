from typing import Optional
from datetime import datetime

from pydantic import BaseModel, ConfigDict


# --------- WorkoutSession ---------


class WorkoutSessionBase(BaseModel):
    session_date: Optional[datetime] = None
    plan_id: Optional[int] = None
    day_id: Optional[int] = None
    notes: Optional[str] = None
    energy_level: Optional[str] = None
    sleep_quality: Optional[str] = None


class WorkoutSessionCreate(WorkoutSessionBase):
    """
    Új edzésalkalom létrehozásához.
    Minden mező opcionális – ha nem adsz session_date-et, akkor mostani idő lesz.
    """
    pass


class WorkoutSessionUpdate(WorkoutSessionBase):
    """Session frissítése (notes, well-being mezők)."""
    pass


class WorkoutSessionRead(WorkoutSessionBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


# --------- WorkoutSet ---------


class WorkoutSetBase(BaseModel):
    exercise_id: int
    set_index: int = 1
    weight: Optional[float] = None
    reps: Optional[int] = None
    rir: Optional[int] = None
    notes: Optional[str] = None


class WorkoutSetCreate(WorkoutSetBase):
    """Új szett létrehozása egy session-höz."""
    pass


class WorkoutSetRead(WorkoutSetBase):
    id: int
    session_id: int

    model_config = ConfigDict(from_attributes=True)
