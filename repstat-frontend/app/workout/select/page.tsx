"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";

interface WorkoutPlan {
  id: number;
  name: string;
  description: string | null;
}

interface PlanExercise {
  exercise_id: number;
}

interface PlanDay {
  id: number;
  name: string;
  exercises: PlanExercise[];
}

interface WorkoutSession {
  id: number;
}

export default function WorkoutPlanSelectPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [expandedPlanId, setExpandedPlanId] = useState<number | null>(null);
  const [planDays, setPlanDays] = useState<PlanDay[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadPlans() {
      try {
        const data = await apiFetch<WorkoutPlan[]>("/planner/plans", { auth: true });
        setPlans(data);
      } catch (err) {
        console.error("Nem sikerült betölteni a terveket", err);
      } finally {
        setLoading(false);
      }
    }
    loadPlans();
  }, []);

  const togglePlan = async (planId: number) => {
    if (expandedPlanId === planId) {
      setExpandedPlanId(null);
      return;
    }

    try {
      setExpandedPlanId(planId);
      setPlanDays([]);
      const detail = await apiFetch<{ days: PlanDay[] }>(`/planner/plans/${planId}/detail`, { auth: true });
      setPlanDays(detail.days);
    } catch (err) {
      console.error(err);
      alert("Nem sikerült betölteni a terv részleteit.");
    }
  };

  const startDaySession = async (planId: number, day: PlanDay) => {
    try {
      const session = await apiFetch<WorkoutSession>("/workouts/sessions", {
        method: "POST",
        auth: true,
        body: { plan_id: planId, day_id: day.id },
      });
      localStorage.setItem("repstat_active_workout_session_id", String(session.id));
      localStorage.setItem("repstat_active_workout_in_progress", "1");

      const setPromises = day.exercises.map((ex, index) =>
        apiFetch(`/workouts/sessions/${session.id}/sets`, {
          method: "POST",
          auth: true,
          body: {
            exercise_id: ex.exercise_id,
            set_index: index + 1,
            weight: null,
            reps: null,
            rir: null,
          },
        })
      );
      await Promise.all(setPromises);

      router.push(`/workout/${session.id}`);
    } catch (err) {
      console.error(err);
      alert("Hiba az edzés indításakor.");
    }
  };

  return (
    <AppShell title="Edzés indítása" mobileTitle="Terv választása">
      <div className="max-w-xl mx-auto">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="text-lg sm:text-xl font-semibold text-[var(--foreground)] tracking-tight">Terv kiválasztása</h2>
          <button
            type="button"
            onClick={() => router.push("/workout")}
            className="inline-flex items-center justify-center h-9 w-9 app-muted hover:text-[var(--foreground)] transition-colors"
            aria-label="Vissza"
            title="Vissza"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
            </svg>
          </button>
        </div>

        {loading ? null : plans.length === 0 ? (
          <div className="space-y-3">
            <p className="app-muted text-sm">Nincsenek még terveid.</p>
            <button
              type="button"
              onClick={() => router.push("/planner")}
              className="app-btn-secondary text-sm px-3 py-2"
            >
              Új terv létrehozása
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {plans.map((plan) => (
              <div key={plan.id} className="py-3">
                <button
                  onClick={() => togglePlan(plan.id)}
                  className="w-full text-left flex justify-between items-center group"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-xl sm:text-2xl text-[var(--foreground)] group-hover:text-[var(--accent)] transition-colors tracking-tight">
                      {plan.name}
                    </div>
                    {plan.description && <div className="text-sm app-muted mt-1 truncate">{plan.description}</div>}
                  </div>
                  <div className={`app-muted transition-transform duration-200 ${expandedPlanId === plan.id ? "rotate-180 text-[var(--accent)]" : "group-hover:text-[var(--foreground)]"}`}>
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                    </svg>
                  </div>
                </button>

                {expandedPlanId === plan.id && (
                  <div className="mt-3 border-b border-[var(--border)]">
                    <div
                      className="grid w-full"
                      style={{
                        gridTemplateColumns: `repeat(${Math.max(planDays.length, 1)}, minmax(0, 1fr))`,
                      }}
                    >
                      {planDays.map((day) => (
                        <button
                          key={day.id}
                          onClick={() => startDaySession(plan.id, day)}
                          className="w-full py-3 text-sm sm:text-base font-semibold text-center transition-colors border-b-2 text-[var(--foreground)] border-transparent hover:text-[var(--accent-strong)] hover:border-[var(--accent)]/40"
                        >
                          {day.name}
                          <span className="block text-[11px] app-muted font-medium mt-0.5">{day.exercises.length} gyakorlat</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
