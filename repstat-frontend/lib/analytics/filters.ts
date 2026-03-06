export type StatsRangeKey = "7d" | "30d" | "90d";
export type DownsampleKey = "day" | "week";

export interface StatsFilters {
  range: StatsRangeKey;
  days: number;
  downsample: DownsampleKey;
  exerciseId: number | null;
}

export function rangeToDays(range: StatsRangeKey): number {
  if (range === "7d") return 7;
  if (range === "30d") return 30;
  return 90;
}
