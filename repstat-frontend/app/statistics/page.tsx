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

interface WeeklyBucket {
  label: string;
  count: number;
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

export default function StatisticsPage() {
  const [sessions, setSessions] = useState<WorkoutSessionRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadSessions() {
      try {
        setLoading(true);
        const data = await apiFetch<WorkoutSessionRead[]>("/workouts/sessions", {
          auth: true,
          cache: "no-store",
        });
        setSessions(data);
      } catch (loadError) {
        console.error(loadError);
        setError("Nem sikerült betölteni a statisztikákat.");
      } finally {
        setLoading(false);
      }
    }

    loadSessions();
  }, []);

  const stats = useMemo(() => {
    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(now.getDate() - 30);

    const total = sessions.length;
    const inLast30Days = sessions.filter((session) => new Date(session.session_date) >= thirtyDaysAgo).length;
    const inThisMonth = sessions.filter((session) => {
      const date = new Date(session.session_date);
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    }).length;

    const activeDaysThisMonth = new Set(
      sessions
        .map((session) => new Date(session.session_date))
        .filter((date) => date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth())
        .map((date) => toDateKey(date))
    ).size;

    const sorted = [...sessions].sort(
      (a, b) => new Date(b.session_date).getTime() - new Date(a.session_date).getTime()
    );
    const latestSessionDate = sorted[0]?.session_date ?? null;

    const weekStartNow = startOfWeek(now);
    const weeklyBuckets: WeeklyBucket[] = Array.from({ length: 6 }).map((_, index) => {
      const from = new Date(weekStartNow);
      from.setDate(weekStartNow.getDate() - (5 - index) * 7);
      const to = new Date(from);
      to.setDate(from.getDate() + 6);
      to.setHours(23, 59, 59, 999);

      const count = sessions.filter((session) => {
        const date = new Date(session.session_date);
        return date >= from && date <= to;
      }).length;

      const label = `${from.toLocaleDateString("hu-HU", { month: "short", day: "numeric" })}`;
      return { label, count };
    });

    const maxWeekly = Math.max(...weeklyBuckets.map((bucket) => bucket.count), 1);

    return {
      total,
      inLast30Days,
      inThisMonth,
      activeDaysThisMonth,
      latestSessionDate,
      weeklyBuckets,
      maxWeekly,
    };
  }, [sessions]);

  return (
    <AppShell title="Statisztika">
      <div className="space-y-6">
        {error && (
          <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="app-surface p-4 space-y-2 animate-pulse">
                  <div className="h-3 w-28 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_85%,transparent)]" />
                  <div className="h-7 w-16 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_85%,transparent)]" />
                </div>
              ))}
            </div>
            <div className="app-surface p-4 animate-pulse">
              <div className="h-40 w-full rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_85%,transparent)]" />
            </div>
          </div>
        ) : (
          <>
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <article className="app-surface p-4">
                <p className="text-xs app-muted uppercase tracking-wide">Összes edzés</p>
                <p className="mt-2 text-3xl font-bold text-[var(--foreground)]">{stats.total}</p>
              </article>
              <article className="app-surface p-4">
                <p className="text-xs app-muted uppercase tracking-wide">Ebben a hónapban</p>
                <p className="mt-2 text-3xl font-bold text-[var(--foreground)]">{stats.inThisMonth}</p>
              </article>
              <article className="app-surface p-4">
                <p className="text-xs app-muted uppercase tracking-wide">Utolsó 30 nap</p>
                <p className="mt-2 text-3xl font-bold text-[var(--foreground)]">{stats.inLast30Days}</p>
              </article>
              <article className="app-surface p-4">
                <p className="text-xs app-muted uppercase tracking-wide">Aktív napok (hó)</p>
                <p className="mt-2 text-3xl font-bold text-[var(--foreground)]">{stats.activeDaysThisMonth}</p>
              </article>
            </section>

            <section className="app-surface p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-[var(--foreground)]">Utolsó 6 hét</h2>
                {stats.latestSessionDate && (
                  <span className="text-xs app-muted">
                    Legutóbbi:{" "}
                    {new Date(stats.latestSessionDate).toLocaleDateString("hu-HU", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {stats.weeklyBuckets.map((bucket) => {
                  const widthPercent = Math.max(8, Math.round((bucket.count / stats.maxWeekly) * 100));
                  return (
                    <div key={bucket.label} className="grid grid-cols-[72px_1fr_auto] items-center gap-3">
                      <span className="text-xs app-muted">{bucket.label}</span>
                      <div className="h-2 rounded-full bg-[color:color-mix(in_oklab,var(--surface-strong)_80%,transparent)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${bucket.count === 0 ? 0 : widthPercent}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-[var(--foreground)]">{bucket.count}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
