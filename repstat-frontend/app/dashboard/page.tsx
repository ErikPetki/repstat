"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";
import { useDataContext } from "@/contexts/DataProvider";
import { usePlannerContext } from "@/contexts/PlannerContext";

interface WorkoutSession {
  id: number;
}

interface PlanDay {
  id: number;
  name: string;
  order_index: number;
}

interface WorkoutPlanDetail {
  id: number;
  name: string;
  days: PlanDay[];
}

export default function DashboardPage() {
  const router = useRouter();
  const { sessions, refreshSessions } = useDataContext();
  const { plans } = usePlannerContext();

  const [isMounted, setIsMounted] = useState(false);
  const [activeWorkoutSessionId, setActiveWorkoutSessionId] = useState<number | null>(null);
  
  // Modal states
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [planDetail, setPlanDetail] = useState<WorkoutPlanDetail | null>(null);
  const [loadingPlanDetail, setLoadingPlanDetail] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const inProgress = localStorage.getItem("repstat_active_workout_in_progress") === "1";
    if (inProgress) {
      const stored = localStorage.getItem("repstat_active_workout_session_id");
      if (stored) setActiveWorkoutSessionId(Number(stored));
    }
  }, []);

  // --- Stats Calculations ---

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 10) return "Jó reggelt!";
    if (hour < 18) return "Szia!";
    return "Szép estét!";
  }, []);

  const thisWeekCount = useMemo(() => {
    const now = new Date();
    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay() || 7; // Hétfő=1, Vasárnap=7
    startOfWeek.setDate(startOfWeek.getDate() - day + 1);
    startOfWeek.setHours(0, 0, 0, 0);
    
    return sessions.filter(s => new Date(s.session_date) >= startOfWeek).length;
  }, [sessions]);

  const lastSession = useMemo(() => sessions[0] || null, [sessions]);

  const quickStats = useMemo(() => {
    const now = new Date();
    const cutoff = new Date();
    cutoff.setDate(now.getDate() - 30);
    const last30DaysSessions = sessions.filter(s => new Date(s.session_date) >= cutoff);
    
    const weeklyAvg = (last30DaysSessions.length / (30 / 7)).toFixed(1);
    
    // Itt most csak a darabszámot tudjuk egyszerűen, a volument a DataProvider nem tárolja részletesen.
    // Ha a DataProvider-t bővítjük, itt is megjelenhetne a volumen.
    // Helyette mutassuk az elmúlt 30 nap edzésszámát.
    
    return { weeklyAvg, count30d: last30DaysSessions.length };
  }, [sessions]);

  // --- Actions ---

  const startEmptyWorkout = async () => {
    try {
      const session = await apiFetch<WorkoutSession>("/workouts/sessions", {
        method: "POST",
        auth: true,
        body: { plan_id: null },
      });
      localStorage.setItem("repstat_active_workout_session_id", String(session.id));
      localStorage.setItem("repstat_active_workout_in_progress", "1");
      await refreshSessions();
      router.push(`/workout/${session.id}`);
    } catch (err) {
      console.error(err);
      alert("Nem sikerült elindítani az edzést. (Ellenőrizd, hogy a backend fut-e!)");
    }
  };

  const startPlanWorkout = async (planId: number, dayId: number) => {
    try {
      const session = await apiFetch<WorkoutSession>("/workouts/sessions", {
        method: "POST",
        auth: true,
        body: { plan_id: planId, day_id: dayId },
      });
      localStorage.setItem("repstat_active_workout_session_id", String(session.id));
      localStorage.setItem("repstat_active_workout_in_progress", "1");
      await refreshSessions();
      router.push(`/workout/${session.id}`);
    } catch (err) {
      console.error(err);
      alert("Nem sikerült elindítani a tervet.");
    }
  };

  const handlePlanClick = async (planId: number) => {
    setSelectedPlanId(planId);
    setLoadingPlanDetail(true);
    try {
      const detail = await apiFetch<WorkoutPlanDetail>(`/planner/plans/${planId}/detail`, { auth: true });
      setPlanDetail(detail);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingPlanDetail(false);
    }
  };

  return (
    <AppShell title="Dashboard" mobileBrandOnly disableRouteTransition>
      <div className={`space-y-8 max-w-xl mx-auto pb-24 md:pb-0 transition-all duration-500 ease-out ${isMounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}>
        
        {/* 1. Header: Greeting & Weekly Goal */}
        <header className="flex items-end justify-between px-1">
          <div>
            <h1 className="text-3xl font-bold text-[var(--foreground)] tracking-tight">{greeting} 👋</h1>
            <p className="app-muted text-sm font-medium">Jó edzést a mai napra!</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-black text-[var(--accent)] leading-none">{thisWeekCount}</div>
            <div className="text-[10px] font-bold app-muted uppercase tracking-wide">Ezen a héten</div>
          </div>
        </header>

        {/* 2. Smart Action (Hero) */}
        <section>
          {activeWorkoutSessionId ? (
            <button
              onClick={() => router.push(`/workout/${activeWorkoutSessionId}`)}
              className="w-full py-6 rounded-2xl bg-[var(--accent)] text-[var(--bg-elev)] shadow-lg shadow-[var(--accent)]/20 relative overflow-hidden group active:scale-[0.98] transition-all"
            >
              <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
              <div className="relative flex flex-col items-center gap-1">
                <span className="text-xs font-bold uppercase tracking-widest opacity-80">Aktív edzés</span>
                <span className="text-2xl font-black tracking-tight">FOLYTATÁS</span>
              </div>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={startEmptyWorkout}
                className="py-5 px-4 rounded-2xl bg-[var(--bg-elev)] border border-[var(--border)] shadow-sm flex flex-col items-center justify-center gap-2 hover:border-[var(--accent)] hover:text-[var(--accent)] transition-all active:scale-[0.98] group"
              >
                <div className="p-3 rounded-full bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] group-hover:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                    <path fillRule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="font-bold text-sm">Gyors indítás</span>
              </button>

              <button
                onClick={() => setIsPlanModalOpen(true)}
                className="py-5 px-4 rounded-2xl bg-[var(--bg-elev)] border border-[var(--border)] shadow-sm flex flex-col items-center justify-center gap-2 hover:border-[var(--accent)] hover:text-[var(--accent)] transition-all active:scale-[0.98] group"
              >
                <div className="p-3 rounded-full bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] group-hover:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                    <path fillRule="evenodd" d="M5.625 1.5c-1.036 0-1.875.84-1.875 1.875v17.25c0 1.035.84 1.875 1.875 1.875h12.75c1.035 0 1.875-.84 1.875-1.875V12.75A3.75 3.75 0 0 0 16.5 9h-1.875a1.875 1.875 0 0 1-1.875-1.875V5.25A3.75 3.75 0 0 0 9 1.5H5.625ZM7.5 15a.75.75 0 0 1 .75-.75h7.5a.75.75 0 0 1 0 1.5h-7.5A.75.75 0 0 1 7.5 15Zm.75 2.25a.75.75 0 0 0 0 1.5H12a.75.75 0 0 0 0-1.5H8.25Z" clipRule="evenodd" />
                    <path d="M12.971 1.816A5.23 5.23 0 0 1 14.25 5.25v1.875c0 .207.168.375.375.375H16.5a5.23 5.23 0 0 1 3.434 1.279 9.768 9.768 0 0 0-6.963-6.963Z" />
                  </svg>
                </div>
                <span className="font-bold text-sm">Tervből indítás</span>
              </button>
            </div>
          )}
        </section>

        {/* 3. Last Session */}
        {lastSession && (
          <section>
            <div className="flex items-center justify-between mb-2 px-1">
              <h3 className="text-sm font-semibold text-[var(--foreground)]">Legutóbbi edzés</h3>
              <span className="text-xs app-muted">{new Date(lastSession.session_date).toLocaleDateString("hu-HU", { month: 'short', day: 'numeric' })}</span>
            </div>
            <button 
              onClick={() => router.push(`/history/${lastSession.id}`)}
              className="w-full p-4 rounded-xl bg-[color:color-mix(in_oklab,var(--surface)_50%,transparent)] border border-[var(--border)] flex items-center justify-between group hover:bg-[color:color-mix(in_oklab,var(--surface)_80%,transparent)] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[color:color-mix(in_oklab,var(--accent)_15%,transparent)] flex items-center justify-center text-[var(--accent)]">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                    <path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12Zm14.024-.983a1.125 1.125 0 0 1 0 1.966l-5.603 3.113A1.125 1.125 0 0 1 9 15.113V8.887c0-.857.921-1.4 1.671-.983l5.603 3.113Z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="text-left">
                  <div className="font-bold text-[var(--foreground)]">
                    {lastSession.plan_name ? (lastSession.day_name || lastSession.plan_name) : "Szabad edzés"}
                  </div>
                  <div className="text-xs app-muted">{lastSession.plan_name || "Egyéni"}</div>
                </div>
              </div>
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 app-muted group-hover:text-[var(--foreground)] transition-colors">
                <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
              </svg>
            </button>
          </section>
        )}

        {/* 4. Mini Stats */}
        <section className="grid grid-cols-2 gap-4 px-1">
          <div>
            <div className="text-2xl font-bold text-[var(--foreground)]">{quickStats.weeklyAvg}</div>
            <div className="text-[10px] font-bold app-muted uppercase tracking-wide">Heti átlag</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-[var(--foreground)]">{quickStats.count30d}</div>
            <div className="text-[10px] font-bold app-muted uppercase tracking-wide">Edzés (30 nap)</div>
          </div>
        </section>
      </div>

      {/* Plan Selection Modal */}
      {isPlanModalOpen && (
        <div 
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={() => {
            setIsPlanModalOpen(false);
            setSelectedPlanId(null);
            setPlanDetail(null);
          }}
        >
          <div 
            className="bg-[var(--bg-elev)] border border-[var(--border)] w-full max-w-md rounded-2xl overflow-hidden shadow-2xl animate-in slide-in-from-bottom-10 duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-[var(--border)] flex items-center justify-between">
              <h3 className="font-bold text-lg text-[var(--foreground)]">
                {selectedPlanId ? (planDetail ? planDetail.name : "Betöltés...") : "Válassz tervet"}
              </h3>
              <button onClick={() => setIsPlanModalOpen(false)} className="p-1 app-muted hover:text-[var(--foreground)]">✕</button>
            </div>
            
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {!selectedPlanId ? (
                <div className="space-y-1">
                  {plans.length === 0 ? (
                    <p className="p-4 text-center app-muted text-sm">Nincsenek még terveid.</p>
                  ) : (
                    plans.map(plan => (
                      <button
                        key={plan.id}
                        onClick={() => handlePlanClick(plan.id)}
                        className="w-full p-3 text-left rounded-xl hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] transition-colors flex items-center justify-between group"
                      >
                        <span className="font-semibold text-[var(--foreground)]">{plan.name}</span>
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 app-muted group-hover:text-[var(--accent)]">
                          <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                        </svg>
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <div>
                  {loadingPlanDetail ? (
                    <div className="p-4 space-y-3">
                      <div className="h-10 rounded-lg bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" />
                      <div className="h-10 rounded-lg bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" />
                    </div>
                  ) : planDetail ? (
                    <div className="space-y-1">
                      <button
                        onClick={() => { setSelectedPlanId(null); setPlanDetail(null); }}
                        className="w-full p-2 text-left text-xs font-bold app-muted uppercase tracking-wide hover:text-[var(--foreground)] mb-2"
                      >
                        ← Vissza a tervekhez
                      </button>
                      {planDetail.days.sort((a,b) => a.order_index - b.order_index).map(day => (
                        <button
                          key={day.id}
                          onClick={() => startPlanWorkout(planDetail.id, day.id)}
                          className="w-full p-4 text-left rounded-xl bg-[var(--accent)] text-[var(--bg-elev)] font-bold shadow-md mb-2 active:scale-[0.98] transition-transform"
                        >
                          {day.name} indítása
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="p-4 text-center text-red-400 text-sm">Hiba a terv betöltésekor.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
