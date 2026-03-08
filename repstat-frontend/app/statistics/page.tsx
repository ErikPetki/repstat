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
}
type SetsPerMuscleGroupResponse = SetsPerMuscleGroupItem[];

interface HighestVolumeSession {
  date: string;
  volume: number;
  set_count: number;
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

  const [prData, setPrData] = useState<PRResponse>({ items: [] });
  const [weeklyVolumeData, setWeeklyVolumeData] = useState<WeeklyVolumeResponse>({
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
        setMetricsLoading(true);
        setError(null);

        // Csak azt kérjük le, ami az aktív fülhöz kell
        const needsPR = activeTab === "overview" || activeTab === "strength";
        const needsVolume = activeTab === "overview" || activeTab === "volume";
        const needsTrend = activeTab === "overview";
        const needsSetsPerMuscleGroup = activeTab === "volume";
        const needsHighestVolume = activeTab === "overview";

        const promises = [];

        if (needsPR) {
          // PR-okat mindig globálisan kérjük le, a legerősebb gyakorlatok listájához
          promises.push(fetchPR({ days }).then(data => isMounted && setPrData(data)));
        }
        if (needsVolume) {
          promises.push(fetchWeeklyVolume({ days }).then(data => isMounted && setWeeklyVolumeData(data)));
        }
        if (needsTrend) {
          promises.push(fetchTrend({
            days: 90, // Strength Trend: 90 napos időtáv a jobb áttekinthetőségért
            exerciseId: null, // Global trend
            downsample: "auto",
            pointsLimit: 24,
            limit: 5, // Top 5 trending
          }).then(data => isMounted && setTrendData(data)));
        }
        if (needsSetsPerMuscleGroup) {
          promises.push(fetchSetsPerMuscleGroup({ days }).then(data => isMounted && setSetsPerMuscleGroupData(data)));
        }
        if (needsHighestVolume) {
          promises.push(fetchHighestVolumeSession().then(data => isMounted && setHighestVolumeSession(data)));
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
  }, [baseDataLoaded, days, reloadToken, activeTab]);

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
          days,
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
  }, [activeHeroId, activeTab, days]);

  useEffect(() => {
    if (activeTab !== "strength" || !activeHeroId) return;

    let isMounted = true;
    async function loadTopSetHistory() {
      try {
        setTopSetHistoryLoading(true);
        const data = await fetchTopSetHistory({
          days,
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
  }, [activeHeroId, activeTab, days]);

  const heroExerciseStats = useMemo(() => {
    return sortedStrengthRows.find(row => row.exercise_id === activeHeroId);
  }, [sortedStrengthRows, activeHeroId]);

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
            {/* --- Highest Volume Session Card --- */}
            {highestVolumeSession && (
              <section className="mb-6">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/50 p-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--foreground)]">Legnagyobb edzés volumen</h3>
                    <p className="text-xs app-muted mt-1">{new Date(highestVolumeSession.date).toLocaleDateString("hu-HU", { year: 'numeric', month: 'short', day: 'numeric' })}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-[var(--accent)]">
                      {Math.round(highestVolumeSession.volume).toLocaleString("hu-HU")} <span className="text-sm font-medium text-[var(--foreground)]">kg</span>
                    </p>
                    <p className="text-[10px] app-muted uppercase tracking-wide">{highestVolumeSession.set_count} szett</p>
                  </div>
                </div>
              </section>
            )}

            {/* --- PR Summary (Top 3) --- */}
            <AnalyticsListPanel
              title="Legutóbbi rekordok"
              showTopBorder={false}
              emptyMessage="Nincs PR adat."
              hasItems={sortedStrengthRows.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
            >
              <div className="divide-y divide-[var(--border)]">
                {sortedStrengthRows.slice(0, 3).map((row) => (
                  <div key={row.exercise_id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--foreground)] truncate">
                        {row.exercise_name ?? `Gyakorlat #${row.exercise_id}`}
                      </p>
                      <p className="text-xs app-muted truncate">
                        Max: {row.heaviest_weight} kg
                      </p>
                    </div>
                    {row.best_estimated_1rm !== null && (
                      <div className="text-right">
                        <p className="text-sm font-bold text-[var(--accent)] whitespace-nowrap">
                          {Math.round(row.best_estimated_1rm)} kg
                        </p>
                        <p className="text-[10px] app-muted uppercase tracking-wide">1RM</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </AnalyticsListPanel>

            {/* --- Consistency Heatmap --- */}
            <section className="mb-8">
              <div className="flex items-center justify-between mb-2 gap-3">
                <h3 className="text-sm font-semibold text-[var(--foreground)]">Konzisztencia</h3>
                <div className="text-xs font-medium text-[var(--accent)]">
                  {consistencyStats.currentStreak > 0 
                    ? `${consistencyStats.currentStreak} hetes sorozat 🔥` 
                    : "Nincs aktív sorozat"}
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
                        {week.map((day) => (
                            <div
                              key={day.date}
                              className={`w-3.5 h-3.5 rounded-sm ${
                                day.count === 0
                                  ? "bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]"
                                  : day.count === 1
                                  ? "bg-emerald-500/60"
                                  : "bg-emerald-500"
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
              <div className="h-24 flex items-end gap-2">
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

            {/* --- Strength Trend --- */}
            <AnalyticsListPanel
              title="Erő trend (Becsült 1RM)"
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
                  <div className="flex items-baseline justify-between relative" ref={heroDropdownRef}>
                    <div className="min-w-0 pr-4">
                      <button
                        type="button"
                        onClick={() => setIsHeroDropdownOpen(!isHeroDropdownOpen)}
                        className="group flex items-center gap-2 max-w-full"
                      >
                        <h2 className="text-2xl font-bold text-[var(--foreground)] truncate group-hover:opacity-80 transition-opacity">
                          {heroExerciseStats.exercise_name}
                        </h2>
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={`w-5 h-5 text-[var(--muted)] group-hover:text-[var(--foreground)] transition-colors ${isHeroDropdownOpen ? "rotate-180" : ""}`}>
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

            {heroExerciseStats?.is_strength_exercise && (
              <AnalyticsListPanel
                title="Top Szett Előzmény"
                showTopBorder={true}
                emptyMessage="Nincs adat."
                hasItems={topSetHistoryData.length > 0}
                loading={topSetHistoryLoading}
              >
                <div className="h-48 w-full">
                  <TopSetHistoryChart data={topSetHistoryData} />
                </div>
              </AnalyticsListPanel>
            )}

            {/* --- Toplist (Leaderboard) --- */}
            <AnalyticsListPanel
              title="Legerősebb gyakorlatok (1RM)"
              showTopBorder={true}
              emptyMessage="Nincs adat."
              hasItems={sortedStrengthRows.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
            >
              <div className="divide-y divide-[var(--border)]">
                {sortedStrengthRows.slice(0, 5).map((row) => {
                  const isActive = row.exercise_id === activeHeroId;
                  return (
                    <button
                      key={row.exercise_id}
                      type="button"
                      onClick={() => {
                        setSelectedHeroId(row.exercise_id);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className={`w-full py-3 flex items-center justify-between gap-3 text-left transition-colors rounded-lg px-2 -mx-2 ${isActive ? "bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)]" : "hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)]"}`}
                    >
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold truncate ${isActive ? "text-[var(--accent)]" : "text-[var(--foreground)]"}`}>
                          {row.exercise_name ?? `Gyakorlat #${row.exercise_id}`}
                        </p>
                        <p className="text-xs app-muted truncate">
                          Max: {row.heaviest_weight} kg
                        </p>
                      </div>
                      {row.best_estimated_1rm !== null && (
                        <div className="text-right">
                          <p className={`text-sm font-bold whitespace-nowrap ${isActive ? "text-[var(--accent)]" : "text-[var(--foreground)]"}`}>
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
              title="Top Volumen Gyakorlatok"
              showTopBorder={true}
              emptyMessage="Nincs adat."
              hasItems={sortedVolumeRows.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
            >
              <div className="divide-y divide-[var(--border)]">
                {sortedVolumeRows.slice(0, 5).map((row) => {
                  return (
                    <div
                      key={row.exercise_id}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-[var(--foreground)] truncate">
                            {row.exercise_name ?? `Gyakorlat #${row.exercise_id}`}
                          </p>
                          {row.is_strength_exercise ? (
                            <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-[var(--accent)] text-[var(--bg-elev)]">Erő</span>
                          ) : (
                            <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-600 text-white">Izoláció</span>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-[var(--foreground)] whitespace-nowrap">
                          {Math.round((row.best_volume ?? 0) / 1000)}k
                        </p>
                        <p className="text-[10px] app-muted uppercase tracking-wide">Volumen</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </AnalyticsListPanel>
          </>
        )}

        {activeTab === "volume" && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-6 items-start">
              <AnalyticsListPanel
                title="Heti volumen"
                showTopBorder={false}
                emptyMessage="Nincs heti volumen adat."
                hasItems={
                  weeklyVolumeData.weekly_volume_per_exercise.length > 0 ||
                  weeklyVolumeData.weekly_volume_per_muscle_group.length > 0
                }
                loading={loading}
                error={error}
                onRetry={handleGlobalRetry}
              >
                <div className="md:max-h-[320px] md:overflow-y-auto md:pr-2">
                  <WeeklyVolumeSection data={weeklyVolumeData} exerciseMuscleGroupById={exerciseMuscleGroupById} />
                </div>
              </AnalyticsListPanel>

              {muscleGroupStats.length > 0 && (
                <section>
                  <h3 className="text-sm font-semibold text-[var(--foreground)] mb-2">Izomcsoport egyensúly</h3>
                  <div className="flex justify-center items-center">
                    <RadarChart data={muscleGroupStats.map(s => ({ name: s.name, value: s.volume }))} />
                  </div>
                </section>
              )}
            </div>

            <AnalyticsListPanel
              title="Szettek izomcsoportonként"
              showTopBorder={true}
              emptyMessage="Nincs adat a szettek számáról."
              hasItems={setsPerMuscleGroupData.length > 0}
              loading={loading}
              error={error}
              onRetry={handleGlobalRetry}
            >
              <div className="divide-y divide-[var(--border)]">
                {setsPerMuscleGroupData.map((item) => (
                  <div key={item.muscle_group} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-[var(--foreground)]">{item.muscle_group}</p>
                      <p className="text-sm font-bold text-[var(--foreground)]">{item.set_count} szett</p>
                    </div>
                    {/* Visual breakdown bar */}
                    <div className="h-1.5 w-full rounded-full bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] overflow-hidden flex">
                      {item.strength_set_count > 0 && (
                        <div 
                          className="h-full bg-[var(--accent)]" 
                          style={{ width: `${(item.strength_set_count / item.set_count) * 100}%` }} 
                          title={`Erő: ${item.strength_set_count}`}
                        />
                      )}
                      {/* Isolation sets are implicitly the remaining space (or explicit if we want different color) */}
                      {item.isolation_set_count > 0 && (
                        <div 
                          className="h-full bg-slate-500" 
                          style={{ width: `${(item.isolation_set_count / item.set_count) * 100}%` }} 
                          title={`Izoláció: ${item.isolation_set_count}`}
                        />
                      )}
                    </div>
                    <div className="flex justify-between text-[9px] app-muted uppercase font-medium">
                      <span>{item.strength_set_count > 0 ? `${item.strength_set_count} Erő` : ""}</span>
                      <span>{item.isolation_set_count > 0 ? `${item.isolation_set_count} Izoláció` : ""}</span>
                    </div>
                  </div>
                ))}
              </div>
            </AnalyticsListPanel>
          </>
        )}
      </div>
    </AppShell>
  );
}
