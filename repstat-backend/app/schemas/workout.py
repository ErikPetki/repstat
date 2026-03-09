import re
from typing import Optional
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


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
    set_index: Optional[int] = Field(default=None, ge=1)
    # ⚠️ KRITIKUS RÉSZ: Ezeknek Optional-nak KELL lenniük!
    weight: Optional[float] = Field(default=None, ge=0)
    reps: Optional[int] = Field(default=None, ge=0)
    rir: Optional[int] = Field(default=None, ge=0, le=10)
    created_at: Optional[datetime] = None
    logged_at: Optional[datetime] = None
    tempo: Optional[str] = None
    notes: Optional[str] = None

    @field_validator("tempo")
    @classmethod
    def validate_tempo(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        if not value:
            return None
        if len(value) > 20:
            raise ValueError("tempo is too long")
        # Accepts common tempo formats like 3-1-1, 3-1-1-0, 3:1:X:0
        if not re.fullmatch(r"[0-9Xx](?:[-:][0-9Xx]){2,4}", value):
            raise ValueError("tempo must follow format like 3-1-1 or 3-1-1-0")
        return value.upper()


class WorkoutSetCreate(WorkoutSetBase):
    """Új szett létrehozása egy session-höz."""
    pass


class WorkoutSetUpdate(WorkoutSetBase):
    """Szett frissítése egy session-ben."""
    pass


class WorkoutSetRead(WorkoutSetBase):
    id: int
    session_id: int
    set_index: int

    model_config = ConfigDict(from_attributes=True)
