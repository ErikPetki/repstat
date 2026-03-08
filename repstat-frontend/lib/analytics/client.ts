// repstat-frontend/lib/analytics/client.ts

import { apiFetch } from "@/lib/api";
import { OneRMResponse, PRResponse, TrendResponse, WeeklyVolumeResponse } from "./types";

export async function fetchPR(params: { days: number; exerciseId?: number | null }): Promise<PRResponse> {
  const searchParams = new URLSearchParams({ days: params.days.toString() });
  if (params.exerciseId) {
    searchParams.append("exercise_id", params.exerciseId.toString());
  }
  return apiFetch<PRResponse>(`/analytics/pr?${searchParams.toString()}`, { auth: true });
}

export async function fetchWeeklyVolume(params: { days: number; exerciseId?: number | null }): Promise<WeeklyVolumeResponse> {
  const searchParams = new URLSearchParams({ days: params.days.toString() });
  if (params.exerciseId) {
    searchParams.append("exercise_id", params.exerciseId.toString());
  }
  return apiFetch<WeeklyVolumeResponse>(`/analytics/weekly-volume?${searchParams.toString()}`, { auth: true });
}

export async function fetchTrend(params: {
  days: number;
  exerciseId?: number | null;
  downsample?: "auto" | boolean;
  pointsLimit?: number;
  limit?: number;
  cursorToken?: string | null;
}): Promise<TrendResponse> {
  const searchParams = new URLSearchParams({ days: params.days.toString() });
  if (params.exerciseId) searchParams.append("exercise_id", params.exerciseId.toString());
  if (params.downsample) searchParams.append("downsample", String(params.downsample));
  if (params.pointsLimit) searchParams.append("points_limit", params.pointsLimit.toString());
  if (params.limit) searchParams.append("limit", params.limit.toString());
  if (params.cursorToken) searchParams.append("cursor", params.cursorToken);

  return apiFetch<TrendResponse>(`/analytics/trend?${searchParams.toString()}`, { auth: true });
}

export async function fetchOneRM(params: {
  days: number;
  exerciseId: number;
  downsample?: "auto" | boolean;
  pointsLimit?: number;
  limit?: number;
}): Promise<OneRMResponse> {
  const searchParams = new URLSearchParams({
    days: params.days.toString(),
    exercise_id: params.exerciseId.toString(),
  });
  if (params.downsample) searchParams.append("downsample", String(params.downsample));
  if (params.pointsLimit) searchParams.append("points_limit", params.pointsLimit.toString());
  if (params.limit) searchParams.append("limit", params.limit.toString());

  return apiFetch<OneRMResponse>(`/analytics/1rm?${searchParams.toString()}`, { auth: true });
}

