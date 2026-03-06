"use client";

import { useMemo, useState } from "react";
import type { DownsampleKey, StatsFilters, StatsRangeKey } from "@/lib/analytics/filters";
import { rangeToDays } from "@/lib/analytics/filters";

export function useStatsFilters(initialRange: StatsRangeKey = "30d") {
  const [range, setRange] = useState<StatsRangeKey>(initialRange);
  const [downsample, setDownsample] = useState<DownsampleKey>("week");
  const [exerciseId, setExerciseId] = useState<number | null>(null);

  const filters = useMemo<StatsFilters>(
    () => ({
      range,
      days: rangeToDays(range),
      downsample,
      exerciseId,
    }),
    [range, downsample, exerciseId]
  );

  function resetFilters() {
    setRange(initialRange);
    setDownsample("week");
    setExerciseId(null);
  }

  return {
    filters,
    setRange,
    setDownsample,
    setExerciseId,
    resetFilters,
  };
}
