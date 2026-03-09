"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { fetchOneRM, fetchPR, fetchTrend, fetchWeeklyVolume } from "@/lib/analytics/client";
import type { OneRMResponse, PRResponse, TrendResponse, WeeklyVolumeResponse } from "@/lib/analytics/types";
import { AnalyticsListPanel } from "@/components/statistics/AnalyticsListPanel";
import { TrendChart } from "@/components/statistics/TrendChart";
import { WeeklyVolumeSection } from "@/components/statistics/WeeklyVolumeSection";
import { OneRMChart } from "@/components/statistics/OneRMChart";
import { RadarChart } from "@/components/statistics/RadarChart";
import { WeeklyVolumeTrendChart } from "@/components/statistics/WeeklyVolumeTrendChart";
import { WeeklyActivityChart } from "@/components/statistics/WeeklyActivityChart";
import { apiFetch } from "@/lib/api";

// --- Új típusok és fetcher függvények ---

interface TopSetHistoryItem {
  date: string;
  weight: number;
  reps: number;
  rir?: number | null;
}
type TopSetHistoryResponse = TopSetHistoryItem[];

interface SetsPerMuscleGroupItem {
  muscle_group: string;
  set_count: number;
  strength_set_count: number;
  isolation_set_count: number;
  session_count: number;
}
type SetsPerMuscleGroupResponse = SetsPerMuscleGroupItem[];

interface HighestVolumeSession {
  date: string;
  volume: number;
  set_count: number;
}

interface RepMaxItem {
  reps: number;
  weight: number;
}

async function fetchTopSetHistory(params: { days: number; exerciseId: number }): Promise<TopSetHistoryResponse> {
  const query = new URLSearchParams({ days: params.days.toString(), exercise_id: params.exerciseId.toString() });
  return apiFetch<TopSetHistoryResponse>(`/analytics/top-set-history?${query.toString()}`, { auth: true });
}

async function fetchSetsPerMuscleGroup(params: { days: number }): Promise<SetsPerMuscleGroupResponse> {
  const query = new URLSearchParams({ days: params.days.toString() });
  return apiFetch<SetsPerMuscleGroupResponse>(`/analytics/sets-per-muscle-group?${query.toString()}`, { auth: true });
}

async function fetchHighestVolumeSession(): Promise<HighestVolumeSession | null> {
  return apiFetch<HighestVolumeSession | null>("/analytics/highest-volume-session", { auth: true });
}

async function fetchRepMaxes(exerciseId: number): Promise<RepMaxItem[]> {
  return apiFetch<RepMaxItem[]>(`/analytics/rep-maxes?exercise_id=${exerciseId}`, { auth: true });
}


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

