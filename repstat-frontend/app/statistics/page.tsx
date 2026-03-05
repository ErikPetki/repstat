"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";

interface WorkoutSessionRead {
  id: number;
  session_date: string;
  notes: string | null;
  plan_name?: string | null;
  day_name?: string | null;
}

interface WorkoutSet {
  id: number;
  exercise_id: number;
  exercise_name?: string;
  set_index: number;
  weight: number | null;
  reps: number | null;
  rir: number | null;
  notes: string | null;
}

interface WorkoutSessionDetail {
  session: {
    id: number;
    session_date: string;
    notes: string | null;
    plan_name?: string | null;
    day_name?: string | null;
  };
  sets: WorkoutSet[];
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
}

interface MuscleGroup {
  id: number;
  name: string;
}

type RangeKey = "7d" | "30d" | "90d" | "month" | "all";
type TrendMetricKey = "sessions" | "sets" | "volume";

interface WeeklyBucket {
  label: string;
  sessions: number;
  sets: number;
  volume: number;
}

interface ExerciseTrendRow {
  exerciseId: number;
  exerciseName: string;
  sampleCount: number;
  latestEstimated1RM: number;
  previousEstimated1RM: number | null;
  deltaEstimated1RM: number | null;
  trend: "up" | "down" | "flat";
  latestTopSet: string;
}

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function startOfWeek(date: Date): Date {
  const base = new Date(date);
  const day = base.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  base.setDate(base.getDate() + diff);
  base.setHours(0, 0, 0, 0);
  return base;
}

function getRangeBounds(range: RangeKey, now: Date): { start: Date | null; end: Date | null } {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  if (range === "all") {
    return { start: null, end: null };
  }

  if (range === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start, end };
  }

  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const start = new Date(now);
  start.setDate(now.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);

  return { start, end };
}

function isInRange(date: Date, start: Date | null, end: Date | null): boolean {
  if (!start || !end) return true;
  return date >= start && date <= end;
}

function formatDelta(current: number, previous: number): string {
  if (previous <= 0) return current > 0 ? "+100%" : "0%";
  const change = ((current - previous) / previous) * 100;
  const rounded = Math.round(change);
  return `${rounded > 0 ? "+" : ""}${rounded}%`;
}

function estimate1RM(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}

