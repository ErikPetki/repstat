"use client";

import { useMemo, useState } from "react";
import type { WeeklyVolumeResponse } from "@/lib/analytics/types";

interface WeeklyVolumeSectionProps {
  data: WeeklyVolumeResponse;
  exerciseMuscleGroupById: Record<number, number>;
}

export function WeeklyVolumeSection({ data, exerciseMuscleGroupById }: WeeklyVolumeSectionProps) {
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<number | null>(null);

  const aggregatedMuscles = useMemo(() => {
    const map = new Map<number, { id: number; name: string; volume: number }>();
    data.weekly_volume_per_muscle_group.forEach(row => {
        if (!map.has(row.muscle_group_id)) {
            map.set(row.muscle_group_id, { 
                id: row.muscle_group_id, 
                name: row.muscle_group_name ?? "Ismeretlen", 
                volume: 0 
            });
        }
        map.get(row.muscle_group_id)!.volume += row.volume;
    });
    return Array.from(map.values())
        .sort((a, b) => b.volume - a.volume);
  }, [data.weekly_volume_per_muscle_group]);

  const aggregatedExercises = useMemo(() => {
    const map = new Map<number, { id: number; name: string; volume: number }>();
    data.weekly_volume_per_exercise.forEach(row => {
        if (!map.has(row.exercise_id)) {
            map.set(row.exercise_id, { 
                id: row.exercise_id, 
                name: row.exercise_name ?? "Ismeretlen", 
                volume: 0 
            });
        }
        map.get(row.exercise_id)!.volume += row.volume;
    });
    return Array.from(map.values())
        .sort((a, b) => b.volume - a.volume);
  }, [data.weekly_volume_per_exercise]);

  const topMuscleRows = aggregatedMuscles.slice(0, 6);
  const selectedGroupName =
    aggregatedMuscles.find((row) => row.id === selectedMuscleGroupId)?.name ?? "Izomcsoport";
    
  const selectedGroupExercises = useMemo(() => {
    if (selectedMuscleGroupId === null) return [];
    return aggregatedExercises.filter((row) => exerciseMuscleGroupById[row.id] === selectedMuscleGroupId);
  }, [exerciseMuscleGroupById, selectedMuscleGroupId, aggregatedExercises]);

  return (
    <div className="space-y-3">
      {selectedMuscleGroupId === null ? (
        <div>
          {topMuscleRows.length === 0 ? (
            <p className="app-muted text-sm">Nincs heti volume adat.</p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {topMuscleRows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedMuscleGroupId(row.id)}
                  className="w-full px-2 py-4 -mx-2 flex items-center justify-between gap-3 text-left hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)] transition-colors"
                >
                  <span className="text-base font-semibold text-[var(--foreground)] truncate">
                    {row.name}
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
              className="inline-flex w-full items-center justify-between gap-3 py-1 text-left text-[var(--foreground)] group"
              aria-label="Vissza az izomcsoportokhoz"
              title="Vissza az izomcsoportokhoz"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 shrink-0 app-muted group-hover:text-[var(--foreground)] transition-colors">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                </svg>
                <span className="truncate text-xl font-black">{selectedGroupName}</span>
              </span>
              <span className="shrink-0 text-xs app-muted text-right">Összvolumen</span>
            </button>
          </div>
          {selectedGroupExercises.length === 0 ? (
            <p className="app-muted text-sm">Ehhez az izomcsoporthoz nincs gyakorlat volumen adat.</p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {selectedGroupExercises.map((row) => (
                <div key={row.id} className="w-full px-2 py-4 -mx-2 flex items-center justify-between gap-3">
                  <span className="text-base font-semibold text-[var(--foreground)] truncate">{row.name}</span>
                  <span className="text-sm font-semibold text-[var(--foreground)] whitespace-nowrap">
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
