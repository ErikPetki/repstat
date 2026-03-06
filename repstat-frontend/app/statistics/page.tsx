"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { fetchOneRM, fetchPR, fetchTrend, fetchWeeklyVolume } from "@/lib/analytics/client";
import type { OneRMResponse, PRResponse, TrendResponse, WeeklyVolumeResponse } from "@/lib/analytics/types";
import { StatsFilterBar } from "@/components/statistics/StatsFilterBar";
import { useStatsFilters } from "@/lib/analytics/useStatsFilters";
import { AnalyticsListPanel } from "@/components/statistics/AnalyticsListPanel";
import { TrendChart } from "@/components/statistics/TrendChart";
import { WeeklyVolumeSection } from "@/components/statistics/WeeklyVolumeSection";
import { OneRMChart } from "@/components/statistics/OneRMChart";
import { apiFetch } from "@/lib/api";

interface TrendRow {
  exerciseId: number;
  exerciseName: string;
  isStrengthExercise: boolean;
  metricLabel: "1RM" | "Volume";
  latest: number;
  previous: number | null;
  delta: number | null;
}

type StatsTabKey = "overview" | "strength" | "volume";

export default function StatisticsPage() {
  const { filters, setRange, setExerciseId, resetFilters } = useStatsFilters("30d");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [trendLoadingMore, setTrendLoadingMore] = useState(false);
  const [oneRMLoadingMore, setOneRMLoadingMore] = useState(false);
  const [trendLoadError, setTrendLoadError] = useState<string | null>(null);
  const [oneRMLoadError, setOneRMLoadError] = useState<string | null>(null);
  const [exerciseOptions, setExerciseOptions] = useState<
    Array<{ id: number; name: string; is_strength_exercise: boolean; muscle_group_id: number }>
  >([]);
  const [showAllPR, setShowAllPR] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [oneRMPanelCollapsed, setOneRMPanelCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<StatsTabKey>("overview");

  const [prData, setPrData] = useState<PRResponse>({ items: [] });
  const [trendData, setTrendData] = useState<TrendResponse>({
    days: 30,
    next_cursor: null,
    next_cursor_token: null,
    items: [],
  });
  const [weeklyVolumeData, setWeeklyVolumeData] = useState<WeeklyVolumeResponse>({
    weekly_volume_per_exercise: [],
    weekly_volume_per_muscle_group: [],
  });
  const [oneRMData, setOneRMData] = useState<OneRMResponse>({
    days: 30,
    next_cursor: null,
    next_cursor_token: null,
    items: [],
  });

  const days = filters.days;

  useEffect(() => {
    let isMounted = true;

    async function loadStatistics() {
      try {
        setLoading(true);
        setError(null);
        setTrendLoadError(null);
        setOneRMLoadError(null);

        const [pr, trend, weeklyVolume, oneRM, exercises] = await Promise.all([
          fetchPR({ days, exerciseId: filters.exerciseId }),
          fetchTrend({
            days,
            exerciseId: filters.exerciseId,
            downsample: filters.downsample,
            pointsLimit: 24,
            limit: 4,
          }),
          fetchWeeklyVolume({ days, exerciseId: filters.exerciseId }),
          fetchOneRM({
            days,
            exerciseId: filters.exerciseId,
            downsample: filters.downsample,
            pointsLimit: 24,
            limit: 4,
          }),
          apiFetch<Array<{ id: number; name: string; is_strength_exercise: boolean; muscle_group_id: number }>>(
            "/exercises",
            {
            auth: true,
            cache: "no-store",
            }
          ),
        ]);

        if (!isMounted) return;
        setPrData(pr);
        setTrendData(trend);
        setWeeklyVolumeData(weeklyVolume);
        setOneRMData(oneRM);
        setExerciseOptions(exercises);
      } catch (loadError) {
        console.error(loadError);
        if (!isMounted) return;
        setError("Nem sikerült betölteni a statisztikai adatokat.");
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadStatistics();
    return () => {
      isMounted = false;
    };
  }, [days, filters.downsample, filters.exerciseId, reloadToken]);

  const summary = useMemo(() => {
    const strongest1RM = Math.max(0, ...prData.items.map((item) => item.best_estimated_1rm ?? 0));
    const peakMaxReps = Math.max(0, ...prData.items.map((item) => item.max_reps ?? 0));
    const peakVolume = Math.max(0, ...prData.items.map((item) => item.best_volume ?? 0));
    const totalWeeklyExerciseVolume = weeklyVolumeData.weekly_volume_per_exercise.reduce(
      (sum, row) => sum + row.volume,
      0
    );
    const activeMuscleGroups = new Set(
      weeklyVolumeData.weekly_volume_per_muscle_group.map((row) => row.muscle_group_id)
    ).size;

    return {
      trackedExercises: prData.items.length,
      strongest1RM,
      peakMaxReps,
      peakVolume,
      totalWeeklyExerciseVolume,
      activeMuscleGroups,
    };
  }, [prData.items, weeklyVolumeData]);

  const trendRows = useMemo<TrendRow[]>(() => {
    return trendData.items
      .map((series) => {
        const points = [...series.points].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
        if (points.length === 0) return null;
        const latest = points[points.length - 1];
        const previous = points.length > 1 ? points[points.length - 2] : null;
        const isStrengthExercise = series.is_strength_exercise;
        const latestMetric = isStrengthExercise ? latest.estimated_1rm : latest.weight * latest.reps;
        const previousMetric = previous
          ? isStrengthExercise
            ? previous.estimated_1rm
            : previous.weight * previous.reps
          : null;
        return {
          exerciseId: series.exercise_id,
          exerciseName: series.exercise_name ?? `Gyakorlat #${series.exercise_id}`,
          isStrengthExercise,
          metricLabel: isStrengthExercise ? "1RM" : "Volume",
          latest: latestMetric,
          previous: previousMetric,
          delta: previousMetric !== null ? latestMetric - previousMetric : null,
        };
      })
      .filter((row): row is TrendRow => row !== null)
      .sort((a, b) => b.latest - a.latest)
      .slice(0, 8);
  }, [trendData.items]);

  const sortedPRRows = useMemo(
    () => [...prData.items].sort((a, b) => (b.best_estimated_1rm ?? 0) - (a.best_estimated_1rm ?? 0)),
    [prData.items]
  );
  const topPRRows = useMemo(
    () => (showAllPR ? sortedPRRows : sortedPRRows.slice(0, 6)),
    [showAllPR, sortedPRRows]
  );

  const selectedExercise = useMemo(
    () => exerciseOptions.find((exercise) => exercise.id === filters.exerciseId) ?? null,
    [exerciseOptions, filters.exerciseId]
  );
  const selectedExerciseIsNonStrength = Boolean(
    filters.exerciseId !== null && selectedExercise && !selectedExercise.is_strength_exercise
  );
  const strengthTrendRows = useMemo(
    () => trendRows.filter((row) => row.isStrengthExercise),
    [trendRows]
  );
  const focusRows = useMemo(() => sortedPRRows.slice(0, 3), [sortedPRRows]);
  const averageStrengthDelta = useMemo(() => {
    const deltas = strengthTrendRows
      .map((row) => row.delta)
      .filter((delta): delta is number => delta !== null);
    if (deltas.length === 0) return null;
    return deltas.reduce((sum, value) => sum + value, 0) / deltas.length;
  }, [strengthTrendRows]);

  function handleGlobalRetry() {
    setReloadToken((prev) => prev + 1);
  }

  function mergeSeries<T extends { exercise_id: number }>(prev: T[], next: T[]): T[] {
    const byId = new Map<number, T>();
    prev.forEach((item) => byId.set(item.exercise_id, item));
    next.forEach((item) => byId.set(item.exercise_id, item));
    return Array.from(byId.values());
  }

  async function handleTrendLoadMore() {
    if (!trendData.next_cursor_token || trendLoadingMore) return;
    try {
      setTrendLoadingMore(true);
      setTrendLoadError(null);
      const next = await fetchTrend({
        days,
        exerciseId: filters.exerciseId,
        downsample: filters.downsample,
        pointsLimit: 24,
        limit: 4,
        cursorToken: trendData.next_cursor_token,
      });
      setTrendData((prev) => ({
        ...next,
        items: mergeSeries(prev.items, next.items),
      }));
    } catch (loadError) {
      console.error(loadError);
      setTrendLoadError("Nem sikerült további trend adatot betölteni.");
    } finally {
      setTrendLoadingMore(false);
    }
  }

  async function handleOneRMLoadMore() {
    if (!oneRMData.next_cursor_token || oneRMLoadingMore) return;
    try {
      setOneRMLoadingMore(true);
      setOneRMLoadError(null);
      const next = await fetchOneRM({
        days,
        exerciseId: filters.exerciseId,
        downsample: filters.downsample,
        pointsLimit: 24,
        limit: 4,
        cursorToken: oneRMData.next_cursor_token,
      });
      setOneRMData((prev) => ({
        ...next,
        items: mergeSeries(prev.items, next.items),
      }));
    } catch (loadError) {
      console.error(loadError);
      setOneRMLoadError("Nem sikerült további 1RM adatot betölteni.");
    } finally {
      setOneRMLoadingMore(false);
    }
  }

  const sharedFilterBarProps = {
    range: filters.range,
    exerciseId: filters.exerciseId,
    exercises: exerciseOptions,
    onRangeChange: setRange,
    onExerciseChange: setExerciseId,
    onReset: resetFilters,
  } as const;
  const exerciseMuscleGroupById = useMemo(
    () =>
      exerciseOptions.reduce<Record<number, number>>((acc, item) => {
        acc[item.id] = item.muscle_group_id;
        return acc;
      }, {}),
    [exerciseOptions]
  );

  return (
    <AppShell
      title="Statisztika"
      mobileHeaderPushBehavior="top-only"
      headerActions={
        <div className="hidden md:block w-full max-w-[560px]">
          <StatsFilterBar {...sharedFilterBarProps} variant="header" />
        </div>
      }
      mobileHeaderActions={
        <button
          type="button"
          aria-label="Szűrők"
          aria-expanded={mobileFiltersOpen}
          onClick={() => setMobileFiltersOpen((prev) => !prev)}
          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] transition-colors ${
            mobileFiltersOpen
              ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)]"
              : "text-[var(--foreground)]"
          }`}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.8}
            stroke="currentColor"
            className="h-5 w-5"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 5.25h18m-14.25 6h10.5m-7.5 6h4.5" />
          </svg>
        </button>
      }
      mobileHeaderContent={mobileFiltersOpen ? <StatsFilterBar {...sharedFilterBarProps} variant="header" /> : null}
    >
      <div className="space-y-6">
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border)] p-1">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`rounded-lg px-2 py-2 text-xs font-semibold ${
              activeTab === "overview"
                ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)]"
                : "text-[var(--foreground)]"
            }`}
          >
            Áttekintés
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("strength")}
            className={`rounded-lg px-2 py-2 text-xs font-semibold ${
              activeTab === "strength"
                ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)]"
                : "text-[var(--foreground)]"
            }`}
          >
            Erő
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("volume")}
            className={`rounded-lg px-2 py-2 text-xs font-semibold ${
              activeTab === "volume"
                ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)]"
                : "text-[var(--foreground)]"
            }`}
          >
            Volumen
          </button>
        </div>

        {activeTab === "overview" && (
          <>
            <section className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--border)] p-3">
                <p className="text-xs app-muted">Heti össz-volume</p>
                <p className="text-lg font-semibold text-[var(--foreground)]">
                  {Math.round(summary.totalWeeklyExerciseVolume).toLocaleString("hu-HU")} kg
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] p-3">
                <p className="text-xs app-muted">Erő trend átlag</p>
                <p
                  className={`text-lg font-semibold ${
                    (averageStrengthDelta ?? 0) > 0
                      ? "text-emerald-400"
                      : (averageStrengthDelta ?? 0) < 0
                      ? "text-red-400"
                      : "text-[var(--foreground)]"
                  }`}
                >
                  {averageStrengthDelta === null
                    ? "n/a"
                    : `${averageStrengthDelta >= 0 ? "+" : ""}${averageStrengthDelta.toFixed(1)} kg`}
                </p>
              </div>
            </section>

            <p className="text-xs app-muted">
              Követett gyakorlatok: {summary.trackedExercises} • Aktív izomcsoportok: {summary.activeMuscleGroups} •
              Legjobb becsült 1RM: {Math.round(summary.strongest1RM).toLocaleString("hu-HU")} kg
            </p>

            <AnalyticsListPanel
              title="Fókusz gyakorlatok"
              emptyMessage="Nincs adat a kiválasztott időszakban."
              hasItems={focusRows.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
              emptyActionLabel="Szűrők alaphelyzetbe"
              onEmptyAction={resetFilters}
            >
              <div className="space-y-3">
                <div className="divide-y divide-[var(--border)]">
                  {focusRows.map((row) => (
                    <div
                      key={row.exercise_id}
                      className={`py-3 flex items-center gap-3 ${
                        row.is_strength_exercise ? "justify-between" : "justify-start"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--foreground)] truncate">
                          {row.exercise_name ?? `Gyakorlat #${row.exercise_id}`}
                        </p>
                        <p className="text-xs app-muted">
                          {row.is_strength_exercise ? `Max súly: ${row.heaviest_weight} kg • ` : ""}
                          Max ismétlés: {row.max_reps} • Max volume:{" "}
                          {Math.round(row.best_volume).toLocaleString("hu-HU")} kg
                        </p>
                      </div>
                      {row.is_strength_exercise && row.best_estimated_1rm !== null && (
                        <p className="text-sm font-semibold text-[var(--foreground)] whitespace-nowrap">
                          {Math.round(row.best_estimated_1rm).toLocaleString("hu-HU")} kg
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </AnalyticsListPanel>

            <AnalyticsListPanel
              title="Fő trend"
              emptyMessage="Nincs trend adat a kiválasztott időszakban."
              hasItems={trendRows.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
              emptyActionLabel="Szűrők alaphelyzetbe"
              onEmptyAction={resetFilters}
            >
              <div className="space-y-3">
                <TrendChart rows={trendRows} />
                {trendLoadError && <p className="text-xs text-red-400">{trendLoadError}</p>}
                {trendData.next_cursor_token && (
                  <button
                    type="button"
                    onClick={handleTrendLoadMore}
                    disabled={trendLoadingMore}
                    className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)] disabled:opacity-50"
                  >
                    {trendLoadingMore ? "Betöltés..." : "További trendek betöltése"}
                  </button>
                )}
              </div>
            </AnalyticsListPanel>
          </>
        )}

        {activeTab === "strength" && (
          <>
            <AnalyticsListPanel
              title="PR összefoglaló"
              showTopBorder={false}
              emptyMessage="Nincs adat a kiválasztott időszakban."
              hasItems={topPRRows.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
              emptyActionLabel="Szűrők alaphelyzetbe"
              onEmptyAction={resetFilters}
            >
              <div className="space-y-3">
                <div className="divide-y divide-[var(--border)]">
                  {topPRRows.map((row) => (
                    <div
                      key={row.exercise_id}
                      className={`py-3 flex items-center gap-3 ${
                        row.is_strength_exercise ? "justify-between" : "justify-start"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--foreground)] truncate">
                          {row.exercise_name ?? `Gyakorlat #${row.exercise_id}`}
                        </p>
                        <p className="text-xs app-muted">
                          {row.is_strength_exercise ? `Max súly: ${row.heaviest_weight} kg • ` : ""}
                          Max ismétlés: {row.max_reps} • Max volume:{" "}
                          {Math.round(row.best_volume).toLocaleString("hu-HU")} kg
                        </p>
                      </div>
                      {row.is_strength_exercise && row.best_estimated_1rm !== null && (
                        <p className="text-sm font-semibold text-[var(--foreground)] whitespace-nowrap">
                          {Math.round(row.best_estimated_1rm).toLocaleString("hu-HU")} kg
                        </p>
                      )}
                    </div>
                  ))}
                </div>
                {sortedPRRows.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPR((prev) => !prev)}
                    className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)]"
                  >
                    {showAllPR ? "Kevesebb mutatása" : `További ${sortedPRRows.length - 6} sor`}
                  </button>
                )}
              </div>
            </AnalyticsListPanel>

            <AnalyticsListPanel
              title="1RM idősor"
              showTopBorder={false}
              emptyMessage={
                selectedExerciseIsNonStrength
                  ? "Nincs 1RM statisztika ehhez a gyakorlathoz."
                  : "Még nincs elegendő adat 1RM statisztikához."
              }
              hasItems={!selectedExerciseIsNonStrength && oneRMData.items.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
              emptyActionLabel="Szűrők alaphelyzetbe"
              onEmptyAction={resetFilters}
            >
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setOneRMPanelCollapsed((prev) => !prev)}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)]"
                >
                  {oneRMPanelCollapsed ? "1RM panel kibontása" : "1RM panel összecsukása"}
                </button>
                {!oneRMPanelCollapsed && (
                  <>
                    <OneRMChart data={oneRMData} />
                    <p className="text-xs app-muted">Betöltött gyakorlat sorok: {oneRMData.items.length}</p>
                    {oneRMLoadError && <p className="text-xs text-red-400">{oneRMLoadError}</p>}
                    {oneRMData.next_cursor_token && (
                      <button
                        type="button"
                        onClick={handleOneRMLoadMore}
                        disabled={oneRMLoadingMore}
                        className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)] disabled:opacity-50"
                      >
                        {oneRMLoadingMore ? "Betöltés..." : "További 1RM sorok betöltése"}
                      </button>
                    )}
                  </>
                )}
              </div>
            </AnalyticsListPanel>

            <AnalyticsListPanel
              title="Erőgyakorlat trend"
              showTopBorder={false}
              emptyMessage="Nincs erő trend adat a kiválasztott időszakban."
              hasItems={strengthTrendRows.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
              emptyActionLabel="Szűrők alaphelyzetbe"
              onEmptyAction={resetFilters}
            >
              <div className="space-y-3">
                <TrendChart rows={strengthTrendRows} />
                {trendLoadError && <p className="text-xs text-red-400">{trendLoadError}</p>}
                {trendData.next_cursor_token && (
                  <button
                    type="button"
                    onClick={handleTrendLoadMore}
                    disabled={trendLoadingMore}
                    className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)] disabled:opacity-50"
                  >
                    {trendLoadingMore ? "Betöltés..." : "További trendek betöltése"}
                  </button>
                )}
              </div>
            </AnalyticsListPanel>
          </>
        )}

        {activeTab === "volume" && (
          <AnalyticsListPanel
            title=""
            showTopBorder={false}
            emptyMessage="Nincs heti volumen adat."
            hasItems={
              weeklyVolumeData.weekly_volume_per_exercise.length > 0 ||
              weeklyVolumeData.weekly_volume_per_muscle_group.length > 0
            }
            loading={loading}
            error={error}
            onRetry={handleGlobalRetry}
            emptyActionLabel="Szűrők alaphelyzetbe"
            onEmptyAction={resetFilters}
          >
            <WeeklyVolumeSection data={weeklyVolumeData} exerciseMuscleGroupById={exerciseMuscleGroupById} />
          </AnalyticsListPanel>
        )}
      </div>
    </AppShell>
  );
}
