from typing import Optional
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


# --------- WorkoutSession ---------


class WorkoutSessionBase(BaseModel):
    session_date: Optional[datetime] = None
    plan_id: Optional[int] = None
    day_id: Optional[int] = None
    notes: Optional[str] = None


class WorkoutSessionCreate(WorkoutSessionBase):
    """
    Új edzésalkalom létrehozása.
    Minden mező opcionális – ha nem adsz session_date-et, akkor mostani idő lesz.
    """
    pass


class WorkoutSessionRead(WorkoutSessionBase):
    id: int
    plan_name: Optional[str] = None
    day_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# --------- WorkoutSet ---------


class WorkoutSetBase(BaseModel):
    exercise_id: int
    set_index: int = 1
    # ⚠️ KRITIKUS RÉSZ: Ezeknek Optional-nak KELL lenniük!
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