export default function StatisticsPage() {
  const [sessions, setSessions] = useState<WorkoutSessionRead[]>([]);
  const [sessionSetsById, setSessionSetsById] = useState<Record<number, WorkoutSet[]>>({});
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [range, setRange] = useState<RangeKey>("30d");
  const [trendMetric, setTrendMetric] = useState<TrendMetricKey>("sessions");
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<number | "all">("all");
  const [selectedExerciseId, setSelectedExerciseId] = useState<number | "all">("all");

  const filteredExerciseOptions = useMemo(() => {
    if (selectedMuscleGroupId === "all") return exercises;
    return exercises.filter((exercise) => exercise.muscle_group_id === selectedMuscleGroupId);
  }, [exercises, selectedMuscleGroupId]);

  useEffect(() => {
    if (selectedExerciseId === "all") return;
    const stillVisible = filteredExerciseOptions.some((exercise) => exercise.id === selectedExerciseId);
    if (!stillVisible) setSelectedExerciseId("all");
  }, [filteredExerciseOptions, selectedExerciseId]);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        setError(null);

        const [sessionsData, exercisesData, muscleGroupsData] = await Promise.all([
          apiFetch<WorkoutSessionRead[]>("/workouts/sessions", {
            auth: true,
            cache: "no-store",
          }),
          apiFetch<Exercise[]>("/exercises", { auth: true, cache: "no-store" }),
          apiFetch<MuscleGroup[]>("/exercises/muscle-groups", { auth: true, cache: "no-store" }),
        ]);

        const detailResults = await Promise.allSettled(
          sessionsData.map((session) =>
            apiFetch<WorkoutSessionDetail>(`/workouts/sessions/${session.id}/detail`, {
              auth: true,
              cache: "no-store",
            })
          )
        );

        const setsMap: Record<number, WorkoutSet[]> = {};
        detailResults.forEach((result, index) => {
          if (result.status === "fulfilled") {
            setsMap[sessionsData[index].id] = result.value.sets;
          }
        });

        setSessions(sessionsData);
        setExercises(exercisesData);
        setMuscleGroups(muscleGroupsData);
        setSessionSetsById(setsMap);
      } catch (loadError) {
        console.error(loadError);
        setError("Nem sikerült betölteni a statisztikákat.");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  const stats = useMemo(() => {
    const now = new Date();
    const { start, end } = getRangeBounds(range, now);

    const filteredSessions = sessions.filter((session) => {
      const sessionDate = new Date(session.session_date);
      return isInRange(sessionDate, start, end);
    });

    const filteredSessionIds = new Set(filteredSessions.map((session) => session.id));

    const filteredSets = Object.entries(sessionSetsById)
      .filter(([sessionId]) => filteredSessionIds.has(Number(sessionId)))
      .flatMap(([, sets]) => sets);

    const totalSessions = filteredSessions.length;
    const totalSets = filteredSets.length;
    const totalReps = filteredSets.reduce((sum, set) => sum + (set.reps ?? 0), 0);
    const totalVolume = filteredSets.reduce((sum, set) => sum + ((set.weight ?? 0) * (set.reps ?? 0)), 0);
    const activeDays = new Set(filteredSessions.map((session) => toDateKey(new Date(session.session_date)))).size;
    const avgSetsPerSession = totalSessions > 0 ? totalSets / totalSessions : 0;

    const previousRangeSessions = (() => {
      if (!start || !end) return [] as WorkoutSessionRead[];
      const durationMs = end.getTime() - start.getTime() + 1;
      const prevEnd = new Date(start.getTime() - 1);
      const prevStart = new Date(prevEnd.getTime() - durationMs + 1);
      return sessions.filter((session) => {
        const date = new Date(session.session_date);
        return date >= prevStart && date <= prevEnd;
      });
    })();

    const previousIds = new Set(previousRangeSessions.map((session) => session.id));
    const previousSets = Object.entries(sessionSetsById)
      .filter(([sessionId]) => previousIds.has(Number(sessionId)))
      .flatMap(([, sets]) => sets);

    const previousSessionCount = previousRangeSessions.length;
    const previousVolume = previousSets.reduce((sum, set) => sum + ((set.weight ?? 0) * (set.reps ?? 0)), 0);

    const exerciseToMuscleGroup = new Map(exercises.map((exercise) => [exercise.id, exercise.muscle_group_id]));
    const muscleGroupNameById = new Map(muscleGroups.map((group) => [group.id, group.name]));

    const muscleMap = new Map<number, { sets: number; volume: number }>();
    for (const set of filteredSets) {
      const muscleGroupId = exerciseToMuscleGroup.get(set.exercise_id);
      if (!muscleGroupId) continue;

      const current = muscleMap.get(muscleGroupId) ?? { sets: 0, volume: 0 };
      current.sets += 1;
      current.volume += (set.weight ?? 0) * (set.reps ?? 0);
      muscleMap.set(muscleGroupId, current);
    }

    const muscleRows = Array.from(muscleMap.entries())
      .map(([muscleGroupId, values]) => ({
        name: muscleGroupNameById.get(muscleGroupId) ?? "Ismeretlen",
        sets: values.sets,
        volume: values.volume,
      }))
      .sort((a, b) => b.sets - a.sets);

    const setMatchesTrendFilter = (set: WorkoutSet): boolean => {
      if (selectedMuscleGroupId !== "all") {
        const muscleGroupId = exerciseToMuscleGroup.get(set.exercise_id);
        if (!muscleGroupId || muscleGroupId !== selectedMuscleGroupId) return false;
      }
      if (selectedExerciseId !== "all" && set.exercise_id !== selectedExerciseId) {
        return false;
      }
      return true;
    };

    const weekStartNow = startOfWeek(now);
    const weeklyBuckets: WeeklyBucket[] = Array.from({ length: 6 }).map((_, index) => {
      const from = new Date(weekStartNow);
      from.setDate(weekStartNow.getDate() - (5 - index) * 7);
      const to = new Date(from);
      to.setDate(from.getDate() + 6);
      to.setHours(23, 59, 59, 999);

      const bucketSessions = filteredSessions.filter((session) => {
        const date = new Date(session.session_date);
        return date >= from && date <= to;
      });

      const sessionIdsWithMatchingSets = new Set<number>();
      const bucketSets: WorkoutSet[] = [];
      bucketSessions.forEach((session) => {
        const sessionSets = (sessionSetsById[session.id] ?? []).filter(setMatchesTrendFilter);
        if (sessionSets.length > 0) {
          sessionIdsWithMatchingSets.add(session.id);
          bucketSets.push(...sessionSets);
        }
      });

      const sessionsCount = sessionIdsWithMatchingSets.size;
      const setsCount = bucketSets.length;
      const volume = bucketSets.reduce((sum, set) => sum + ((set.weight ?? 0) * (set.reps ?? 0)), 0);

      return {
        label: from.toLocaleDateString("hu-HU", { month: "short", day: "numeric" }),
        sessions: sessionsCount,
        sets: setsCount,
        volume,
      };
    });

    const maxTrendValue = Math.max(
      ...weeklyBuckets.map((bucket) =>
        trendMetric === "sessions" ? bucket.sessions : trendMetric === "sets" ? bucket.sets : bucket.volume
      ),
      1
    );

    const exerciseNameById = new Map(exercises.map((exercise) => [exercise.id, exercise.name]));
    const exerciseTopSetHistory = new Map<number, Array<{ sessionDate: Date; est1RM: number; weight: number; reps: number }>>();

    filteredSessions.forEach((session) => {
      const sessionDate = new Date(session.session_date);
      const sets = sessionSetsById[session.id] ?? [];

      const topSetByExercise = new Map<number, { est1RM: number; weight: number; reps: number }>();
      sets.forEach((set) => {
        if (!setMatchesTrendFilter(set)) return;
        const reps = set.reps ?? 0;
        const weight = set.weight ?? 0;
        if (reps <= 0 || weight <= 0) return;
        const est = estimate1RM(weight, reps);
        const currentTop = topSetByExercise.get(set.exercise_id);
        if (!currentTop || est > currentTop.est1RM) {
          topSetByExercise.set(set.exercise_id, { est1RM: est, weight, reps });
        }
      });

      topSetByExercise.forEach((topSet, exerciseId) => {
        const arr = exerciseTopSetHistory.get(exerciseId) ?? [];
        arr.push({
          sessionDate,
          est1RM: topSet.est1RM,
          weight: topSet.weight,
          reps: topSet.reps,
        });
        exerciseTopSetHistory.set(exerciseId, arr);
      });
    });

    const exerciseTrends: ExerciseTrendRow[] = Array.from(exerciseTopSetHistory.entries())
      .map(([exerciseId, points]) => {
        const sorted = [...points].sort((a, b) => a.sessionDate.getTime() - b.sessionDate.getTime());
        const latest = sorted[sorted.length - 1];
        const previous = sorted.length > 1 ? sorted[sorted.length - 2] : null;
        const delta = previous ? latest.est1RM - previous.est1RM : null;

        const trend: "up" | "down" | "flat" =
          delta === null ? "flat" : delta > 0.75 ? "up" : delta < -0.75 ? "down" : "flat";

        return {
          exerciseId,
          exerciseName: exerciseNameById.get(exerciseId) ?? `Gyakorlat #${exerciseId}`,
          sampleCount: sorted.length,
          latestEstimated1RM: latest.est1RM,
          previousEstimated1RM: previous ? previous.est1RM : null,
          deltaEstimated1RM: delta,
          trend,
          latestTopSet: `${latest.weight} kg × ${latest.reps}`,
        };
      })
      .sort((a, b) => b.latestEstimated1RM - a.latestEstimated1RM)
      .slice(0, 8);

    return {
      totalSessions,
      totalSets,
      totalReps,
      totalVolume,
      activeDays,
      avgSetsPerSession,
      previousSessionCount,
      previousVolume,
      muscleRows,
      weeklyBuckets,
      maxTrendValue,
      exerciseTrends,
    };
  }, [sessions, sessionSetsById, exercises, muscleGroups, range, trendMetric, selectedMuscleGroupId, selectedExerciseId]);

  const trendTitle =
    trendMetric === "sessions" ? "Edzésszám" : trendMetric === "sets" ? "Szettszám" : "Volume (kg)";

  return (
    <AppShell title="Statisztika">
      <div className="space-y-6">
        {error && (
          <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <section className="space-y-3">
          <div className="app-section-label">Időszak</div>
          <div className="flex flex-wrap gap-2">
            {[
              { key: "7d", label: "7 nap" },
              { key: "30d", label: "30 nap" },
              { key: "90d", label: "90 nap" },
              { key: "month", label: "Hónap" },
              { key: "all", label: "Összes" },
            ].map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setRange(option.key as RangeKey)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  range === option.key
                    ? "border-[var(--accent)] text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)]"
                    : "border-[var(--border)] app-muted hover:text-[var(--foreground)]"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        {loading ? (
          <div className="divide-y divide-[var(--border)] animate-pulse">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between py-4">
                <div className="h-3 w-28 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_80%,transparent)]" />
                <div className="h-7 w-12 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_85%,transparent)]" />
              </div>
            ))}
            <div className="py-6">
              <div className="mb-4 h-3 w-40 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_80%,transparent)]" />
              <div className="space-y-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="grid grid-cols-[72px_1fr_auto] items-center gap-3">
                    <div className="h-3 w-12 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_80%,transparent)]" />
                    <div className="h-2 rounded-full bg-[color:color-mix(in_oklab,var(--surface-strong)_80%,transparent)]" />
                    <div className="h-3 w-4 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_80%,transparent)]" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <section className="divide-y divide-[var(--border)]">
              <div className="flex items-center justify-between py-4">
                <p className="app-muted text-sm">Edzések száma</p>
                <div className="text-right">
                  <p className="text-2xl font-bold text-[var(--foreground)]">{stats.totalSessions}</p>
                  <p className="text-xs app-muted">{formatDelta(stats.totalSessions, stats.previousSessionCount)} előző periódushoz</p>
                </div>
              </div>
              <div className="flex items-center justify-between py-4">
                <p className="app-muted text-sm">Összes szett</p>
                <p className="text-2xl font-bold text-[var(--foreground)]">{stats.totalSets}</p>
              </div>
              <div className="flex items-center justify-between py-4">
                <p className="app-muted text-sm">Összes ismétlés</p>
                <p className="text-2xl font-bold text-[var(--foreground)]">{stats.totalReps}</p>
              </div>
              <div className="flex items-center justify-between py-4">
                <p className="app-muted text-sm">Becsült volume</p>
                <div className="text-right">
                  <p className="text-2xl font-bold text-[var(--foreground)]">{Math.round(stats.totalVolume).toLocaleString("hu-HU")} kg</p>
                  <p className="text-xs app-muted">{formatDelta(stats.totalVolume, stats.previousVolume)} előző periódushoz</p>
                </div>
              </div>
              <div className="flex items-center justify-between py-4">
                <p className="app-muted text-sm">Aktív napok</p>
                <p className="text-2xl font-bold text-[var(--foreground)]">{stats.activeDays}</p>
              </div>
              <div className="flex items-center justify-between py-4">
                <p className="app-muted text-sm">Átlag szett / edzés</p>
                <p className="text-2xl font-bold text-[var(--foreground)]">{stats.avgSetsPerSession.toFixed(1)}</p>
              </div>
            </section>

            <section className="space-y-4 pt-3 border-t border-[var(--border)]">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <h2 className="text-sm font-semibold text-[var(--foreground)]">Heti trend ({trendTitle})</h2>
                <div className="flex flex-col gap-2 md:items-end">
                  <div className="flex items-center gap-1 rounded-full border border-[var(--border)] p-1">
                    {[
                      { key: "sessions", label: "Edzések" },
                      { key: "sets", label: "Szettek" },
                      { key: "volume", label: "Volume" },
                    ].map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setTrendMetric(item.key as TrendMetricKey)}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                          trendMetric === item.key
                            ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)]"
                            : "app-muted hover:text-[var(--foreground)]"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={selectedMuscleGroupId}
                      onChange={(event) =>
                        setSelectedMuscleGroupId(event.target.value === "all" ? "all" : Number(event.target.value))
                      }
                      className="app-input !w-auto !py-1.5 !px-2 text-xs"
                    >
                      <option value="all">Minden izomcsoport</option>
                      {muscleGroups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={selectedExerciseId}
                      onChange={(event) =>
                        setSelectedExerciseId(event.target.value === "all" ? "all" : Number(event.target.value))
                      }
                      className="app-input !w-auto !py-1.5 !px-2 text-xs"
                    >
                      <option value="all">Minden gyakorlat</option>
                      {filteredExerciseOptions.map((exercise) => (
                        <option key={exercise.id} value={exercise.id}>
                          {exercise.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-3 divide-y divide-[var(--border)]/50">
                {stats.weeklyBuckets.map((bucket) => {
                  const value = trendMetric === "sessions" ? bucket.sessions : trendMetric === "sets" ? bucket.sets : bucket.volume;
                  const widthPercent = value > 0 ? Math.max(8, Math.round((value / stats.maxTrendValue) * 100)) : 0;
                  return (
                    <div key={bucket.label} className="grid grid-cols-[72px_1fr_auto] items-center gap-3 pt-3 first:pt-0">
                      <span className="text-xs app-muted">{bucket.label}</span>
                      <div className="h-2 rounded-full bg-[color:color-mix(in_oklab,var(--surface-strong)_80%,transparent)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${widthPercent}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-[var(--foreground)]">
                        {trendMetric === "volume" ? Math.round(value).toLocaleString("hu-HU") : value}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="space-y-4 pt-3 border-t border-[var(--border)]">
              <h2 className="text-sm font-semibold text-[var(--foreground)]">Izomcsoport megoszlás</h2>
              {stats.muscleRows.length === 0 ? (
                <p className="app-muted text-sm">A kiválasztott időszakban nincs elég adat.</p>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {stats.muscleRows.map((row) => (
                    <div key={row.name} className="grid grid-cols-[1fr_auto_auto] items-center gap-4 py-3">
                      <span className="text-sm text-[var(--foreground)]">{row.name}</span>
                      <span className="text-xs app-muted">{row.sets} szett</span>
                      <span className="text-xs font-semibold text-[var(--foreground)]">{Math.round(row.volume).toLocaleString("hu-HU")} kg</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4 pt-3 border-t border-[var(--border)]">
              <h2 className="text-sm font-semibold text-[var(--foreground)]">Top gyakorlat trendek (becsült 1RM)</h2>
              {stats.exerciseTrends.length === 0 ? (
                <p className="app-muted text-sm">Nincs elég top set adat a kiválasztott időszakban.</p>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {stats.exerciseTrends.map((row) => (
                    <div key={row.exerciseId} className="grid grid-cols-[1fr_auto] gap-4 py-3 items-center">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--foreground)] truncate">{row.exerciseName}</p>
                        <p className="text-xs app-muted">
                          Top set: {row.latestTopSet} • minták: {row.sampleCount}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-[var(--foreground)]">
                          {Math.round(row.latestEstimated1RM).toLocaleString("hu-HU")} kg
                        </p>
                        <p
                          className={`text-xs ${
                            row.trend === "up"
                              ? "text-emerald-400"
                              : row.trend === "down"
                                ? "text-red-400"
                                : "app-muted"
                          }`}
                        >
                          {row.deltaEstimated1RM === null
                            ? "nincs előzmény"
                            : `${row.deltaEstimated1RM >= 0 ? "+" : ""}${Math.round(row.deltaEstimated1RM * 10) / 10} kg`}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
