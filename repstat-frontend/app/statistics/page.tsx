"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { fetchOneRM, fetchPR, fetchTrend, fetchWeeklyVolume } from "@/lib/analytics/client";
import type { OneRMResponse, PRResponse, TrendResponse, WeeklyVolumeResponse } from "@/lib/analytics/types";
import { StatsFilterBar } from "@/components/statistics/StatsFilterBar";
import { useStatsFilters } from "@/lib/analytics/useStatsFilters";
import { AnalyticsListPanel } from "@/components/statistics/AnalyticsListPanel";
import { TrendChart } from "@/components/statistics/TrendChart";
import { WeeklyVolumeSection } from "@/components/statistics/WeeklyVolumeSection";
import { OneRMChart } from "@/components/statistics/OneRMChart";
import { RadarChart } from "@/components/statistics/RadarChart";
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

interface WorkoutSessionRead {
  id: number;
  session_date: string;
  plan_name?: string | null;
  day_name?: string | null;
}

interface MuscleGroup {
  id: number;
  name: string;
}

type StatsTabKey = "overview" | "strength" | "volume";

export default function StatisticsPage() {
  const { filters, setRange, setExerciseId, resetFilters } = useStatsFilters("30d");
  const [baseDataLoaded, setBaseDataLoaded] = useState(false);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [trendLoadingMore, setTrendLoadingMore] = useState(false);
  const [trendLoadError, setTrendLoadError] = useState<string | null>(null);
  const [exerciseOptions, setExerciseOptions] = useState<
    Array<{ id: number; name: string; is_strength_exercise: boolean; muscle_group_id: number }>
  >([]);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<StatsTabKey>("overview");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [localHeroExerciseId, setLocalHeroExerciseId] = useState<number | null>(null);
  const [heroOneRMLoading, setHeroOneRMLoading] = useState(false);
  const [kpiInfo, setKpiInfo] = useState<{ title: string; description: string } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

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
  const [heroOneRMData, setHeroOneRMData] = useState<OneRMResponse>({
    days: 30,
    next_cursor: null,
    next_cursor_token: null,
    items: [],
  });
  const [sessions, setSessions] = useState<WorkoutSessionRead[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);

  const days = activeTab === "overview" ? 30 : filters.days;

  // 1. Alapadatok betöltése (Csak egyszer, vagy reloadToken változáskor)
  useEffect(() => {
    async function loadBaseData() {
      try {
        const [exercises, sessionsData, muscleGroupsData] = await Promise.all([
          apiFetch<Array<{ id: number; name: string; is_strength_exercise: boolean; muscle_group_id: number }>>(
            "/exercises",
            { auth: true }
          ),
          apiFetch<WorkoutSessionRead[]>("/workouts/sessions?limit=365", {
            auth: true,
          }),
          apiFetch<MuscleGroup[]>("/exercises/muscle-groups", { auth: true }),
        ]);
        setExerciseOptions(exercises);
        setSessions(sessionsData);
        setMuscleGroups(muscleGroupsData);
        setBaseDataLoaded(true);
      } catch (e) {
        console.error(e);
        setError("Nem sikerült betölteni az alapadatokat.");
      }
    }
    loadBaseData();
  }, [reloadToken]);

  // 2. Metrikák betöltése (Tab vagy szűrő váltáskor)
  useEffect(() => {
    if (!baseDataLoaded) return;

    let isMounted = true;

    async function loadMetrics() {
      try {
        setMetricsLoading(true);
        setError(null);
        setTrendLoadError(null);

        // Áttekintés és Volumen fülön mindig globális adatokat kérünk (exerciseId = null),
        // függetlenül attól, mi van kiválasztva a szűrőben.
        const effectiveExerciseId = activeTab === "overview" || activeTab === "volume" ? null : filters.exerciseId;

        // Csak azt kérjük le, ami az aktív fülhöz kell
        const needsPR = activeTab === "overview" || activeTab === "strength";
        const needsVolume = activeTab === "overview" || activeTab === "volume";
        const needsTrend = activeTab === "strength";

        const promises = [];

        if (needsPR) {
          promises.push(fetchPR({ days, exerciseId: effectiveExerciseId }).then(data => isMounted && setPrData(data)));
        }
        if (needsVolume) {
          promises.push(fetchWeeklyVolume({ days, exerciseId: effectiveExerciseId }).then(data => isMounted && setWeeklyVolumeData(data)));
        }
        if (needsTrend) {
          promises.push(fetchTrend({
            days,
            exerciseId: effectiveExerciseId,
            downsample: filters.downsample,
            pointsLimit: 24,
            limit: 4,
          }).then(data => isMounted && setTrendData(data)));
        }

        await Promise.all(promises);

      } catch (loadError) {
        console.error(loadError);
        if (!isMounted) return;
        setError("Nem sikerült betölteni a statisztikai adatokat.");
      } finally {
        if (isMounted) setMetricsLoading(false);
      }
    }

    loadMetrics();
    return () => {
      isMounted = false;
    };
  }, [baseDataLoaded, days, filters.downsample, filters.exerciseId, reloadToken, activeTab]);

  const loading = !baseDataLoaded || metricsLoading;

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

  // Szűrt edzések a kiválasztott időszakra (a KPI számításokhoz)
  const sessionsInFilterRange = useMemo(() => {
    const now = new Date();
    const cutoff = new Date();
    cutoff.setDate(now.getDate() - days);
    return sessions.filter(s => {
      const d = new Date(s.session_date);
      return d >= cutoff && d <= now;
    });
  }, [sessions, days]);

  const consistencyStats = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
    const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;

    let thisMonthCount = 0;
    let lastMonthCount = 0;
    const sessionDates = new Set<string>();
    const sessionDatesMap = new Map<string, number>(); // date -> count

    sessions.forEach((s) => {
      const d = new Date(s.session_date);
      const dateStr = d.toISOString().split("T")[0];
      sessionDates.add(dateStr);
      sessionDatesMap.set(dateStr, (sessionDatesMap.get(dateStr) || 0) + 1);

      if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        thisMonthCount++;
      }
      if (d.getMonth() === lastMonth && d.getFullYear() === lastMonthYear) {
        lastMonthCount++;
      }
    });

    // Heti streak számítás (visszafelé a heteken)
    let currentStreak = 0;
    // Kezdjük a jelenlegi héttől (hétfő)
    const checkDate = new Date(now);
    // Visszaállunk a hétfőre
    const day = checkDate.getDay() || 7;
    if (day !== 1) checkDate.setHours(-24 * (day - 1));
    
    // Ellenőrizzük az elmúlt 52 hetet
    for (let i = 0; i < 52; i++) {
      let hasWorkoutInWeek = false;
      // Ellenőrizzük a hét 7 napját
      for (let j = 0; j < 7; j++) {
        const d = new Date(checkDate);
        d.setDate(d.getDate() + j);
        if (sessionDates.has(d.toISOString().split("T")[0])) {
          hasWorkoutInWeek = true;
          break;
        }
      }
      if (hasWorkoutInWeek) currentStreak++;
      else if (i > 0) break; // Ha megszakad (és nem a mostani hét az), vége. (A mostani hét még lehet 0, ha hétfő van)
      
      // Visszalépés egy hetet
      checkDate.setDate(checkDate.getDate() - 7);
    }

    return { thisMonthCount, lastMonthCount, sessionDatesMap, currentStreak };
  }, [sessions]);

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, WorkoutSessionRead[]>();
    sessions.forEach((s) => {
      const d = new Date(s.session_date);
      const dateStr = d.toISOString().split("T")[0];
      if (!map.has(dateStr)) map.set(dateStr, []);
      map.get(dateStr)!.push(s);
    });
    return map;
  }, [sessions]);

  const muscleGroupStats = useMemo(() => {
    if (!weeklyVolumeData.weekly_volume_per_muscle_group.length) return [];
    const total = weeklyVolumeData.weekly_volume_per_muscle_group.reduce((acc, curr) => acc + curr.volume, 0);
    return weeklyVolumeData.weekly_volume_per_muscle_group
      .map((item) => {
        const mg = muscleGroups.find((m) => m.id === item.muscle_group_id);
        return {
          name: mg?.name || "Egyéb",
          volume: item.volume,
          percentage: total > 0 ? (item.volume / total) * 100 : 0,
        };
      })
      .sort((a, b) => b.volume - a.volume)
      .slice(0, 6); // Top 6 a szebb radarhoz
  }, [weeklyVolumeData, muscleGroups]);

  const weeklyActivity = useMemo(() => {
    const weeks = [];
    const now = new Date();
    const currentWeekStart = new Date(now);
    const day = currentWeekStart.getDay() || 7;
    currentWeekStart.setDate(currentWeekStart.getDate() - day + 1);
    currentWeekStart.setHours(0, 0, 0, 0);

    for (let i = 9; i >= 0; i--) {
      const start = new Date(currentWeekStart);
      start.setDate(start.getDate() - i * 7);
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      
      const count = sessions.filter(s => {
        const d = new Date(s.session_date);
        return d >= start && d <= end;
      }).length;

      weeks.push({
        label: start.toLocaleDateString("hu-HU", { month: "numeric", day: "numeric" }),
        count
      });
    }
    return weeks;
  }, [sessions]);

  // Heatmap adatok generálása (utolsó 52 hét - 1 év)
  const heatmapWeeks = useMemo(() => {
    const weeks = [];
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    // Visszaállunk a hét utolsó napjára (Vasárnap)
    const endDate = new Date(today);
    // Generáljunk 52 hetet visszafelé
    for (let w = 51; w >= 0; w--) {
      const weekDays = [];
      // A hét kezdőnapja (Hétfő) az adott héten
      // endDate - (w * 7) nap - (napjai a hétnek)
      const weekEnd = new Date(endDate);
      weekEnd.setDate(weekEnd.getDate() - (w * 7));
      // Beállítjuk a hétfőt
      const currentDay = weekEnd.getDay() || 7;
      const monday = new Date(weekEnd);
      monday.setDate(monday.getDate() - (currentDay - 1));

      for (let d = 0; d < 7; d++) {
        const date = new Date(monday);
        date.setDate(date.getDate() + d);
        const dateStr = date.toISOString().split("T")[0];
        const count = consistencyStats.sessionDatesMap.get(dateStr) || 0;
        weekDays.push({ date: dateStr, count });
      }
      weeks.push(weekDays);
    }
    return weeks;
  }, [consistencyStats.sessionDatesMap]);

  // Automatikus görgetés a heatmap végére (mai naphoz)
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft = scrollContainerRef.current.scrollWidth;
    }
  }, [heatmapWeeks]);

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
  const averageStrengthDelta = useMemo(() => {
    const deltas = strengthTrendRows
      .map((row) => row.delta)
      .filter((delta): delta is number => delta !== null);
    if (deltas.length === 0) return null;
    return deltas.reduce((sum, value) => sum + value, 0) / deltas.length;
  }, [strengthTrendRows]);

  // --- Hero Chart Logic ---
  const activeHeroId = useMemo(() => {
    if (filters.exerciseId) return filters.exerciseId;
    if (localHeroExerciseId) return localHeroExerciseId;
    if (sortedPRRows.length > 0) return sortedPRRows[0].exerciseId;
    return null;
  }, [filters.exerciseId, localHeroExerciseId, sortedPRRows]);

  useEffect(() => {
    if (activeTab !== "strength" || !activeHeroId) return;

    let isMounted = true;
    async function loadHeroOneRM() {
      try {
        setHeroOneRMLoading(true);
        const data = await fetchOneRM({
          days,
          exerciseId: activeHeroId,
          downsample: filters.downsample,
          pointsLimit: 24,
          limit: 1,
        });
        if (isMounted) setHeroOneRMData(data);
      } catch (err) {
        console.error(err);
      } finally {
        if (isMounted) setHeroOneRMLoading(false);
      }
    }
    loadHeroOneRM();
    return () => { isMounted = false; };
  }, [activeHeroId, activeTab, days, filters.downsample]);

  const heroExerciseStats = useMemo(() => {
    return sortedPRRows.find(row => row.exerciseId === activeHeroId);
  }, [sortedPRRows, activeHeroId]);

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

  const sharedFilterBarProps = {
    range: filters.range,
    exerciseId: filters.exerciseId,
    exercises: exerciseOptions,
    muscleGroups,
    onRangeChange: (range) => {
      setRange(range);
      if (activeTab === "overview" || activeTab === "volume") {
        setMobileFiltersOpen(false);
      }
    },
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
        activeTab === "overview" ? null : (
          <div className="hidden md:block w-full max-w-[560px]">
            <StatsFilterBar 
              {...sharedFilterBarProps} 
              variant="header" 
              hideExerciseSelector={activeTab === "volume"}
            />
          </div>
        )
      }
      mobileHeaderActions={
        activeTab === "overview" ? null : (
          <button
          type="button"
          aria-label="Szűrők"
          aria-expanded={mobileFiltersOpen}
          onClick={() => setMobileFiltersOpen((prev) => !prev)}
          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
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
        )
      }
      mobileHeaderContent={mobileFiltersOpen && activeTab !== "overview" ? <StatsFilterBar 
        {...sharedFilterBarProps} 
        variant="header" 
        hideExerciseSelector={activeTab === "volume"}
      /> : null}
    >
      <div className="space-y-6">
        <nav className="w-full">
          <div className="grid w-full grid-cols-3 border-b border-[var(--border)]">
            {[
              { id: "overview", label: "Áttekintés" },
              { id: "strength", label: "Erő" },
              { id: "volume", label: "Volumen" },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as StatsTabKey)}
                  className={`flex w-full items-center justify-center py-3 transition-colors border-b-2 text-sm font-medium ${
                    isActive
                      ? "text-[var(--accent)] border-[var(--accent)]"
                      : "text-[var(--foreground)] border-transparent hover:text-[var(--accent-strong)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        {activeTab === "overview" && (
          <>
            {/* --- Consistency Heatmap --- */}
            <section className="mb-8">
              <div className="flex items-center justify-between mb-3 gap-3">
                <h3 className="text-sm font-semibold text-[var(--foreground)] shrink-0">Konzisztencia</h3>
                <div className="text-xs text-right min-w-0">
                  {selectedDate ? (() => {
                    const dateSessions = sessionsByDate.get(selectedDate) || [];
                    const dateObj = new Date(selectedDate);
                    const dateLabel = dateObj.toLocaleDateString("hu-HU", { month: 'short', day: 'numeric', weekday: 'short' });
                    
                    if (dateSessions.length === 0) {
                      return <div className="app-muted truncate"><span className="font-semibold text-[var(--foreground)] capitalize">{dateLabel}:</span> Pihenőnap</div>;
                    }
                    const names = dateSessions.map(s => s.plan_name ? `${s.plan_name}${s.day_name ? ` - ${s.day_name}` : ""}` : "Szabad edzés").join(", ");
                    return (
                      <div className="truncate text-[var(--foreground)]">
                        <span className="font-semibold capitalize">{dateLabel}:</span> {names}
                      </div>
                    );
                  })() : <div className="app-muted truncate">Válassz egy napot a részletekért</div>}
                </div>
              </div>
              
              <div className="flex">
                <div className="flex flex-col gap-[3px] py-1 pr-2 shrink-0">
                  {["H", "K", "Sz", "Cs", "P", "Sz", "V"].map((day, i) => (
                    <div
                      key={i}
                      className="w-3.5 h-3.5 flex items-center justify-center text-[8px] font-medium app-muted rounded-sm bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                <div className="overflow-x-auto py-1 scrollbar-hide flex-1" ref={scrollContainerRef} data-prevent-swipe-nav="true">
                  <div className="flex gap-[3px] min-w-max w-full justify-end">
                    {heatmapWeeks.map((week, wIdx) => (
                      <div key={wIdx} className="flex flex-col gap-[3px]">
                        {week.map((day) => {
                          const isSelected = selectedDate === day.date;
                          return (
                            <button
                              key={day.date}
                              type="button"
                              onClick={() => setSelectedDate(day.date === selectedDate ? null : day.date)}
                              className={`w-3.5 h-3.5 rounded-sm transition-all ${
                                isSelected ? "ring-2 ring-[var(--foreground)] ring-offset-1 ring-offset-[var(--background)] z-10" : ""
                              } ${
                                day.count === 0
                                  ? "bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]"
                                  : day.count === 1
                                  ? "bg-emerald-500/60"
                                  : "bg-emerald-500"
                              }`}
                              title={`${day.date}: ${day.count} edzés`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <div className="mb-2 px-1">
              <span className="text-[10px] font-bold app-muted uppercase tracking-widest">Elmúlt 30 nap adatai</span>
            </div>

            {/* --- KPI Floating Row --- */}
            <section className="grid grid-cols-4 py-2">
              {/* 1. Heti átlag (Gyakoriság) */}
              <button
                type="button"
                onClick={() => setKpiInfo({ title: "Heti átlag", description: "Az elmúlt időszakban átlagosan heti hány alkalommal edzettél." })}
                className="flex flex-col items-center active:opacity-60 transition-opacity"
              >
                <p className="text-2xl sm:text-3xl font-black text-[var(--foreground)] leading-none mb-1">
                  {(sessionsInFilterRange.length / (days / 7)).toFixed(1)}
                </p>
                <p className="text-[9px] font-bold app-muted uppercase tracking-widest">Heti átlag</p>
              </button>
              {/* 2. Összvolumen (Total Work) - Széria helyett */}
              <button
                type="button"
                onClick={() => setKpiInfo({ title: "Összvolumen", description: "Az elmúlt időszakban megmozgatott teljes súlymennyiség (minden edzés összeadva)." })}
                className="flex flex-col items-center active:opacity-60 transition-opacity"
              >
                <p className="text-2xl sm:text-3xl font-black text-[var(--accent)] leading-none mb-1">
                  {(summary.totalWeeklyExerciseVolume / 1000).toFixed(0)}k
                </p>
                <p className="text-[9px] font-bold app-muted uppercase tracking-widest">Összvolumen</p>
              </button>
              {/* 3. Edzés átlag (Capacity) */}
              <button
                type="button"
                onClick={() => setKpiInfo({ title: "Edzés átlag", description: "Egyetlen edzésen átlagosan megmozgatott súlymennyiség." })}
                className="flex flex-col items-center active:opacity-60 transition-opacity"
              >
                <p className="text-2xl sm:text-3xl font-black text-[var(--foreground)] leading-none mb-1">
                  {sessionsInFilterRange.length > 0 
                    ? (summary.totalWeeklyExerciseVolume / sessionsInFilterRange.length / 1000).toFixed(1) 
                    : "0"}k
                </p>
                <p className="text-[9px] font-bold app-muted uppercase tracking-widest">Edzés átlag</p>
              </button>
              {/* 4. Gyakorlatok (Variety) - Izmok helyett */}
              <button
                type="button"
                onClick={() => setKpiInfo({ title: "Gyakorlatok", description: "Hány különböző fajta gyakorlatot végeztél az időszakban." })}
                className="flex flex-col items-center active:opacity-60 transition-opacity"
              >
                <p className="text-2xl sm:text-3xl font-black text-[var(--foreground)] leading-none mb-1">
                  {summary.trackedExercises}
                </p>
                <p className="text-[9px] font-bold app-muted uppercase tracking-widest">Gyakorlat</p>
              </button>
            </section>

            {/* --- Weekly Activity Chart (Moved to bottom) --- */}
            <section className="mt-8">
              <h3 className="text-sm font-semibold text-[var(--foreground)] mb-4">Heti aktivitás (Utolsó 10 hét)</h3>
              <div className="h-32 flex items-end gap-2 mb-6">
                {weeklyActivity.map((week, idx) => {
                  const maxVal = Math.max(...weeklyActivity.map(w => w.count), 4);
                  const heightPct = (week.count / maxVal) * 100;
                  const isCurrentWeek = idx === weeklyActivity.length - 1;
                  
                  return (
                    <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                      <div 
                        className={`w-full rounded-t-md transition-all duration-500 ease-out relative ${
                          isCurrentWeek 
                            ? "bg-[var(--accent)]" 
                            : "bg-[var(--accent)] opacity-30 group-hover:opacity-50"
                        }`}
                        style={{ height: week.count === 0 ? "2px" : `${heightPct}%` }}
                      >
                         <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-[10px] font-bold text-[var(--foreground)] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none bg-[var(--bg-elev)] px-1.5 py-0.5 rounded shadow-sm border border-[var(--border)] whitespace-nowrap z-10">
                           {week.count}
                         </div>
                      </div>
                      <span className="text-[9px] app-muted truncate w-full text-center font-medium">{week.label}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* --- Muscle Group Focus (Radar) --- */}
            {muscleGroupStats.length > 0 && (
              <section className="mt-6">
                <h3 className="text-sm font-semibold text-[var(--foreground)] mb-2">Izomcsoport egyensúly</h3>
                <RadarChart data={muscleGroupStats.map(s => ({ name: s.name, value: s.volume }))} />
              </section>
            )}
          </>
        )}

        {activeTab === "strength" && (
          <>
            {/* --- Hero Chart Section --- */}
            <section className="mb-8">
              {heroExerciseStats ? (
                <div className="space-y-4">
                  <div className="flex items-baseline justify-between">
                    <h2 className="text-2xl font-bold text-[var(--foreground)] truncate pr-4">
                      {heroExerciseStats.exercise_name}
                    </h2>
                    <span className="text-sm font-semibold text-[var(--accent)] whitespace-nowrap">
                      {Math.round(heroExerciseStats.best_estimated_1rm ?? 0)} kg
                    </span>
                  </div>

                  <div className="h-48 w-full">
                    {heroOneRMLoading ? (
                      <div className="h-full w-full rounded-xl bg-[color:color-mix(in_oklab,var(--surface)_50%,transparent)] animate-pulse" />
                    ) : (
                      <OneRMChart data={heroOneRMData} showLabels={false} className="h-full" />
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 py-2">
                    <div className="flex flex-col items-center">
                      <span className="text-[10px] font-bold app-muted uppercase tracking-widest">Max Súly</span>
                      <span className="text-lg font-bold text-[var(--foreground)]">
                        {heroExerciseStats.heaviest_weight} kg
                      </span>
                    </div>
                    <div className="flex flex-col items-center">
                      <span className="text-[10px] font-bold app-muted uppercase tracking-widest">Max Ism.</span>
                      <span className="text-lg font-bold text-[var(--foreground)]">
                        {heroExerciseStats.max_reps}
                      </span>
                    </div>
                    <div className="flex flex-col items-center">
                      <span className="text-[10px] font-bold app-muted uppercase tracking-widest">Volumen</span>
                      <span className="text-lg font-bold text-[var(--foreground)]">
                        {Math.round(heroExerciseStats.best_volume / 1000)}k
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="h-48 flex items-center justify-center app-muted text-sm">
                  {loading ? "Betöltés..." : "Nincs adat a megjelenítéshez."}
                </div>
              )}
            </section>

            {/* --- Toplist (Leaderboard) --- */}
            <AnalyticsListPanel
              title="Legerősebb gyakorlatok"
              showTopBorder={true}
              emptyMessage="Nincs adat."
              hasItems={sortedPRRows.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
              emptyActionLabel="Szűrők alaphelyzetbe"
              onEmptyAction={resetFilters}
            >
              <div className="divide-y divide-[var(--border)]">
                {sortedPRRows.slice(0, 5).map((row) => {
                  const isSelected = row.exerciseId === activeHeroId;
                  return (
                    <button
                      key={row.exercise_id}
                      type="button"
                      onClick={() => setLocalHeroExerciseId(row.exerciseId)}
                      className={`w-full py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                        isSelected ? "bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] -mx-2 px-2 rounded-lg" : "hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold truncate ${isSelected ? "text-[var(--accent)]" : "text-[var(--foreground)]"}`}>
                          {row.exercise_name ?? `Gyakorlat #${row.exercise_id}`}
                        </p>
                        <p className="text-xs app-muted">
                          Max: {row.heaviest_weight} kg
                        </p>
                      </div>
                      {row.best_estimated_1rm !== null && (
                        <div className="text-right">
                          <p className={`text-sm font-bold whitespace-nowrap ${isSelected ? "text-[var(--accent)]" : "text-[var(--foreground)]"}`}>
                            {Math.round(row.best_estimated_1rm)} kg
                          </p>
                          <p className="text-[10px] app-muted uppercase tracking-wide">1RM</p>
                        </div>
                      )}
                    </button>
                  );
                })}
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

      {/* KPI Info Modal */}
      {kpiInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-6 animate-in fade-in duration-200"
          onClick={() => setKpiInfo(null)}
        >
          <div 
            className="backdrop-blur-xl p-6 rounded-3xl max-w-xs w-full animate-in zoom-in-95 duration-200 text-center"
          >
            <h3 className="text-lg font-bold text-white mb-2">{kpiInfo.title}</h3>
            <p className="text-sm text-white/80 leading-relaxed">{kpiInfo.description}</p>
          </div>
        </div>
      )}
    </AppShell>
  );
}
