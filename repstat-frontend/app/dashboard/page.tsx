"use client";

import Link from "next/link";
import { useMemo, useState, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useDataContext } from "@/contexts/DataProvider";
import { apiFetch } from "@/lib/api";

interface LastWorkoutSummary {
  id: number;
  session_date: string;
  plan_name?: string | null;
  day_name?: string | null;
  volume: number;
  pr_count: number;
  exercise_count: number;
  next_plan_id?: number | null;
  next_day_id?: number | null;
  next_day_name?: string | null;
}

function getRelativeTime(dateStr: string) {
  const date = new Date(dateStr);
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - date.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Ma";
  if (diffDays === 1) return "Tegnap";
  if (diffDays < 7) return `${diffDays} napja`;
  return date.toLocaleDateString("hu-HU", { month: "short", day: "numeric" });
}

interface DashboardStats {
  current_streak_weeks: number;
  weekly_volume: number;
  weekly_pr_count: number;
  weekly_workout_count: number;
}

export default function DashboardPage() {
  const { sessions } = useDataContext();
  const [lastWorkoutSummary, setLastWorkoutSummary] = useState<LastWorkoutSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    async function loadSummary() {
      try {
        const data = await apiFetch<LastWorkoutSummary | null>("/analytics/last-workout-summary", { auth: true });
        setLastWorkoutSummary(data);
      } catch (e) {
        console.error(e);
      } finally {
        setSummaryLoading(false);
      }
    }
    loadSummary();

    async function loadStats() {
      try {
        const data = await apiFetch<DashboardStats>("/analytics/dashboard-stats", { auth: true });
        setStats(data);
      } catch (e) {
        console.error(e);
      }
    }
    loadStats();
  }, []);

  const weeklyGoal = 4;
  
  const weeklyRhythm = useMemo(() => {
    const now = new Date();
    const currentDay = now.getDay() || 7; 
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(now.getDate() - currentDay + 1);

    const days = [];
    const dayLabels = ["H", "K", "Sz", "Cs", "P", "Sz", "V"];

    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(d.getDate() + i);
      
      const hasWorkout = sessions.some(s => {
        const sd = new Date(s.session_date);
        return sd.getDate() === d.getDate() && 
               sd.getMonth() === d.getMonth() && 
               sd.getFullYear() === d.getFullYear();
      });

      days.push({
        label: dayLabels[i],
        hasWorkout,
        isToday: i === (currentDay - 1)
      });
    }
    return days;
  }, [sessions]);

  const currentWeekWorkouts = weeklyRhythm.filter(d => d.hasWorkout).length;
  const progressPercentage = Math.min(100, (currentWeekWorkouts / weeklyGoal) * 100);

  return (
    <AppShell title="Dashboard" mobileTitle="Dashboard">
      <div className="space-y-8">
        
        <section>
          {stats && stats.current_streak_weeks > 0 && (
            <div className="flex justify-center mb-6 -mt-2 animate-in fade-in duration-500">
              <span className="text-xs font-bold text-orange-500/90 flex items-center gap-1.5">🔥 {stats.current_streak_weeks} hetes sorozat</span>
            </div>
          )}

          {/* Weekly Goal */}
          <div className="mb-6 rounded-xl bg-gradient-to-br from-indigo-500/10 to-transparent p-4 relative overflow-hidden">
            <div className="flex justify-between items-end mb-4">
              <h3 className="text-sm font-bold text-[var(--foreground)]">Heti cél</h3>
              <span className="text-xs font-medium app-muted">
                <span className="text-indigo-500 font-bold">{currentWeekWorkouts}</span>
                <span className="opacity-60"> / {weeklyGoal} edzés</span>
              </span>
            </div>
            
            <div className="flex justify-between items-center mb-4 px-1">
               {weeklyRhythm.map((day, i) => (
                 <div key={i} className="flex flex-col items-center gap-2">
                   <div className={`w-2.5 h-2.5 rounded-full transition-all ${
                     day.hasWorkout 
                       ? "bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.6)] scale-110" 
                       : "bg-indigo-500/10"
                   } ${day.isToday && !day.hasWorkout ? "ring-1 ring-indigo-500/40" : ""}`} />
                   <span className={`text-[9px] font-bold uppercase ${day.isToday ? "text-indigo-500" : "app-muted opacity-50"}`}>{day.label}</span>
                 </div>
               ))}
            </div>

            {stats && (
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] app-muted uppercase tracking-wider font-semibold block mb-0.5">Volumen</span>
                  <span className="text-sm font-bold text-[var(--foreground)]">{Math.round(stats.weekly_volume).toLocaleString("hu-HU")} kg</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] app-muted uppercase tracking-wider font-semibold block mb-0.5">Rekordok</span>
                  <span className="text-sm font-bold text-[var(--foreground)]">{stats.weekly_pr_count} db</span>
                </div>
              </div>
            )}
          </div>

          {/* Workout Hub Card */}
          {summaryLoading ? (
            <div className="h-48 w-full rounded-xl bg-[color:color-mix(in_oklab,var(--surface)_50%,transparent)] animate-pulse border border-[var(--border)]" />
          ) : (
            <div className="rounded-xl bg-gradient-to-br from-emerald-500/10 to-transparent overflow-hidden border border-[var(--border)]/50 shadow-sm">
              {/* Top: Last Workout Context */}
              {lastWorkoutSummary ? (
                <Link 
                  href={`/history/${lastWorkoutSummary.id}?from=dashboard`}
                  className="block p-5 hover:bg-[var(--surface)]/5 transition-colors relative group"
                >
                    <div className="flex justify-between items-start mb-2">
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-500 mb-0.5">
                                Legutóbb • {getRelativeTime(lastWorkoutSummary.session_date)}
                            </p>
                            <h3 className="text-lg font-bold text-[var(--foreground)]">
                                {lastWorkoutSummary.plan_name ? `${lastWorkoutSummary.plan_name} ${lastWorkoutSummary.day_name ? `- ${lastWorkoutSummary.day_name}` : ""}` : "Szabad edzés"}
                            </h3>
                        </div>
                        <div className="text-[var(--muted)] group-hover:text-[var(--foreground)] transition-colors">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                                <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" />
                            </svg>
                        </div>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                         <span className="font-medium text-[var(--foreground)]">{Math.round(lastWorkoutSummary.volume).toLocaleString("hu-HU")} kg <span className="app-muted font-normal">volumen</span></span>
                         <span className="font-medium text-[var(--foreground)]">{lastWorkoutSummary.exercise_count} <span className="app-muted font-normal">gyakorlat</span></span>
                         {lastWorkoutSummary.pr_count > 0 && (
                             <span className="font-bold text-amber-500">{lastWorkoutSummary.pr_count} PR 🏆</span>
                         )}
                    </div>
                </Link>
              ) : (
                <div className="p-5 text-center app-muted text-sm">
                    Még nincs rögzített edzésed.
                </div>
              )}

              {/* Divider */}
              <div className="h-px w-full bg-[var(--border)]/50" />

              {/* Bottom: Start Button */}
              <Link 
                href="/planner"
                className="block w-full p-5 bg-gradient-to-r from-emerald-500/10 to-transparent hover:from-emerald-500/20 transition-colors group"
              >
                <div className="flex items-center justify-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-emerald-500/20 to-transparent text-emerald-500 flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm border border-emerald-500/20">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                          <path fillRule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z" clipRule="evenodd" />
                        </svg>
                    </div>
                    <div className="text-left">
                        <p className="text-[10px] font-bold uppercase tracking-wider app-muted">Következő</p>
                        <p className="text-xl font-bold text-emerald-500">
                            {lastWorkoutSummary?.next_day_name 
                              ? `Indítás: ${lastWorkoutSummary.next_day_name}` 
                              : "Edzés indítása"
                            }
                        </p>
                    </div>
                </div>
              </Link>
            </div>
          )}
        </section>

      </div>
    </AppShell>
  );
}
