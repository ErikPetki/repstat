"use client";

import { useMemo, useState } from "react";
import type { WeeklyVolumeResponse } from "@/lib/analytics/types";

interface WeeklyVolumeSectionProps {
  data: WeeklyVolumeResponse;
}

export function WeeklyVolumeSection({ data }: WeeklyVolumeSectionProps) {
  const [showAllMuscles, setShowAllMuscles] = useState(false);
  const [showAllExercises, setShowAllExercises] = useState(false);

  const sortedMuscles = useMemo(
    () => [...data.weekly_volume_per_muscle_group].sort((a, b) => b.volume - a.volume),
    [data.weekly_volume_per_muscle_group]
  );
  const sortedExercises = useMemo(
    () => [...data.weekly_volume_per_exercise].sort((a, b) => b.volume - a.volume),
    [data.weekly_volume_per_exercise]
  );

  const topMuscleRows = showAllMuscles ? sortedMuscles : sortedMuscles.slice(0, 6);
  const topExerciseRows = showAllExercises ? sortedExercises : sortedExercises.slice(0, 6);

  return (
    <div className="space-y-3">
      <div>
        <p className="mb-2 text-xs app-muted">Izomcsoport bontás</p>
        {topMuscleRows.length === 0 ? (
          <p className="app-muted text-sm">Nincs heti volume adat.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {topMuscleRows.map((row) => (
              <div key={`${row.muscle_group_id}-${row.week_start}`} className="py-2 flex items-center justify-between gap-3">
                <span className="text-sm text-[var(--foreground)] truncate">{row.muscle_group_name ?? "Ismeretlen"}</span>
                <span className="text-xs font-semibold text-[var(--foreground)]">
                  {Math.round(row.volume).toLocaleString("hu-HU")} kg
                </span>
              </div>
            ))}
          </div>
        )}
        {sortedMuscles.length > 6 && (
          <button
            type="button"
            onClick={() => setShowAllMuscles((prev) => !prev)}
            className="mt-2 w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)]"
          >
            {showAllMuscles ? "Kevesebb mutatása" : `További ${sortedMuscles.length - 6} sor`}
          </button>
        )}
      </div>

      <div>
        <p className="mb-2 text-xs app-muted">Top gyakorlat volume</p>
        {topExerciseRows.length === 0 ? (
          <p className="app-muted text-sm">Nincs gyakorlat volume adat.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {topExerciseRows.map((row) => (
              <div key={`${row.exercise_id}-${row.week_start}`} className="py-2 flex items-center justify-between gap-3">
                <span className="text-sm text-[var(--foreground)] truncate">{row.exercise_name ?? "Ismeretlen"}</span>
                <span className="text-xs font-semibold text-[var(--foreground)]">
                  {Math.round(row.volume).toLocaleString("hu-HU")} kg
                </span>
              </div>
            ))}
          </div>
        )}
        {sortedExercises.length > 6 && (
          <button
            type="button"
            onClick={() => setShowAllExercises((prev) => !prev)}
            className="mt-2 w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)]"
          >
            {showAllExercises ? "Kevesebb mutatása" : `További ${sortedExercises.length - 6} sor`}
          </button>
        )}
      </div>
    </div>
  );
}
