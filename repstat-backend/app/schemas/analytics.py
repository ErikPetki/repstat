from datetime import date, datetime
from pydantic import BaseModel
from typing import List, Optional


class TopSetHistoryItem(BaseModel):
    date: date
    weight: float
    reps: int
    rir: Optional[int] = None


class RepMaxItem(BaseModel):
    reps: int
    weight: float


class SetsPerMuscleGroupItem(BaseModel):
    muscle_group: str
    set_count: int
    strength_set_count: int = 0
    isolation_set_count: int = 0
    session_count: int = 0


class PRItem(BaseModel):
    exercise_id: int
    exercise_name: Optional[str] = None
    is_strength_exercise: bool = False
    heaviest_weight: Optional[float] = None
    max_reps: Optional[int] = None
    best_volume: Optional[float] = None
    best_estimated_1rm: Optional[float] = None


class PRResponse(BaseModel):
    items: List[PRItem]


class Point(BaseModel):
    set_id: int
    timestamp: datetime
    timestamp_source: Optional[str] = None
    weight: float
    reps: int
    estimated_1rm: Optional[float] = None


class OneRMItem(BaseModel):
    exercise_id: int
    exercise_name: Optional[str] = None
    points: List[Point]


class OneRMResponse(BaseModel):
    days: int
    next_cursor: Optional[int] = None
    next_cursor_token: Optional[str] = None
    items: List[OneRMItem]


class TrendItem(BaseModel):
    exercise_id: int
    exercise_name: Optional[str] = None
    is_strength_exercise: bool
    points: List[Point]


class TrendResponse(BaseModel):
    days: int
    next_cursor: Optional[int] = None
    next_cursor_token: Optional[str] = None
    items: List[TrendItem]


class VolumeItem(BaseModel):
    exercise_id: int
    exercise_name: str
    week_start: date
    week_end: date
    volume: float


class MuscleGroupVolumeItem(BaseModel):
    muscle_group_id: int
    muscle_group_name: Optional[str] = None
    week_start: date
    week_end: date
    volume: float


class WeeklyVolumeResponse(BaseModel):
    weekly_volume_per_exercise: List[VolumeItem]
    weekly_volume_per_muscle_group: List[MuscleGroupVolumeItem]


class VolumeResponse(BaseModel):
    date: date
    volume: float


class HighestVolumeSession(BaseModel):
    date: date
    volume: float
    set_count: int


class LastWorkoutSummary(BaseModel):
    id: int
    session_date: date
    plan_name: Optional[str] = None
    day_name: Optional[str] = None
    volume: float
    pr_count: int
    exercise_count: int
    next_plan_id: Optional[int] = None
    next_day_id: Optional[int] = None
    next_day_name: Optional[str] = None


class DashboardStats(BaseModel):
    current_streak_weeks: int
    weekly_volume: float
    weekly_pr_count: int
    weekly_workout_count: int


class LastPerformanceItem(BaseModel):
    exercise_id: int
    set_id: int
    session_id: int
    session_date: datetime
    weight: Optional[float] = None
    reps: Optional[int] = None
    rir: Optional[int] = None