function TopSetHistoryChart({ data }: { data: TopSetHistoryResponse }) {
  const formattedData = useMemo(() => {
    return data.map(item => ({
      ...item,
      date: new Date(item.date).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' }),
    }));
  }, [data]);

  if (data.length === 0) {
    return <div className="h-full flex items-center justify-center app-muted text-sm">Nincs top szett előzmény.</div>;
  }

  // Egyedi pont renderelő a RIR alapú színezéshez
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const CustomDot = (props: any) => {
    const { cx, cy, payload } = props;
    const rir = payload.rir;
    
    let fill = "var(--accent)"; // Alapértelmezett (ha nincs RIR vagy 3+)
    if (rir === 0) fill = "#ef4444"; // Piros (RIR 0 - Bukás)
    else if (rir === 1 || rir === 2) fill = "#eab308"; // Sárga (RIR 1-2 - Nehéz)
    else if (rir !== null && rir !== undefined && rir >= 3) fill = "#22c55e"; // Zöld (RIR 3+ - Könnyű)

    return (
      <circle cx={cx} cy={cy} r={4} fill={fill} stroke="var(--bg-elev)" strokeWidth={2} />
    );
  };

  return (
    <div
      className="h-full w-full touch-pan-y"
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={formattedData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
          <defs>
            <linearGradient id="colorWeight" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.3}/>
              <stop offset="95%" stopColor="var(--accent)" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="date" stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false} />
          <YAxis stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false} unit="kg" domain={['dataMin - 5', 'auto']} />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--bg-elev)',
              borderColor: 'var(--border)',
              color: 'var(--foreground)',
              borderRadius: '8px',
            }}
            formatter={(value, name, props) => {
              const { reps, rir } = props.payload;
              const rirText = rir !== null && rir !== undefined ? ` @${rir} RIR` : "";
              return [`${value}kg ×${reps}${rirText}`, null];
            }}
            labelFormatter={(label) => new Date(data.find(d => new Date(d.date).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' }) === label)!.date).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' })}
          />
          <Area type="monotone" dataKey="weight" stroke="var(--accent)" strokeWidth={2} fillOpacity={1} fill="url(#colorWeight)" dot={<CustomDot />} activeDot={{ r: 6, strokeWidth: 0 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function FormattedWeight({ value }: { value: number }) {
  const formatted = value.toLocaleString("hu-HU", { maximumFractionDigits: 1 });
  const [integerPart, decimalPart] = formatted.split(",");

  return (
    <span>
      {integerPart}
      {decimalPart && <span className="text-[0.75em] opacity-60">,{decimalPart}</span>}
    </span>
  );
}

export default function StatisticsPage() {
  const [baseDataLoaded, setBaseDataLoaded] = useState(false);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [exerciseOptions, setExerciseOptions] = useState<
    Array<{ id: number; name: string; is_strength_exercise: boolean; muscle_group_id: number }>
  >([]);
  const [activeTab, setActiveTab] = useState<StatsTabKey>("overview");
  const [heroOneRMLoading, setHeroOneRMLoading] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [selectedHeroId, setSelectedHeroId] = useState<number | null>(null);
  const [isHeroDropdownOpen, setIsHeroDropdownOpen] = useState(false);
  const heroDropdownRef = useRef<HTMLDivElement>(null);
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<number | null>(null);
  const [showVolumeInfo, setShowVolumeInfo] = useState(false);
  const [showVolumeTrendInfo, setShowVolumeTrendInfo] = useState(false);
  const [showTopSetInfo, setShowTopSetInfo] = useState(false);
  const [showStatsInfo, setShowStatsInfo] = useState(false);
  const [showHeroChartInfo, setShowHeroChartInfo] = useState(false);
  const [showRepMaxInfo, setShowRepMaxInfo] = useState(false);
  const [showPRHistoryInfo, setShowPRHistoryInfo] = useState(false);
  const [showOneRMPcentages, setShowOneRMPcentages] = useState(false);
  const [showSBDInfo, setShowSBDInfo] = useState(false);
  const [showConsistencyInfo, setShowConsistencyInfo] = useState(false);
  const [showTrendInfo, setShowTrendInfo] = useState(false);
  const [showHighestVolumeInfo, setShowHighestVolumeInfo] = useState(false);
  const [showStrongestExercisesInfo, setShowStrongestExercisesInfo] = useState(false);
  const [volumeDays, setVolumeDays] = useState<7 | 30>(30);
  const [strengthDays, setStrengthDays] = useState<90 | 180 | 365>(90);

  const [prData, setPrData] = useState<PRResponse>({ items: [] });
  const [weeklyVolumeData, setWeeklyVolumeData] = useState<WeeklyVolumeResponse>({
    weekly_volume_per_exercise: [],
    weekly_volume_per_muscle_group: [],
  });
  const [volumeTrendData, setVolumeTrendData] = useState<WeeklyVolumeResponse>({
    weekly_volume_per_exercise: [],
    weekly_volume_per_muscle_group: [],
  });
  const [trendData, setTrendData] = useState<TrendResponse>({
    days: 30,
    next_cursor: null,
    next_cursor_token: null,
    items: [],
  });
  const [heroOneRMData, setHeroOneRMData] = useState<OneRMResponse>({ days: 30, next_cursor: null, next_cursor_token: null, items: [] });
  const [topSetHistoryData, setTopSetHistoryData] = useState<TopSetHistoryResponse>([]);
  const [setsPerMuscleGroupData, setSetsPerMuscleGroupData] = useState<SetsPerMuscleGroupResponse>([]);
  const [highestVolumeSession, setHighestVolumeSession] = useState<HighestVolumeSession | null>(null);
  const [repMaxData, setRepMaxData] = useState<RepMaxItem[]>([]);
  const [topSetHistoryLoading, setTopSetHistoryLoading] = useState(false);
  const [sessions, setSessions] = useState<WorkoutSessionRead[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);

  const days = 30;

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
        setError(null);
        const needsPR = activeTab === "overview" || activeTab === "strength";
        const needsVolume = activeTab === "overview" || activeTab === "volume";
        const needsTrend = activeTab === "overview";
        const needsSetsPerMuscleGroup = activeTab === "volume";
        const needsHighestVolume = activeTab === "overview";

        const hasPRData = prData.items.length > 0;
        const hasVolumeData =
          weeklyVolumeData.weekly_volume_per_exercise.length > 0 ||
          weeklyVolumeData.weekly_volume_per_muscle_group.length > 0;

        const hasCriticalDataForTab =
          activeTab === "overview" ? hasPRData
          : activeTab === "strength" ? hasPRData
          : hasVolumeData;

        setMetricsLoading(!hasCriticalDataForTab);

        const criticalTasks: Promise<unknown>[] = [];
        const backgroundTasks: Promise<unknown>[] = [];
        const queueTask = <T,>(
          task: Promise<T>,
          onSuccess: (value: T) => void,
          critical = false
        ) => {
          const wrapped = task
            .then((value) => {
              if (isMounted) onSuccess(value);
            })
            .catch((loadError) => {
              console.error(loadError);
              if (isMounted) {
                setError("Nem sikerült betölteni a statisztikai adatokat.");
              }
            });

          if (critical) {
            criticalTasks.push(wrapped);
          } else {
            backgroundTasks.push(wrapped);
          }
        };

        if (needsPR) {
          queueTask(fetchPR({ days: 36500 }), setPrData, true);
        }
        if (needsVolume) {
          queueTask(fetchWeeklyVolume({ days: volumeDays }), setWeeklyVolumeData, activeTab === "volume");
          queueTask(fetchWeeklyVolume({ days: 84 }), setVolumeTrendData);
        }
        if (needsTrend) {
          queueTask(fetchTrend({
            days: 90,
            exerciseId: null,
            downsample: "auto",
            pointsLimit: 24,
            limit: 5,
          }), setTrendData);
        }
        if (needsSetsPerMuscleGroup) {
          queueTask(fetchSetsPerMuscleGroup({ days: volumeDays }), setSetsPerMuscleGroupData);
        }
        if (needsHighestVolume) {
          queueTask(fetchHighestVolumeSession(), setHighestVolumeSession);
        }

        if (criticalTasks.length > 0) {
          await Promise.allSettled(criticalTasks);
        }
        Promise.allSettled(backgroundTasks);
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
  }, [activeTab, baseDataLoaded, reloadToken, volumeDays]);

  // Click outside handler for hero dropdown
  useEffect(() => {
    if (!isHeroDropdownOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (heroDropdownRef.current && !heroDropdownRef.current.contains(event.target as Node)) {
        setIsHeroDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isHeroDropdownOpen]);

  const loading = !baseDataLoaded || metricsLoading;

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

    // 1. Aggregálás izomcsoport ID szerint (heti adatok összeadása)
    const volumeByMuscleGroupId = new Map<number, number>();
    weeklyVolumeData.weekly_volume_per_muscle_group.forEach((item) => {
      const current = volumeByMuscleGroupId.get(item.muscle_group_id) || 0;
      volumeByMuscleGroupId.set(item.muscle_group_id, current + item.volume);
    });

    const total = Array.from(volumeByMuscleGroupId.values()).reduce((acc, val) => acc + val, 0);

    return Array.from(volumeByMuscleGroupId.entries())
      .map(([id, volume]) => {
        const mg = muscleGroups.find((m) => m.id === id);
        return {
          name: mg?.name || "Egyéb",
          volume: volume,
          percentage: total > 0 ? (volume / total) * 100 : 0,
        };
      })
      .sort((a, b) => {
        const diff = b.volume - a.volume;
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name);
      })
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

  const weeklyVolumeTrend = useMemo(() => {
    const weeksMap = new Map<string, number>();
    const now = new Date();
    const day = now.getDay() || 7;
    const currentWeekStart = new Date(now);
    currentWeekStart.setDate(now.getDate() - day + 1);
    currentWeekStart.setHours(0, 0, 0, 0);

    const weeks = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(currentWeekStart);
      d.setDate(d.getDate() - i * 7);
      
      // FIX: Helyi idő szerinti dátum string generálása az UTC eltolódás elkerülése végett
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const dayVal = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${dayVal}`;
      
      weeksMap.set(dateStr, 0);
      weeks.push({
        date: dateStr,
        label: d.toLocaleDateString("hu-HU", { month: "numeric", day: "numeric" }),
        volume: 0
      });
    }

    volumeTrendData.weekly_volume_per_exercise.forEach(item => {
      const dateStr = item.week_start;
      if (weeksMap.has(dateStr)) {
        weeksMap.set(dateStr, (weeksMap.get(dateStr) || 0) + item.volume);
      }
    });

    return weeks.map(w => ({
      ...w,
      volume: weeksMap.get(w.date) || 0
    }));
  }, [volumeTrendData]);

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

  const sortedStrengthRows = useMemo(() => {
    return prData.items
      .filter(item => item.is_strength_exercise)
      .sort((a, b) => (b.best_estimated_1rm ?? 0) - (a.best_estimated_1rm ?? 0));
  }, [prData.items]);

  const sortedVolumeRows = useMemo(() => {
    return [...prData.items].sort((a, b) => (b.best_volume ?? 0) - (a.best_volume ?? 0));
  }, [prData.items]);

  const trendRows = useMemo<TrendRow[]>(() => {
    return trendData.items
      .map((series) => {
        const points = [...series.points].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
        if (points.length === 0) return null;
        const latest = points[points.length - 1];
        const previous = points.length > 1 ? points[points.length - 2] : null;
        const isStrengthExercise = series.is_strength_exercise;
        const latestMetric = isStrengthExercise ? latest.estimated_1rm : latest.weight * latest.reps;
        if (latestMetric === null) return null;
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
      .filter((row): row is TrendRow => row !== null && row.isStrengthExercise)
      .sort((a, b) => b.latest - a.latest)
      .slice(0, 5);
  }, [trendData.items]);

  // --- Master List Logic (Volume Tab) ---
  const masterList = useMemo(() => {
    if (!muscleGroups.length) return [];

    // 1. Szettek mapelése név szerint
    const setsMap = new Map<string, SetsPerMuscleGroupItem>();
    setsPerMuscleGroupData.forEach(item => setsMap.set(item.muscle_group, item));

    // 2. Volumen mapelése ID szerint
    const volumeMap = new Map<number, number>();
    weeklyVolumeData.weekly_volume_per_muscle_group.forEach(item => {
      volumeMap.set(item.muscle_group_id, (volumeMap.get(item.muscle_group_id) || 0) + item.volume);
    });

    // 3. Gyakorlatok mapelése ID szerint
    const exercisesByMg = new Map<number, { id: number; name: string; volume: number }[]>();
    const exerciseVolumeMap = new Map<number, number>();
    weeklyVolumeData.weekly_volume_per_exercise.forEach(item => {
      exerciseVolumeMap.set(item.exercise_id, (exerciseVolumeMap.get(item.exercise_id) || 0) + item.volume);
    });

    exerciseVolumeMap.forEach((vol, exId) => {
      const exDef = exerciseOptions.find(e => e.id === exId);
      if (exDef) {
        const mgId = exDef.muscle_group_id;
        if (!exercisesByMg.has(mgId)) exercisesByMg.set(mgId, []);
        exercisesByMg.get(mgId)!.push({ id: exId, name: exDef.name, volume: vol });
      }
    });

    exercisesByMg.forEach(list => list.sort((a, b) => b.volume - a.volume));

    // 4. Egyesítés
    const combined = muscleGroups.map(mg => {
      const sets = setsMap.get(mg.name) || { set_count: 0, strength_set_count: 0, isolation_set_count: 0, session_count: 0, muscle_group: mg.name };
      const volume = volumeMap.get(mg.id) || 0;
      const exercises = exercisesByMg.get(mg.id) || [];

      return {
        id: mg.id,
        name: mg.name,
        ...sets,
        session_count: sets.session_count,
        volume,
        exercises
      };
    });

    return combined
      .filter((item) => item.set_count > 0 || item.volume > 0)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [muscleGroups, setsPerMuscleGroupData, weeklyVolumeData, exerciseOptions]);

  const selectedMuscleGroup = useMemo(() => 
    masterList.find(item => item.id === selectedMuscleGroupId),
  [masterList, selectedMuscleGroupId]);

  const sbdStats = useMemo(() => {
    // Keresés név alapján (case-insensitive a biztonság kedvéért)
    const findEx = (name: string) =>
      prData.items.find((i) => i.exercise_name?.toLowerCase() === name.toLowerCase());
    
    const squat = findEx("Guggolás");
    const bench = findEx("Fekvenyomás");
    const deadlift = findEx("Felhúzás");

    // Csak akkor jelenítjük meg, ha mindháromból van adat (> 0)
    if (
      squat?.heaviest_weight && squat.heaviest_weight > 0 &&
      bench?.heaviest_weight && bench.heaviest_weight > 0 &&
      deadlift?.heaviest_weight && deadlift.heaviest_weight > 0
    ) {
      return {
        squat: squat.heaviest_weight,
        bench: bench.heaviest_weight,
        deadlift: deadlift.heaviest_weight,
        total: squat.heaviest_weight + bench.heaviest_weight + deadlift.heaviest_weight
      };
    }
    return null;
  }, [prData.items]);

  // --- Hero Chart Logic ---
  const activeHeroId = useMemo(() => {
    if (selectedHeroId) return selectedHeroId;
    if (sortedStrengthRows.length > 0) return sortedStrengthRows[0].exercise_id;
    return null;
  }, [selectedHeroId, sortedStrengthRows]);

  useEffect(() => {
    if (activeTab !== "strength" || !activeHeroId) return;

    let isMounted = true;
    async function loadHeroOneRM() {
      try {
        setHeroOneRMLoading(true);
        const data = await fetchOneRM({
          days: strengthDays,
          exerciseId: activeHeroId!,
          downsample: "auto",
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
  }, [activeHeroId, activeTab, strengthDays]);

  useEffect(() => {
    if (activeTab !== "strength" || !activeHeroId) return;

    let isMounted = true;
    async function loadTopSetHistory() {
      try {
        setTopSetHistoryLoading(true);
        const data = await fetchTopSetHistory({
          days: strengthDays,
          exerciseId: activeHeroId!,
        });
        if (isMounted) setTopSetHistoryData(data);
      } catch (err) {
        console.error(err);
      } finally {
        if (isMounted) setTopSetHistoryLoading(false);
      }
    }
    loadTopSetHistory();
    return () => { isMounted = false; };
  }, [activeHeroId, activeTab, strengthDays]);

  const heroExerciseStats = useMemo(() => {
    return sortedStrengthRows.find(row => row.exercise_id === activeHeroId);
  }, [sortedStrengthRows, activeHeroId]);

  const activeHeroName = useMemo(() => {
    if (heroExerciseStats) return heroExerciseStats.exercise_name;
    if (!activeHeroId) return null;
    const ex = exerciseOptions.find((e) => e.id === activeHeroId);
    return ex ? ex.name : null;
  }, [heroExerciseStats, activeHeroId, exerciseOptions]);

  useEffect(() => {
    if (activeTab !== "strength" || !activeHeroId) return;
    
    async function loadRepMaxes() {
      try {
        const data = await fetchRepMaxes(activeHeroId!);
        setRepMaxData(data);
      } catch (e) { console.error(e); }
    }
    loadRepMaxes();
  }, [activeHeroId, activeTab]);

  // PR History Calculation
  const prHistory = useMemo(() => {
    if (!heroOneRMData.items.length || !heroOneRMData.items[0].points.length) return [];
    
    const points = [...heroOneRMData.items[0].points].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    const history: { date: string; est1rm: number; actualWeight: number; reps: number; improvement: number }[] = [];
    let currentMax = 0;

    points.forEach((p) => {
      if (p.estimated_1rm > currentMax) {
        const improvement = currentMax > 0 ? p.estimated_1rm - currentMax : 0;
        history.push({ 
            date: p.timestamp, 
            est1rm: p.estimated_1rm, 
            actualWeight: p.weight, 
            reps: p.reps, 
            improvement 
        });
        currentMax = p.estimated_1rm;
      }
    });

    return history.reverse();
  }, [heroOneRMData]);

  const sortedRepMaxes = useMemo(() => {
    return [...repMaxData].sort((a, b) => a.reps - b.reps);
  }, [repMaxData]);

  function handleGlobalRetry() {
    setReloadToken((prev) => prev + 1);
  }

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
      headerActions={null}
      mobileHeaderActions={null}
      mobileHeaderContent={null}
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
            {/* --- SBD Total Card --- */}
            {sbdStats && (
              <section className="mb-6">
                <div className="rounded-xl bg-gradient-to-br from-amber-500/10 to-transparent p-4 relative overflow-hidden flex flex-col justify-between min-h-[140px] border border-[var(--border)]/50">
                  <div className="absolute top-0 right-0 p-3 opacity-10 pointer-events-none">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-40 h-40 text-amber-500 -mr-16 -mt-10">
                      <path fillRule="evenodd" d="M5.166 2.621v.858c-1.035.148-2.059.33-3.071.543a.75.75 0 00-.584.859 6.753 6.753 0 006.138 5.6 6.73 6.73 0 002.743 1.346A6.707 6.707 0 019.279 15H8.54c-1.036 0-1.875.84-1.875 1.875V19.5h-.75a2.25 2.25 0 00-2.25 2.25c0 .414.336.75.75.75h15a.75.75 0 00.75-.75 2.25 2.25 0 00-2.25-2.25h-.75v-2.625c0-1.036-.84-1.875-1.875-1.875h-.739a6.706 6.706 0 01-1.112-3.173 6.73 6.73 0 002.743-1.347 6.753 6.753 0 006.139-5.6.75.75 0 00-.585-.858 47.077 47.077 0 00-3.07-.543V2.62a.75.75 0 00-.658-.744 49.22 49.22 0 00-6.093-.377c-2.063 0-4.096.128-6.093.377a.75.75 0 00-.657.744zm0 2.629c0 1.196.312 2.32.857 3.294A5.266 5.266 0 013.16 5.337a45.6 45.6 0 012.006-.343v.256zm13.5 0v-.256c.674.1 1.343.214 2.006.343a5.265 5.265 0 01-2.863 3.207 6.72 6.72 0 00.857-3.294z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div className="relative z-10">
                    <div className="text-left">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-sm font-bold text-amber-500 uppercase tracking-wider">Powerlifting Total</h3>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setShowSBDInfo(true); }}
                          className="text-amber-500/60 hover:text-amber-500 transition-colors"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                          </svg>
                        </button>
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-black text-[var(--foreground)]"><FormattedWeight value={sbdStats.total} /></span>
                        <span className="text-lg font-bold app-muted">kg</span>
                      </div>
                    </div>
                    <div className="flex justify-start mt-4 items-center gap-3 text-xs font-medium text-[var(--foreground)]/80">
                      <div className="flex flex-col items-start">
                        <span className="text-[10px] app-muted uppercase">Squat</span>
                        <span><FormattedWeight value={sbdStats.squat} /></span>
                      </div>
                      <div className="w-px h-4 bg-amber-500/20"></div>
                      <div className="flex flex-col items-start">
                        <span className="text-[10px] app-muted uppercase">Bench</span>
                        <span><FormattedWeight value={sbdStats.bench} /></span>
                      </div>
                      <div className="w-px h-4 bg-amber-500/20"></div>
                      <div className="flex flex-col items-start">
                        <span className="text-[10px] app-muted uppercase">Deadlift</span>
                        <span><FormattedWeight value={sbdStats.deadlift} /></span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* --- Highest Volume Session Card --- */}
            {highestVolumeSession && (
              <section className="mb-6">
                <div className="rounded-xl bg-gradient-to-br from-indigo-500/10 to-transparent p-4 relative overflow-hidden flex flex-col justify-between min-h-[140px] border border-[var(--border)]/50">
                  <div className="absolute top-0 left-0 p-3 opacity-10 pointer-events-none">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-40 h-40 text-indigo-500 -ml-16 -mt-10">
                      <path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15" />
                      <path d="M11 12 5.12 2.2" />
                      <path d="m13 12 5.88-9.8" />
                      <path d="M8 7h8" />
                      <circle cx="12" cy="17" r="5" />
                      <path d="M12 18v-2h-.5" />
                    </svg>
                  </div>
                  <div className="relative z-10 flex flex-col items-end">
                    <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-sm font-bold text-indigo-500 uppercase tracking-wider">Legnagyobb Volumen</h3>
                        <button type="button" onClick={() => setShowHighestVolumeInfo(true)} className="text-indigo-500/60 hover:text-indigo-500 transition-colors">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                            </svg>
                        </button>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-black text-[var(--foreground)]">{Math.round(highestVolumeSession.volume).toLocaleString("hu-HU")}</span>
                        <span className="text-lg font-bold app-muted">kg</span>
                      </div>
                    </div>
                  </div>
                  <div className="relative z-10 flex justify-between items-end mt-4">
                    <div className="text-[10px] font-medium app-muted opacity-60">{new Date(highestVolumeSession.date).toLocaleDateString("hu-HU", { year: 'numeric', month: 'short', day: 'numeric' })}</div>
                    <div className="text-xs font-medium app-muted">{highestVolumeSession.set_count} szett</div>
                  </div>
                </div>
              </section>
            )}

            {/* --- PR Summary (Top 3 Cards) --- */}
            <section className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-sm font-semibold text-[var(--foreground)]">Legerősebb gyakorlatok</h3>
                <button
                  type="button"
                  onClick={() => setShowStrongestExercisesInfo(true)}
                  className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
              {loading ? (
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-20 rounded-xl bg-[color:color-mix(in_oklab,var(--surface)_50%,transparent)] animate-pulse border border-[var(--border)]" />
                  ))}
                </div>
              ) : sortedStrengthRows.length > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                  {sortedStrengthRows.slice(0, 3).map((row, index) => {
                    let gradientClass = "from-emerald-500/10 to-transparent";
                    let textClass = "text-emerald-500";
                    let trophyColor = "text-emerald-500";
                    
                    if (index === 0) {
                        gradientClass = "from-amber-500/10 to-transparent";
                        textClass = "text-amber-500";
                        trophyColor = "text-amber-500";
                    } else if (index === 1) {
                        gradientClass = "from-slate-400/10 to-transparent";
                        textClass = "text-slate-400";
                        trophyColor = "text-slate-400";
                    } else if (index === 2) {
                        gradientClass = "from-orange-700/10 to-transparent";
                        textClass = "text-orange-700";
                        trophyColor = "text-orange-700";
                    }

                    return (
                      <div key={row.exercise_id} className={`rounded-xl bg-gradient-to-br ${gradientClass} p-3 border border-[var(--border)]/50 flex flex-col justify-between relative overflow-hidden`}>
                        <div className="absolute top-0 right-0 p-2 opacity-10">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={`w-8 h-8 ${trophyColor}`}>
                                <path fillRule="evenodd" d="M5.166 2.621v.858c-1.035.148-2.059.33-3.071.543a.75.75 0 00-.584.859 6.753 6.753 0 006.138 5.6 6.73 6.73 0 002.743 1.346A6.707 6.707 0 019.279 15H8.54c-1.036 0-1.875.84-1.875 1.875V19.5h-.75a2.25 2.25 0 00-2.25 2.25c0 .414.336.75.75.75h15a.75.75 0 00.75-.75 2.25 2.25 0 00-2.25-2.25h-.75v-2.625c0-1.036-.84-1.875-1.875-1.875h-.739a6.706 6.706 0 01-1.112-3.173 6.73 6.73 0 002.743-1.347 6.753 6.753 0 006.139-5.6.75.75 0 00-.585-.858 47.077 47.077 0 00-3.07-.543V2.62a.75.75 0 00-.658-.744 49.22 49.22 0 00-6.093-.377c-2.063 0-4.096.128-6.093.377a.75.75 0 00-.657.744zm0 2.629c0 1.196.312 2.32.857 3.294A5.266 5.266 0 013.16 5.337a45.6 45.6 0 012.006-.343v.256zm13.5 0v-.256c.674.1 1.343.214 2.006.343a5.265 5.265 0 01-2.863 3.207 6.72 6.72 0 00.857-3.294z" clipRule="evenodd" />
                            </svg>
                        </div>
                        <p
                          className="text-[10px] font-bold uppercase tracking-wider app-muted truncate mb-1 relative z-10"
                          title={row.exercise_name ?? undefined}
                        >
                          {row.exercise_name ?? `Gyakorlat #${row.exercise_id}`}
                        </p>
                        <div className="relative z-10">
                          <p className={`text-lg font-bold ${textClass} leading-none`}>
                            {Math.round(row.best_estimated_1rm ?? 0)} <span className="text-xs font-medium opacity-70 text-[var(--foreground)]">kg</span>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 text-center app-muted text-sm bg-[var(--surface)]/30 rounded-xl border border-[var(--border)]/50">
                  Nincs PR adat.
                </div>
              )}
            </section>

            {/* --- Consistency Heatmap --- */}
            <section className="mb-8">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--foreground)]">Konzisztencia</h3>
                    <button
                      type="button"
                      onClick={() => setShowConsistencyInfo(true)}
                      className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                      </svg>
                    </button>
                  </div>
                  <div className="text-xs font-medium text-[var(--accent)] mt-1">
                    {consistencyStats.currentStreak > 0 
                      ? `${consistencyStats.currentStreak} hetes sorozat 🔥` 
                      : "Nincs aktív sorozat"}
                  </div>
                </div>
                <div className="text-xs text-right">
                  <span className="font-bold text-[var(--foreground)]">{consistencyStats.thisMonthCount} edzés</span>
                  <div className="app-muted">vs. {consistencyStats.lastMonthCount} múlt hónapban</div>
                </div>
              </div>

              <div className="flex">
                <div className="overflow-x-auto py-1 scrollbar-hide flex-1" ref={scrollContainerRef} data-prevent-swipe-nav="true">
                  <div className="flex gap-[3px] min-w-max w-full justify-end">
                    {heatmapWeeks.map((week, wIdx) => (
                      <div key={wIdx} className="flex flex-col gap-[3px]">
                        {week.map((day) => (
                            <div
                              key={day.date}
                              className={`w-3.5 h-3.5 rounded-sm ${
                                day.count > 0
                                  ? "bg-emerald-500"
                                  : "bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]"
                              }`}
                              title={`${day.date}: ${day.count} edzés`}
                            />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* --- Weekly Activity Chart (Moved to bottom) --- */}
            <section className="mb-8">
              <h3 className="text-sm font-semibold text-[var(--foreground)] mb-4 flex items-center justify-between">
                <span>Heti aktivitás</span>
                <span className="text-[var(--accent)]">{weeklyActivity[weeklyActivity.length - 1]?.count ?? 0} edzés</span>
              </h3>
              <WeeklyActivityChart data={weeklyActivity} />
            </section>

            {/* --- Strength Trend --- */}
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[var(--foreground)]">Erő trend (Becsült 1RM)</h3>
                <button
                  type="button"
                  onClick={() => setShowTrendInfo(true)}
                  className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
            </div>
            <AnalyticsListPanel
              title=""
              showTopBorder={true}
              emptyMessage="Nincs trend adat."
              hasItems={trendRows.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
            >
              <div className="space-y-3">
                <TrendChart rows={trendRows} />
              </div>
            </AnalyticsListPanel>
          </>
        )}

        {activeTab === "strength" && (
          <>
            {/* --- Hero Chart Section --- */}
            <section className="mb-8">
              {heroExerciseStats ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between relative mb-2" ref={heroDropdownRef}>
                    <div className="min-w-0 pr-2 flex-1">
                      <button
                        type="button"
                        onClick={() => setIsHeroDropdownOpen(!isHeroDropdownOpen)}
                        className="group flex items-center gap-2 max-w-full min-w-0"
                      >
                        <h2 className="text-2xl font-bold text-[var(--foreground)] truncate group-hover:opacity-80 transition-opacity">
                          {heroExerciseStats.exercise_name}
                        </h2>
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={`w-5 h-5 text-[var(--muted)] group-hover:text-[var(--foreground)] transition-colors shrink-0 ${isHeroDropdownOpen ? "rotate-180" : ""}`}>
                          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
                        </svg>
                      </button>
                      {isHeroDropdownOpen && (
                        <div className="absolute left-0 top-full mt-2 w-72 max-w-[90vw] max-h-80 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-elev)] shadow-xl z-50 p-1 animate-in fade-in zoom-in-95 duration-100">
                          {sortedStrengthRows.map((row) => (
                            <button
                              key={row.exercise_id}
                              type="button"
                              onClick={() => {
                                setSelectedHeroId(row.exercise_id);
                                setIsHeroDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${row.exercise_id === activeHeroId ? "bg-[var(--accent)] text-[var(--bg-elev)]" : "text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]"}`}
                            >
                              <div className="flex justify-between items-center gap-2">
                                <span className="truncate">{row.exercise_name}</span>
                                {row.best_estimated_1rm && <span className={`text-xs whitespace-nowrap ${row.exercise_id === activeHeroId ? "opacity-90" : "app-muted"}`}>{Math.round(row.best_estimated_1rm)} kg</span>}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowHeroChartInfo(true)}
                        className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                        aria-label="Információ"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                        </svg>
                      </button>
                      <div className="flex bg-[color:color-mix(in_oklab,var(--surface)_50%,transparent)] rounded-lg p-0.5">
                      <button
                        onClick={() => setStrengthDays(90)}
                        className={`px-2 py-1 text-[10px] font-bold uppercase rounded-md transition-all ${
                          strengthDays === 90
                            ? "bg-[var(--bg-elev)] text-[var(--foreground)] shadow-sm ring-1 ring-[var(--border)]"
                            : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface)]"
                        }`}
                      >
                        3 hó
                      </button>
                      <button
                        onClick={() => setStrengthDays(180)}
                        className={`px-2 py-1 text-[10px] font-bold uppercase rounded-md transition-all ${
                          strengthDays === 180
                            ? "bg-[var(--bg-elev)] text-[var(--foreground)] shadow-sm ring-1 ring-[var(--border)]"
                            : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface)]"
                        }`}
                      >
                        6 hó
                      </button>
                      <button
                        onClick={() => setStrengthDays(365)}
                        className={`px-2 py-1 text-[10px] font-bold uppercase rounded-md transition-all ${
                          strengthDays === 365
                            ? "bg-[var(--bg-elev)] text-[var(--foreground)] shadow-sm ring-1 ring-[var(--border)]"
                            : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface)]"
                        }`}
                      >
                        1 év
                      </button>
                      </div>
                    </div>
                  </div>

                  <div className="h-32 w-full">
                    {heroOneRMLoading ? (
                      <div className="h-full w-full rounded-xl bg-[color:color-mix(in_oklab,var(--surface)_50%,transparent)] animate-pulse" />
                    ) : (
                      <OneRMChart data={heroOneRMData} showLabels={false} className="h-full" />
                    )}
                  </div>

                  <div className="flex items-center gap-2 mt-6 mb-2">
                    <h3 className="text-sm font-semibold text-[var(--foreground)]">Mindenkori Rekordok</h3>
                    <button
                      type="button"
                      onClick={() => setShowStatsInfo(true)}
                      className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                      aria-label="Információ"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                      </svg>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 py-2">
                    <button
                      type="button"
                      onClick={() => setShowOneRMPcentages(!showOneRMPcentages)}
                      disabled={!heroExerciseStats.best_estimated_1rm}
                      className={`flex flex-col items-center p-2 rounded-xl border transition-all relative ${
                        showOneRMPcentages
                          ? "bg-[var(--surface)] border-[var(--accent)] shadow-sm"
                          : "bg-[var(--surface)]/30 border-[var(--border)] hover:bg-[var(--surface)]/50"
                      }`}
                    >
                      {heroExerciseStats.best_estimated_1rm && (
                        <div className={`absolute top-1.5 right-1.5 text-[var(--muted)] transition-transform duration-200 ${showOneRMPcentages ? "rotate-180" : ""}`}>
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
                            <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
                          </svg>
                        </div>
                      )}
                      <span className="text-[10px] font-bold app-muted uppercase tracking-widest">Becsült 1RM</span>
                      <span className="text-lg font-bold text-[var(--accent)]">
                        {Math.round(heroExerciseStats.best_estimated_1rm ?? 0)} kg
                      </span>
                    </button>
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
                        {Math.round(heroExerciseStats.best_volume).toLocaleString("hu-HU")} kg
                      </span>
                    </div>
                  </div>

                  {showOneRMPcentages && heroExerciseStats.best_estimated_1rm && heroExerciseStats.best_estimated_1rm > 0 && (
                    <div className="pt-2 animate-in slide-in-from-top-2 fade-in duration-200">
                      <div className="grid grid-cols-3 gap-2">
                        {[95, 90, 85, 80, 75, 70].map((pct) => (
                          <div key={pct} className="flex flex-col items-center justify-center p-2 rounded-lg border border-[var(--border)] bg-[var(--surface)]/20 hover:bg-[var(--surface)]/40 transition-colors">
                            <span className="text-[10px] font-bold app-muted">{pct}%</span>
                            <span className="text-sm font-bold text-[var(--foreground)]">
                              {Math.round((heroExerciseStats.best_estimated_1rm! * pct) / 100).toLocaleString("hu-HU")} kg
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="h-48 flex items-center justify-center app-muted text-sm">
                  {loading ? "Betöltés..." : "Nincs adat a megjelenítéshez."}
                </div>
              )}
            </section>

            {heroExerciseStats?.is_strength_exercise && (
              <section className="border-t border-[var(--border)] pt-3 space-y-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">Top Szett Előzmény</h3>
                  <button
                    type="button"
                    onClick={() => setShowTopSetInfo(true)}
                    className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                    aria-label="Információ"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
                <AnalyticsListPanel
                  showTopBorder={false}
                  emptyMessage="Nincs adat."
                  hasItems={topSetHistoryData.length > 0}
                  loading={topSetHistoryLoading}
                >
                  <div className="h-48 w-full">
                    <TopSetHistoryChart data={topSetHistoryData} />
                  </div>
                </AnalyticsListPanel>
              </section>
            )}

            {/* --- Rep Max Profile --- */}
            <section className="border-t border-[var(--border)] pt-3 space-y-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[var(--foreground)]">Rep Max Profil</h3>
                <button
                  type="button"
                  onClick={() => setShowRepMaxInfo(true)}
                  className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                  aria-label="Információ"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
              <AnalyticsListPanel
                showTopBorder={false}
                emptyMessage="Nincs adat."
                hasItems={sortedRepMaxes.length > 0}
                loading={loading}
              >
                <div className="grid grid-cols-3 gap-2">
                  {sortedRepMaxes.map((item) => {
                    return (
                      <div key={item.reps} className="flex flex-col items-center justify-center px-2 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)]/30">
                        <span className="text-[10px] font-bold app-muted uppercase tracking-wider">{item.reps} RM</span>
                        <span className="text-sm font-bold text-[var(--foreground)]">
                          {Math.round(item.weight)} kg
                        </span>
                      </div>
                    );
                  })}
                </div>
              </AnalyticsListPanel>
            </section>


            {/* --- PR History --- */}
            <section className="border-t border-[var(--border)] pt-3 space-y-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-[var(--foreground)]">
                  {activeHeroName ? `${activeHeroName} rekordok` : "Rekord történet"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPRHistoryInfo(true)}
                  className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                  aria-label="Információ"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
              <AnalyticsListPanel
                showTopBorder={false}
                emptyMessage="Nincs rekord ebben az időszakban."
                hasItems={prHistory.length > 0}
                loading={heroOneRMLoading}
              >
                <div className="space-y-3">
                  {prHistory.map((pr, idx) => (
                    <div key={idx} className="flex items-center justify-between py-2 border-b border-[var(--border)] last:border-0">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[color:color-mix(in_oklab,var(--accent)_15%,transparent)] flex items-center justify-center text-[var(--accent)] shrink-0">
                          <span className="text-xs font-bold">PR</span>
                        </div>
                        <div>
                          <div className="flex items-baseline gap-1">
                              <p className="text-sm font-bold text-[var(--foreground)]">{Math.round(pr.actualWeight)} kg</p>
                              <span className="text-xs font-medium text-[var(--foreground)]">× {pr.reps}</span>
                          </div>
                          <p className="text-xs app-muted">{new Date(pr.date).toLocaleDateString("hu-HU", { year: 'numeric', month: 'short', day: 'numeric' })}</p>
                        </div>
                      </div>
                      <div className="text-right">
                          <span className="text-xs font-medium app-muted block">e1RM: {Math.round(pr.est1rm)} kg</span>
                          {pr.improvement > 0 && (
                              <span className="text-[10px] font-bold text-emerald-500">+{Math.round(pr.improvement)} kg</span>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              </AnalyticsListPanel>
            </section>
          </>
        )}

        {activeTab === "volume" && (
          <>
            {/* Weekly Volume Trend Chart */}
            <section className="mb-8">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">Heti volumen trend</h3>
                  <button
                    type="button"
                    onClick={() => setShowVolumeTrendInfo(true)}
                    className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                    aria-label="Információ"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
              </div>
              <WeeklyVolumeTrendChart data={weeklyVolumeTrend} />
            </section>

            {/* Master List */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">Izomcsoport aktivitás</h3>
                  <button
                    type="button"
                    onClick={() => setShowVolumeInfo(true)}
                    className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
                    aria-label="Információ"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
                <div className="flex bg-[color:color-mix(in_oklab,var(--surface)_50%,transparent)] rounded-lg p-0.5">
                  <button
                    onClick={() => setVolumeDays(7)}
                    className={`px-3 py-1 text-[10px] font-bold uppercase rounded-md transition-all ${
                      volumeDays === 7
                        ? "bg-[var(--bg-elev)] text-[var(--foreground)] shadow-sm ring-1 ring-[var(--border)]"
                        : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface)]"
                    }`}
                  >
                    7 nap
                  </button>
                  <button
                    onClick={() => setVolumeDays(30)}
                    className={`px-3 py-1 text-[10px] font-bold uppercase rounded-md transition-all ${
                      volumeDays === 30
                        ? "bg-[var(--bg-elev)] text-[var(--foreground)] shadow-sm ring-1 ring-[var(--border)]"
                        : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface)]"
                    }`}
                  >
                    30 nap
                  </button>
                </div>
              </div>
              <AnalyticsListPanel
                showTopBorder={false}
                emptyMessage="Nincs adat."
                hasItems={masterList.length > 0}
                loading={loading}
                error={error}
                onRetry={handleGlobalRetry}
              >
                <div className="grid grid-cols-3 gap-3">
                  {masterList.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedMuscleGroupId(item.id)}
                      className="flex flex-col p-3 rounded-xl transition-all text-left group hover:bg-[var(--surface)]/50 border border-transparent hover:border-[var(--border)]"
                    >
                      <span className="text-lg font-bold text-[var(--foreground)] mb-2 truncate w-full">{item.name}</span>
                      
                      <div className="h-1.5 w-full rounded-full bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] overflow-hidden flex mb-1.5">
                        {item.strength_set_count > 0 && (
                          <div 
                            className="h-full bg-[var(--accent)]" 
                            style={{ width: `${(item.strength_set_count / item.set_count) * 100}%` }} 
                          />
                        )}
                        {item.isolation_set_count > 0 && (
                          <div 
                            className="h-full bg-blue-500" 
                            style={{ width: `${(item.isolation_set_count / item.set_count) * 100}%` }} 
                          />
                        )}
                      </div>

                      <div className="text-xs app-muted font-medium">
                        {Math.round(item.volume).toLocaleString("hu-HU")} kg
                      </div>
                    </button>
                  ))}
                </div>
              </AnalyticsListPanel>
            </section>

            {/* Radar Chart */}
            {muscleGroupStats.length > 0 && (
              <section className="mt-8 mb-6">
                <div className="flex justify-center items-center">
                  <RadarChart data={muscleGroupStats.map(s => ({ name: s.name, value: s.volume }))} />
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Muscle Group Detail Modal */}
      {selectedMuscleGroup && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setSelectedMuscleGroupId(null)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">{selectedMuscleGroup.name}</h3>
               <button 
                 onClick={() => setSelectedMuscleGroupId(null)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 overflow-y-auto">
               <div className="grid grid-cols-3 gap-2 mb-6">
                  <div>
                    <p className="text-[10px] font-bold app-muted uppercase tracking-wider">Volumen</p>
                    <p className="text-lg font-bold text-[var(--foreground)]">
                      {Math.round(selectedMuscleGroup.volume).toLocaleString("hu-HU")} <span className="text-xs font-medium app-muted">kg</span>
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] font-bold app-muted uppercase tracking-wider">Szettek</p>
                    <p className="text-lg font-bold text-[var(--foreground)]">
                      {selectedMuscleGroup.set_count}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold app-muted uppercase tracking-wider">Edzések</p>
                    <p className="text-lg font-bold text-[var(--foreground)]">
                      {selectedMuscleGroup.session_count}
                    </p>
                  </div>
               </div>

               <div className="space-y-4">
                 {selectedMuscleGroup.exercises.map(ex => (
                   <div key={ex.id} className="flex justify-between items-center">
                     <span className="text-base font-semibold text-[var(--foreground)]">{ex.name}</span>
                     <span className="text-sm font-medium app-muted">{Math.round(ex.volume).toLocaleString("hu-HU")} kg</span>
                   </div>
                 ))}
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Volume Info Modal */}
      {showVolumeInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowVolumeInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Hogyan értelmezd?</h3>
               <button 
                 onClick={() => setShowVolumeInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Időtáv</p>
                 <p className="app-muted text-xs leading-relaxed">Az adatok az elmúlt {volumeDays} nap edzéseit összegzik.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Szettek (Sets)</p>
                 <p className="app-muted text-xs leading-relaxed">Azt mutatja, hányszor dolgoztattad meg az adott izmot. A kutatások szerint heti 10-20 kemény szett az ideális az izomnövekedéshez.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Volumen (kg)</p>
                 <p className="app-muted text-xs leading-relaxed">Az összes megmozgatott súly (széria × ismétlés × súly). Ez mutatja a munka mennyiségét.</p>
               </div>
               <div>
                 <p className="font-semibold mb-2">Színek</p>
                 <div className="space-y-2">
                   <div className="flex items-start gap-2">
                     <div className="w-2 h-2 rounded-full bg-[var(--accent)] mt-1 shrink-0" />
                     <p className="app-muted text-xs leading-relaxed"><span className="text-[var(--foreground)] font-medium">Erő:</span> Nagy súlyos alapgyakorlatok (pl. Guggolás).</p>
                   </div>
                   <div className="flex items-start gap-2">
                     <div className="w-2 h-2 rounded-full bg-blue-500 mt-1 shrink-0" />
                     <p className="app-muted text-xs leading-relaxed"><span className="text-[var(--foreground)] font-medium">Izoláció:</span> Kiegészítő gyakorlatok (pl. Combnyújtás).</p>
                   </div>
                 </div>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Volume Trend Info Modal */}
      {showVolumeTrendInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowVolumeTrendInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Heti Volumen Trend</h3>
               <button 
                 onClick={() => setShowVolumeTrendInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Mit mutat?</p>
                 <p className="app-muted text-xs leading-relaxed">Az elmúlt 12 hét heti összvolumenét (minden gyakorlat súlya × ismétlése összeadva).</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Miért fontos?</p>
                 <p className="app-muted text-xs leading-relaxed">A progresszív terhelés (progressive overload) kulcsfontosságú az izomnövekedéshez. Ideális esetben a trendvonal hullámzóan, de hosszú távon emelkedik.</p>
                 <p className="app-muted text-xs leading-relaxed mt-2">Ha a vonal lapos vagy csökken, érdemes növelni a terhelést (több súly, több ismétlés vagy több szett).</p>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Set Info Modal */}
      {showTopSetInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowTopSetInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Hogyan értelmezd?</h3>
               <button 
                 onClick={() => setShowTopSetInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Mit mutat?</p>
                 <p className="app-muted text-xs leading-relaxed">A ténylegesen megmozgatott legnagyobb súlyt az adott napon (nem becslés).</p>
               </div>
               <div>
                 <p className="font-semibold mb-2">Intenzitás (RIR)</p>
                 <div className="space-y-2">
                   <div className="flex items-start gap-2">
                     <div className="w-2 h-2 rounded-full bg-[#ef4444] mt-1 shrink-0" />
                     <p className="app-muted text-xs leading-relaxed"><span className="text-[var(--foreground)] font-medium">Piros (RIR 0):</span> Bukásig végzett sorozat (Max erőfeszítés).</p>
                   </div>
                   <div className="flex items-start gap-2">
                     <div className="w-2 h-2 rounded-full bg-[#eab308] mt-1 shrink-0" />
                     <p className="app-muted text-xs leading-relaxed"><span className="text-[var(--foreground)] font-medium">Sárga (RIR 1-2):</span> Nehéz sorozat, 1-2 ismétlés maradt a tankban.</p>
                   </div>
                   <div className="flex items-start gap-2">
                     <div className="w-2 h-2 rounded-full bg-[#22c55e] mt-1 shrink-0" />
                     <p className="app-muted text-xs leading-relaxed"><span className="text-[var(--foreground)] font-medium">Zöld (RIR 3+):</span> Könnyebb sorozat, maradt még benne erő.</p>
                   </div>
                 </div>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Stats Info Modal */}
      {showStatsInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowStatsInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Rekordok magyarázata</h3>
               <button 
                 onClick={() => setShowStatsInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Becsült 1RM</p>
                 <p className="app-muted text-xs leading-relaxed">
                   Az elméleti egyismétléses maximumod. A legjobb szetted alapján számolva (Epley-formula).
                 </p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Max Súly</p>
                 <p className="app-muted text-xs leading-relaxed">
                   A valaha megmozgatott legnagyobb súly ennél a gyakorlatnál (függetlenül az ismétlésszámtól).
                 </p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Max Ism.</p>
                 <p className="app-muted text-xs leading-relaxed">
                   A legtöbb ismétlés, amit egyetlen sorozatban valaha végrehajtottál.
                 </p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Volumen</p>
                 <p className="app-muted text-xs leading-relaxed">
                   A legnagyobb edzésvolumen (súly × ismétlés × szettek), amit egyetlen edzésnapon elértél ebből a gyakorlatból.
                 </p>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Hero Chart Info Modal */}
      {showHeroChartInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowHeroChartInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Erő Trend (1RM)</h3>
               <button 
                 onClick={() => setShowHeroChartInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Mit mutat?</p>
                 <p className="app-muted text-xs leading-relaxed">A becsült 1 ismétléses maximumod (1RM) alakulását az időben.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Hogyan számoljuk?</p>
                 <p className="app-muted text-xs leading-relaxed">Minden edzésnapon kiválasztjuk a legjobb sorozatodat, és az Epley-formula segítségével megbecsüljük, mennyi lenne a maximum súly, amibe 1-et tudnál belenyomni.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Miért fontos?</p>
                 <p className="app-muted text-xs leading-relaxed">Ez a legjobb mutatója annak, hogy erősödsz-e, még akkor is, ha nem végzel minden edzésen maximum kísérletet. Ha a trendvonal emelkedik, az edzésterved működik.</p>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Rep Max Info Modal */}
      {showRepMaxInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowRepMaxInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Rep Max Profil</h3>
               <button 
                 onClick={() => setShowRepMaxInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Mit mutat?</p>
                 <p className="app-muted text-xs leading-relaxed">A ténylegesen elvégzett legjobb teljesítményeidet mutatja különböző ismétlésszámoknál.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Nem becslés</p>
                 <p className="app-muted text-xs leading-relaxed">Ezek nem számított értékek (mint az 1RM), hanem valós rekordok, amiket már megemeltél.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Hogyan működik?</p>
                 <p className="app-muted text-xs leading-relaxed">Ha például 100 kg-ba 5-öt nyomtál, az az 5 RM kártyán jelenik meg. Az 1 RM kártya csak akkor jelenik meg, ha ténylegesen egy ismétléses maximumot teszteltél.</p>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* PR History Info Modal */}
      {showPRHistoryInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowPRHistoryInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Rekordok működése</h3>
               <button 
                 onClick={() => setShowPRHistoryInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Mi számít rekordnak?</p>
                 <p className="app-muted text-xs leading-relaxed">A rendszer akkor jelez új rekordot (PR), ha a becsült 1RM értéked (e1RM) meghaladja az addigi legjobbat.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Miért nem csak a súly?</p>
                 <p className="app-muted text-xs leading-relaxed">Így összehasonlíthatóvá válnak a különböző ismétlésszámok. Például 100kg x 8 erősebb teljesítmény lehet, mint a korábbi 120kg x 1, ezért ez új rekordnak számít.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Mit látsz a listában?</p>
                 <p className="app-muted text-xs leading-relaxed">Bal oldalon a <strong>ténylegesen elvégzett</strong> szettet (súly × ismétlés), jobb oldalon pedig a számított e1RM értéket, ami alapján a rekord született.</p>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Highest Volume Info Modal */}
      {showHighestVolumeInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowHighestVolumeInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Legnagyobb Volumen</h3>
               <button 
                 onClick={() => setShowHighestVolumeInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Mit mutat?</p>
                 <p className="app-muted text-xs leading-relaxed">A valaha volt legnagyobb volumenű edzésedet. A volumen az összes elvégzett munka mennyisége egy edzésen belül.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Hogyan számoljuk?</p>
                 <p className="app-muted text-xs leading-relaxed">Összeadjuk az összes szett (súly × ismétlés) értékét. Ez a szám a progresszív terhelés egyik legfontosabb mutatója.</p>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* SBD Info Modal */}
      {showSBDInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowSBDInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Powerlifting Total</h3>
               <button 
                 onClick={() => setShowSBDInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Mi ez?</p>
                 <p className="app-muted text-xs leading-relaxed">A három nagy erőemelő gyakorlat (Guggolás, Fekvenyomás, Felhúzás) legjobb súlyainak összege. Ez a nyers erő nemzetközi mérőszáma.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Hogyan számoljuk?</p>
                 <p className="app-muted text-xs leading-relaxed">A rendszer automatikusan megkeresi a valaha volt legnagyobb súlyt, amit ezekben a gyakorlatokban szabályosan rögzítettél.</p>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Consistency Info Modal */}
      {showConsistencyInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowConsistencyInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Konzisztencia</h3>
               <button 
                 onClick={() => setShowConsistencyInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Heatmap</p>
                 <p className="app-muted text-xs leading-relaxed">Minden kis négyzet egy napot jelöl az elmúlt évben. A zöld szín jelzi, ha volt edzésed aznap.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Cél</p>
                 <p className="app-muted text-xs leading-relaxed">A cél, hogy ne legyenek nagy "lyukak" a naptárban. A rendszeres edzés (konzisztencia) fontosabb, mint az alkalmi nagy terhelés.</p>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Trend Info Modal */}
      {showTrendInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowTrendInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Erő Trend</h3>
               <button 
                 onClick={() => setShowTrendInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Mit mutat?</p>
                 <p className="app-muted text-xs leading-relaxed">Ez a grafikon nem a súlyt, hanem a becsült 1RM-et (egyismétléses maximumot) mutatja. Ez azért jó, mert így összehasonlítható egy 100kg x 5 és egy 110kg x 1 teljesítmény.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Emelkedő trend</p>
                 <p className="app-muted text-xs leading-relaxed">Ha a vonal emelkedik, az azt jelenti, hogy relatíve erősödsz, még ha a súly nem is mindig nő (pl. több ismétlést csinálsz ugyanabba a súlyba).</p>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Strongest Exercises Info Modal */}
      {showStrongestExercisesInfo && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowStrongestExercisesInfo(false)}
          role="dialog"
          aria-modal="true"
        >
          <div 
            className="bg-[color:color-mix(in_srgb,var(--bg-elev)_80%,transparent)] backdrop-blur-xl rounded-2xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 flex items-center justify-between">
               <h3 className="text-xl font-bold text-[var(--foreground)]">Legerősebb gyakorlatok</h3>
               <button 
                 onClick={() => setShowStrongestExercisesInfo(false)}
                 className="p-2 -mr-2 text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
               >
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                   <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                 </svg>
               </button>
            </div>
            
            <div className="p-5 pt-0 space-y-4 text-sm text-[var(--foreground)]/90">
               <div>
                 <p className="font-semibold mb-1">Mit mutat?</p>
                 <p className="app-muted text-xs leading-relaxed">A három legerősebb gyakorlatodat listázza a becsült 1RM (egyismétléses maximum) alapján.</p>
               </div>
               <div>
                 <p className="font-semibold mb-1">Mi az az 1RM?</p>
                 <p className="app-muted text-xs leading-relaxed">Az elméleti legnagyobb súly, amibe egy szabályos ismétlést tudnál végezni. A rendszer ezt a legjobb szettjeid alapján számolja ki.</p>
               </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
