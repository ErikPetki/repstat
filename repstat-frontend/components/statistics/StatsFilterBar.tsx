"use client";

import type { StatsRangeKey } from "@/lib/analytics/filters";

interface StatsFilterBarProps {
  variant?: "panel" | "header";
  range: StatsRangeKey;
  exerciseId: number | null;
  exercises: Array<{ id: number; name: string }>;
  onRangeChange: (range: StatsRangeKey) => void;
  onExerciseChange: (exerciseId: number | null) => void;
  onReset: () => void;
}

export function StatsFilterBar({
  variant = "panel",
  range,
  exerciseId,
  exercises,
  onRangeChange,
  onExerciseChange,
  onReset,
}: StatsFilterBarProps) {
  const isHeaderVariant = variant === "header";

  return (
    <section
      className={
        isHeaderVariant
          ? "space-y-2"
          : "space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]/95 p-3 backdrop-blur-sm"
      }
    >
      {!isHeaderVariant && <div className="app-section-label">Időszak</div>}

      <div className="mx-auto w-full max-w-[460px]">
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border)] p-1">
        {[
          { key: "7d", label: "7 nap" },
          { key: "30d", label: "30 nap" },
          { key: "90d", label: "90 nap" },
        ].map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => onRangeChange(option.key as StatsRangeKey)}
            className={`h-10 rounded-lg text-sm font-semibold transition-colors ${
              range === option.key
                ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)]"
                : "app-muted hover:text-[var(--foreground)]"
            }`}
          >
            {option.label}
          </button>
        ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <select
          value={exerciseId ?? "all"}
          onChange={(event) => {
            const value = event.target.value;
            onExerciseChange(value === "all" ? null : Number(value));
          }}
          className={`app-input !w-auto min-w-0 flex-1 !px-2 text-xs ${
            isHeaderVariant ? "!py-1 h-8 text-[11px]" : "!py-1.5"
          }`}
        >
          <option value="all">Minden gyakorlat</option>
          {exercises.map((exercise) => (
            <option key={exercise.id} value={exercise.id}>
              {exercise.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onReset}
          className={`rounded-lg border border-[var(--border)] font-semibold text-[var(--foreground)] ${
            isHeaderVariant ? "px-2 py-1 h-8 text-[11px]" : "px-2.5 py-1.5 text-xs"
          }`}
        >
          Reset
        </button>
      </div>
    </section>
  );
}
