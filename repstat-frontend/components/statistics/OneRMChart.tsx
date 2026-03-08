"use client";

import type { OneRMResponse } from "@/lib/analytics/types";

interface OneRMChartProps {
  data: OneRMResponse;
  showLabels?: boolean;
  className?: string;
}

export function OneRMChart({ data, showLabels = true, className = "h-24" }: OneRMChartProps) {
  const firstSeries = data.items[0];
  const points = firstSeries ? [...firstSeries.points].slice(-8) : [];
  const maxValue = Math.max(1, ...points.map((p) => p.estimated_1rm));

  if (!firstSeries || points.length === 0) {
    return <p className="app-muted text-sm">Nincs 1RM idősor adat.</p>;
  }

  return (
    <div className="space-y-3 h-full flex flex-col">
      {showLabels && (
        <p className="text-xs app-muted">
          Gyakorlat: <span className="text-[var(--foreground)]">{firstSeries.exercise_name ?? `#${firstSeries.exercise_id}`}</span>
        </p>
      )}
      <div className={`grid grid-cols-8 gap-1.5 items-end ${className}`}>
        {points.map((point) => {
          const height = Math.max(10, Math.round((point.estimated_1rm / maxValue) * 100));
          return (
            <div
              key={point.timestamp.toString()}
              className="rounded-md bg-[var(--accent)]/80"
              style={{ height: `${height}%` }}
              title={`${Math.round(point.estimated_1rm)} kg • ${new Date(point.timestamp).toLocaleDateString("hu-HU")} • source: ${point.timestamp_source ?? "unknown"}`}
            />
          );
        })}
      </div>
      {showLabels && (
        <p className="text-xs app-muted">Utolsó {points.length} pont (downsampled).</p>
      )}
    </div>
  );
}
