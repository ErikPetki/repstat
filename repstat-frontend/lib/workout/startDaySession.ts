import { apiFetch } from "@/lib/api";

interface DayExerciseInput {
  exercise_id: number;
}

interface DayInput {
  id: number;
  exercises: DayExerciseInput[];
}

interface WorkoutSession {
  id: number;
}

export async function startDaySession(planId: number, day: DayInput): Promise<number> {
  const session = await apiFetch<WorkoutSession>("/workouts/sessions", {
    method: "POST",
    auth: true,
    body: { plan_id: planId, day_id: day.id },
  });

  localStorage.setItem("repstat_active_workout_session_id", String(session.id));
  localStorage.setItem("repstat_active_workout_in_progress", "1");

  // Sequenced insertion keeps order deterministic and avoids needless index races
  // when the same exercise appears multiple times in one day.
  for (const ex of day.exercises) {
    await apiFetch(`/workouts/sessions/${session.id}/sets`, {
      method: "POST",
      auth: true,
      body: {
        exercise_id: ex.exercise_id,
        weight: null,
        reps: null,
        rir: null,
      },
    });
  }

  return session.id;
}
