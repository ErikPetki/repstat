"use client";

import { useMemo, useState } from "react";
import type { WeeklyVolumeResponse } from "@/lib/analytics/types";

interface WeeklyVolumeSectionProps {
  data: WeeklyVolumeResponse;
  exerciseMuscleGroupById: Record<number, number>;
}

export function WeeklyVolumeSection({ data, exerciseMuscleGroupById }: WeeklyVolumeSectionProps) {
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<number | null>(null);
  const sortedMuscles = useMemo(
    () => [...data.weekly_volume_per_muscle_group].sort((a, b) => b.volume - a.volume),
    [data.weekly_volume_per_muscle_group]
  );
  const sortedExercises = useMemo(
    () => [...data.weekly_volume_per_exercise].sort((a, b) => b.volume - a.volume),
    [data.weekly_volume_per_exercise]
  );

  const topMuscleRows = sortedMuscles.slice(0, 6);
  const selectedGroupName =
    sortedMuscles.find((row) => row.muscle_group_id === selectedMuscleGroupId)?.muscle_group_name ?? "Izomcsoport";
  const selectedGroupExercises = useMemo(() => {
    if (selectedMuscleGroupId === null) return [];
    return sortedExercises.filter((row) => exerciseMuscleGroupById[row.exercise_id] === selectedMuscleGroupId);
  }, [exerciseMuscleGroupById, selectedMuscleGroupId, sortedExercises]);

  return (
    <div className="space-y-3">
      {selectedMuscleGroupId === null ? (
        <div>
          <p className="mb-2 text-xs app-muted">Izomcsoport bontás</p>
          {topMuscleRows.length === 0 ? (
            <p className="app-muted text-sm">Nincs heti volume adat.</p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {topMuscleRows.map((row) => (
                <button
                  key={`${row.muscle_group_id}-${row.week_start}`}
                  type="button"
                  onClick={() => setSelectedMuscleGroupId(row.muscle_group_id)}
                  className="w-full px-2 py-5 -mx-2 flex items-center justify-between gap-3 text-left"
                >
                  <span className="text-base font-semibold text-[var(--foreground)] truncate">
                    {row.muscle_group_name ?? "Ismeretlen"}
                  </span>
                  <span className="text-sm font-semibold text-[var(--foreground)] whitespace-nowrap">
                    {Math.round(row.volume).toLocaleString("hu-HU")} kg
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div>
          <div className="mb-2">
            <button
              type="button"
              onClick={() => setSelectedMuscleGroupId(null)}
              className="inline-flex w-full items-center justify-between gap-3 py-1 text-left text-[var(--foreground)]"
              aria-label="Vissza az izomcsoportokhoz"
              title="Vissza az izomcsoportokhoz"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 shrink-0">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                </svg>
                <span className="truncate text-xl font-black">{selectedGroupName}</span>
              </span>
              <span className="shrink-0 text-xs app-muted text-right">Heti volumen</span>
            </button>
          </div>
          {selectedGroupExercises.length === 0 ? (
            <p className="app-muted text-sm">Ehhez az izomcsoporthoz nincs gyakorlat volumen adat.</p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {selectedGroupExercises.map((row) => (
                <div key={`${row.exercise_id}-${row.week_start}`} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-sm text-[var(--foreground)] truncate">{row.exercise_name ?? "Ismeretlen"}</span>
                  <span className="text-xs font-semibold text-[var(--foreground)] whitespace-nowrap">
                    {Math.round(row.volume).toLocaleString("hu-HU")} kg
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
