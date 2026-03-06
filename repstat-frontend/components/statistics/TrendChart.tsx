"use client";

import { useMemo, useState } from "react";

interface TrendRow {
  exerciseId: number;
  exerciseName: string;
  isStrengthExercise: boolean;
  metricLabel: "1RM" | "Volume";
  latest: number;
  previous: number | null;
  delta: number | null;
}

interface TrendChartProps {
  rows: TrendRow[];
}

function formatSignedNumber(value: number | null, unit: string): string {
  if (value === null) return "nincs előzmény";
  const rounded = Math.round(value * 10) / 10;
  return `${rounded >= 0 ? "+" : ""}${rounded.toLocaleString("hu-HU")} ${unit}`;
}

export function TrendChart({ rows }: TrendChartProps) {
  const [showAllStrength, setShowAllStrength] = useState(false);
  const [showNonStrength, setShowNonStrength] = useState(false);
  const [showAllNonStrength, setShowAllNonStrength] = useState(false);
  const strengthRows = useMemo(() => rows.filter((row) => row.isStrengthExercise), [rows]);
  const nonStrengthRows = useMemo(() => rows.filter((row) => !row.isStrengthExercise), [rows]);
  const visibleStrengthRows = useMemo(
    () => (showAllStrength ? strengthRows : strengthRows.slice(0, 5)),
    [showAllStrength, strengthRows]
  );
  const visibleNonStrengthRows = useMemo(
    () => (showAllNonStrength ? nonStrengthRows : nonStrengthRows.slice(0, 5)),
    [showAllNonStrength, nonStrengthRows]
  );
  const maxValue = Math.max(
    1,
    ...[...visibleStrengthRows, ...(showNonStrength ? visibleNonStrengthRows : [])].map((row) => row.latest)
  );

  const renderRows = (items: TrendRow[]) =>
    items.map((row) => {
      const width = Math.max(8, Math.round((row.latest / maxValue) * 100));
      const unit = row.isStrengthExercise ? "kg" : "kg volume";
      return (
        <div key={row.exerciseId} className="space-y-2 py-2">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--foreground)] truncate">{row.exerciseName}</p>
              <p className="text-[11px] app-muted">{row.metricLabel} trend</p>
            </div>
            <p className="text-sm font-semibold text-[var(--foreground)] whitespace-nowrap">
              {Math.round(row.latest).toLocaleString("hu-HU")} {unit}
            </p>
          </div>
          <div className="h-2 rounded-full bg-[color:color-mix(in_oklab,var(--surface-strong)_80%,transparent)] overflow-hidden">
            <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${width}%` }} />
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="app-muted">
              Előző: {row.previous === null ? "nincs" : `${Math.round(row.previous).toLocaleString("hu-HU")} ${unit}`}
            </span>
            <span
              className={`${
                (row.delta ?? 0) > 0 ? "text-emerald-400" : (row.delta ?? 0) < 0 ? "text-red-400" : "app-muted"
              }`}
            >
              {formatSignedNumber(row.delta, unit)}
            </span>
          </div>
        </div>
      );
    });

  return (
    <div className="space-y-3">
      {renderRows(visibleStrengthRows)}
      {strengthRows.length > 5 && (
        <button
          type="button"
          onClick={() => setShowAllStrength((prev) => !prev)}
          className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)]"
        >
          {showAllStrength ? "Kevesebb mutatása" : `További ${strengthRows.length - 5} erő trend`}
        </button>
      )}
      {nonStrengthRows.length > 0 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowNonStrength((prev) => !prev)}
            className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)]"
          >
            {showNonStrength
              ? "Nem erőgyakorlat trendek elrejtése"
              : `Nem erőgyakorlat trendek (${nonStrengthRows.length})`}
          </button>
          {showNonStrength && (
            <div className="space-y-3">
              {renderRows(visibleNonStrengthRows)}
              {nonStrengthRows.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllNonStrength((prev) => !prev)}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)]"
                >
                  {showAllNonStrength
                    ? "Kevesebb mutatása"
                    : `További ${nonStrengthRows.length - 5} nem erő trend`}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
