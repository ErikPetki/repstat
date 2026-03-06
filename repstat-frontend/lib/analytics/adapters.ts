import type { OneRMResponse, PRResponse, TrendResponse } from "@/lib/analytics/types";

export function adaptPRResponse(payload: PRResponse): PRResponse {
  return {
    ...payload,
    items: payload.items.map((item) => {
      if (item.is_strength_exercise) return item;
      return {
        ...item,
        // Isolation / non-strength exercises should not expose synthetic 1RM stats.
        best_estimated_1rm: null,
      };
    }),
  };
}

export function adaptTrendResponse(payload: TrendResponse): TrendResponse {
  return {
    ...payload,
    // Trend keeps all exercises; chart metric selection is handled per exercise type in UI.
    items: payload.items,
  };
}

export function adaptOneRMResponse(payload: OneRMResponse): OneRMResponse {
  return {
    ...payload,
    // Only strength exercises are eligible for 1RM chart series.
    items: payload.items.filter((series) => series.is_strength_exercise),
  };
}
