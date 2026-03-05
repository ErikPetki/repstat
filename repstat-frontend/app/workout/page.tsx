"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";

// --- Típusok a Tervekhez ---

interface WorkoutPlan {
  id: number;
  name: string;
  description: string | null;
}

interface PlanExercise {
  id: number;
  exercise_id: number;
  order_index: number;
  target_sets: number | null;
  target_reps: number | null;
}

interface PlanDay {
  id: number;
  name: string;
  exercises: PlanExercise[];
}

interface WorkoutSession {
  id: number;
}

export default function WorkoutStartPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [expandedPlanId, setExpandedPlanId] = useState<number | null>(null);
  const [planDays, setPlanDays] = useState<PlanDay[]>([]); // Az éppen lenyitott terv napjai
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

  const startEmptyWorkout = async () => {
    try {
      const session = await apiFetch<WorkoutSession>("/workouts/sessions", {
        method: "POST",
        auth: true,
        body: { plan_id: null },
      });
      localStorage.setItem("repstat_active_workout_session_id", String(session.id));
      localStorage.setItem("repstat_active_workout_in_progress", "1");
      router.push(`/workout/${session.id}`);
    } catch (err) {
      console.error(err);
      alert("Nem sikerült elindítani az edzést. (Ellenőrizd, hogy a backend fut-e!)");
    }
  };

  const togglePlan = async (planId: number) => {
    if (expandedPlanId === planId) {
      setExpandedPlanId(null);
      return;
    }

    try {
      setExpandedPlanId(planId);
      setPlanDays([]); // Töltés jelzése (üres lista)
      
      // Lekérjük a terv részleteit (napok és gyakorlatok)
      const detail = await apiFetch<{ days: PlanDay[] }>(`/planner/plans/${planId}/detail`, { auth: true });
      setPlanDays(detail.days);
    } catch (err) {
      console.error(err);
      alert("Nem sikerült betölteni a terv részleteit.");
    }
  };

  const startDaySession = async (planId: number, day: PlanDay) => {
    try {
      // 1. Létrehozzuk az edzést (Session)
      const session = await apiFetch<WorkoutSession>("/workouts/sessions", {
        method: "POST",
        auth: true,
        body: { plan_id: planId, day_id: day.id },
      });
      localStorage.setItem("repstat_active_workout_session_id", String(session.id));
      localStorage.setItem("repstat_active_workout_in_progress", "1");

      // 2. Átmásoljuk a gyakorlatokat (Sets)
      // Párhuzamosan küldjük a kéréseket a gyorsaság érdekében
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
            // Itt később átadhatnánk a target_sets / target_reps infót is jegyzetként
          }
        })
      );

      await Promise.all(setPromises);

      // 3. Átirányítás
      router.push(`/workout/${session.id}`);
    } catch (err) {
      console.error(err);
      alert("Hiba az edzés indításakor.");
    }
  };

  return (
    <AppShell title="Edzés Indítása">
      <div className="space-y-8 max-w-md mx-auto">
        
        {/* Gyors indítás */}
        <div>
          <button
            onClick={startEmptyWorkout}
            className="w-full py-4 app-btn-primary text-lg flex items-center justify-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
              <path strokeLinecap="round" strokeLinejoin="round" d="m3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z" />
            </svg>
            Gyors Indítás (Üres)
          </button>
        </div>

        <div className="space-y-4">
          <h2 className="app-section-label">
            Saját Tervek
          </h2>
          
          {loading ? (
            <div className="text-center py-8 text-slate-500">Betöltés...</div>
          ) : plans.length === 0 ? (
            <div className="app-muted text-sm">
              Nincsenek még terveid.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {plans.map((plan) => (
                <div key={plan.id} className="py-4">
                  <button
                    onClick={() => togglePlan(plan.id)}
                    className="w-full text-left flex justify-between items-center group"
                  >
                    <div>
                      <div className="font-semibold text-lg text-[var(--foreground)] group-hover:text-[var(--accent)] transition-colors">
                        {plan.name}
                      </div>
                      {plan.description && (
                        <div className="text-sm app-muted mt-1 truncate">
                          {plan.description}
                        </div>
                      )}
                    </div>
                    <div className={`app-muted transition-transform duration-200 ${expandedPlanId === plan.id ? "rotate-180 text-[var(--accent)]" : "group-hover:text-[var(--foreground)]"}`}>
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                      </svg>
                    </div>
                  </button>

                  {/* Napok listája (lenyíló) */}
                  {expandedPlanId === plan.id && (
                    <div className="mt-4 pl-4 space-y-2 border-l-2 border-[var(--border)]">
                      {planDays.length === 0 ? (
                        <p className="text-sm app-muted py-1">Betöltés...</p>
                      ) : (
                        planDays.map(day => (
                          <button
                            key={day.id}
                            onClick={() => startDaySession(plan.id, day)}
                            className="w-full text-left py-3 px-3 rounded-lg hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)] transition-colors flex justify-between items-center group"
                          >
                            <span className="font-medium text-[var(--foreground)]">{day.name}</span>
                            <span className="text-xs app-muted group-hover:text-[var(--accent)]">
                              {day.exercises.length} gyakorlat
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
