"use client";

interface PRCardsProps {
  trackedExercises: number;
  strongest1RM: number;
  peakMaxReps: number;
  peakVolume: number;
  totalWeeklyExerciseVolume: number;
  activeMuscleGroups: number;
  nonStrengthMode?: boolean;
  loading?: boolean;
}

export function PRCards({
  trackedExercises,
  strongest1RM,
  peakMaxReps,
  peakVolume,
  totalWeeklyExerciseVolume,
  activeMuscleGroups,
  nonStrengthMode = false,
  loading = false,
}: PRCardsProps) {
  if (loading) {
    return (
      <section className="grid grid-cols-2 gap-3 animate-pulse">
        {Array.from({ length: nonStrengthMode ? 2 : 4 }).map((_, index) => (
          <div
            key={index}
            className="h-20 rounded-xl border border-[var(--border)] bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]"
          />
        ))}
      </section>
    );
  }

  if (nonStrengthMode) {
    return (
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-[var(--border)] p-3">
          <p className="text-xs app-muted">Max ismétlés</p>
          <p className="text-xl font-semibold text-[var(--foreground)]">{peakMaxReps}</p>
        </div>
        <div className="rounded-xl border border-[var(--border)] p-3">
          <p className="text-xs app-muted">Legjobb volume</p>
          <p className="text-xl font-semibold text-[var(--foreground)]">
            {Math.round(peakVolume).toLocaleString("hu-HU")} kg
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="grid grid-cols-2 gap-3">
      <div className="rounded-xl border border-[var(--border)] p-3">
        <p className="text-xs app-muted">Követett gyakorlatok</p>
        <p className="text-xl font-semibold text-[var(--foreground)]">{trackedExercises}</p>
      </div>
      <div className="rounded-xl border border-[var(--border)] p-3">
        <p className="text-xs app-muted">Legjobb becsült 1RM</p>
        <p className="text-xl font-semibold text-[var(--foreground)]">
          {Math.round(strongest1RM).toLocaleString("hu-HU")} kg
        </p>
      </div>
      <div className="rounded-xl border border-[var(--border)] p-3">
        <p className="text-xs app-muted">Összesített heti volume</p>
        <p className="text-xl font-semibold text-[var(--foreground)]">
          {Math.round(totalWeeklyExerciseVolume).toLocaleString("hu-HU")} kg
        </p>
      </div>
      <div className="rounded-xl border border-[var(--border)] p-3">
        <p className="text-xs app-muted">Aktív izomcsoportok</p>
        <p className="text-xl font-semibold text-[var(--foreground)]">{activeMuscleGroups}</p>
      </div>
    </section>
  );
}
