export interface PRItem {
  exercise_id: number;
  exercise_name: string | null;
  is_strength_exercise: boolean;
  heaviest_weight: number;
  max_reps: number;
  best_volume: number;
  best_estimated_1rm: number | null;
}

export interface PRResponse {
  items: PRItem[];
}

export interface TrendPoint {
  set_id: number;
  timestamp: string;
  timestamp_source: string | null;
  weight: number;
  reps: number;
  estimated_1rm: number;
}

export interface TrendSeries {
  exercise_id: number;
  exercise_name: string | null;
  is_strength_exercise: boolean;
  points: TrendPoint[];
}

export interface TrendResponse {
  days: number;
  next_cursor: number | null;
  next_cursor_token: string | null;
  items: TrendSeries[];
}

export type OneRMResponse = TrendResponse;

export interface WeeklyVolumeExerciseItem {
  exercise_id: number;
  exercise_name: string | null;
  week_start: string;
  week_end: string;
  volume: number;
}

export interface WeeklyVolumeMuscleItem {
  muscle_group_id: number;
  muscle_group_name: string | null;
  week_start: string;
  week_end: string;
  volume: number;
}

export interface WeeklyVolumeResponse {
  weekly_volume_per_exercise: WeeklyVolumeExerciseItem[];
  weekly_volume_per_muscle_group: WeeklyVolumeMuscleItem[];
}
