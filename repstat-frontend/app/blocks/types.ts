export interface BlockExercise {
  id: number;
  exercise_id: number;
  order_index: number;
  target_sets: number | null;
  target_reps: number | null;
  exercise?: {
    id: number;
    name: string;
    muscle_group_id: number;
  };
}

export interface WorkoutBlock {
  id: number;
  name: string;
  description: string | null;
  exercises: BlockExercise[];
}

export interface WorkoutBlockCreate {
  name: string;
  description: string | null;
  exercises: {
    exercise_id: number;
    order_index: number;
    target_sets: number | null;
    target_reps: number | null;
  }[];
}
