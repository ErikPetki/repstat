from datetime import date, datetime, timezone
from typing import Annotated, Optional

from pydantic import BaseModel, PlainSerializer


def _serialize_datetime_z(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


UTCDateTime = Annotated[
    datetime,
    PlainSerializer(_serialize_datetime_z, return_type=str, when_used="json"),
]


class AnalyticsBaseModel(BaseModel):
    pass


class PRItem(AnalyticsBaseModel):
    exercise_id: int
    exercise_name: Optional[str] = None
    is_strength_exercise: bool = False
    heaviest_weight: float
    heaviest_reps: int
    heaviest_at: UTCDateTime
    max_reps: int
    max_reps_weight: float
    max_reps_at: UTCDateTime
    best_volume: float
    best_volume_weight: float
    best_volume_reps: int
    best_volume_at: UTCDateTime
    best_estimated_1rm: Optional[float] = None
    best_1rm_at: Optional[UTCDateTime] = None


class PRResponse(AnalyticsBaseModel):
    items: list[PRItem]


class OneRMPoint(AnalyticsBaseModel):
    set_id: int
    timestamp: UTCDateTime
    timestamp_source: Optional[str] = None
    weight: float
    reps: int
    estimated_1rm: float


class OneRMExerciseSeries(AnalyticsBaseModel):
    exercise_id: int
    exercise_name: Optional[str] = None
    is_strength_exercise: bool = False
    points: list[OneRMPoint]


class OneRMResponse(AnalyticsBaseModel):
    days: int
    next_cursor: Optional[int] = None
    next_cursor_token: Optional[str] = None
    items: list[OneRMExerciseSeries]


class TrendResponse(AnalyticsBaseModel):
    days: int
    next_cursor: Optional[int] = None
    next_cursor_token: Optional[str] = None
    items: list[OneRMExerciseSeries]


class WeeklyVolumePerExerciseItem(AnalyticsBaseModel):
    exercise_id: int
    exercise_name: Optional[str] = None
    week_start: date
    week_end: date
    volume: float


class WeeklyVolumePerMuscleGroupItem(AnalyticsBaseModel):
    muscle_group_id: int
    muscle_group_name: Optional[str] = None
    week_start: date
    week_end: date
    volume: float


class WeeklyVolumeResponse(AnalyticsBaseModel):
    weekly_volume_per_exercise: list[WeeklyVolumePerExerciseItem]
    weekly_volume_per_muscle_group: list[WeeklyVolumePerMuscleGroupItem]


class VolumeMG(AnalyticsBaseModel):
    muscle_group: Optional[str] = None
    sets: int
    volume: float


class VolumeItem(AnalyticsBaseModel):
    days: int
    total_sets: int
    total_volume: float
    by_muscle_group: list[VolumeMG]


class VolumeResponse(AnalyticsBaseModel):
    days: int
    total_sets: int
    total_volume: float
    by_muscle_group: list[VolumeMG]
