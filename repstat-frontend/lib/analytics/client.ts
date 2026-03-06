import { apiFetch } from "@/lib/api";
import type { OneRMResponse, PRResponse, TrendResponse, WeeklyVolumeResponse } from "@/lib/analytics/types";
import type { DownsampleKey } from "@/lib/analytics/filters";
import { adaptOneRMResponse, adaptPRResponse, adaptTrendResponse } from "@/lib/analytics/adapters";

interface AnalyticsQuery {
  days: number;
  exerciseId?: number | null;
}

function toQueryString(params: Record<string, string | number | null | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === null || value === undefined) return;
    search.set(key, String(value));
  });
  return search.toString();
}

export async function fetchPR(query: AnalyticsQuery): Promise<PRResponse> {
  const qs = toQueryString({
    days: query.days,
    exercise_id: query.exerciseId ?? null,
  });
  const payload = await apiFetch<PRResponse>(`/analytics/pr?${qs}`, { auth: true, cache: "no-store" });
  return adaptPRResponse(payload);
}

interface TrendQuery extends AnalyticsQuery {
  downsample?: DownsampleKey;
  pointsLimit?: number;
  cursorToken?: string | null;
  limit?: number;
}

export async function fetchTrend(query: TrendQuery): Promise<TrendResponse> {
  const qs = toQueryString({
    days: query.days,
    exercise_id: query.exerciseId ?? null,
    downsample: query.downsample ?? "week",
    points_limit: query.pointsLimit ?? 24,
    cursor_token: query.cursorToken ?? null,
    limit: query.limit ?? null,
  });
  const payload = await apiFetch<TrendResponse>(`/analytics/trend?${qs}`, { auth: true, cache: "no-store" });
  return adaptTrendResponse(payload);
}

export async function fetchOneRM(query: TrendQuery): Promise<OneRMResponse> {
  const qs = toQueryString({
    days: query.days,
    exercise_id: query.exerciseId ?? null,
    downsample: query.downsample ?? "week",
    points_limit: query.pointsLimit ?? 24,
    cursor_token: query.cursorToken ?? null,
    limit: query.limit ?? null,
  });
  const payload = await apiFetch<OneRMResponse>(`/analytics/1rm?${qs}`, { auth: true, cache: "no-store" });
  return adaptOneRMResponse(payload);
}

export async function fetchWeeklyVolume(query: AnalyticsQuery): Promise<WeeklyVolumeResponse> {
  const qs = toQueryString({
    days: query.days,
    exercise_id: query.exerciseId ?? null,
  });
  return apiFetch<WeeklyVolumeResponse>(`/analytics/weekly-volume?${qs}`, {
    auth: true,
    cache: "no-store",
  });
}
