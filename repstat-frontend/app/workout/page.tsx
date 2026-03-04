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
            className="w-full py-4 rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-900 dark:hover:bg-emerald-400 font-bold text-lg shadow-lg shadow-emerald-900/20 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
              <path strokeLinecap="round" strokeLinejoin="round" d="m3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z" />
            </svg>
            Gyors Indítás (Üres)
          </button>
        </div>

        <div className="space-y-4">
          <h2 className="text-slate-500 dark:text-slate-400 text-sm uppercase tracking-wider font-semibold">
            Saját Tervek
          </h2>
          
          {loading ? (
            <div className="text-center py-8 text-slate-500">Betöltés...</div>
          ) : plans.length === 0 ? (
            <div className="text-slate-500 text-sm">
              Nincsenek még terveid.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {plans.map((plan) => (
                <div key={plan.id} className="py-4">
                  <button
                    onClick={() => togglePlan(plan.id)}
                    className="w-full text-left flex justify-between items-center group"
                  >
                    <div>
                      <div className="font-semibold text-lg text-slate-900 dark:text-slate-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                        {plan.name}
                      </div>
                      {plan.description && (
                        <div className="text-sm text-slate-500 mt-1 truncate">
                          {plan.description}
                        </div>
                      )}
                    </div>
                    <div className={`text-slate-400 dark:text-slate-600 transition-transform duration-200 ${expandedPlanId === plan.id ? "rotate-180 text-emerald-500" : "group-hover:text-slate-600 dark:group-hover:text-slate-400"}`}>
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                      </svg>
                    </div>
                  </button>

                  {/* Napok listája (lenyíló) */}
                  {expandedPlanId === plan.id && (
                    <div className="mt-4 pl-4 space-y-2 border-l-2 border-slate-200 dark:border-slate-800">
                      {planDays.length === 0 ? (
                        <p className="text-sm text-slate-500 py-1">Betöltés...</p>
                      ) : (
                        planDays.map(day => (
                          <button
                            key={day.id}
                            onClick={() => startDaySession(plan.id, day)}
                            className="w-full text-left py-3 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors flex justify-between items-center group"
                          >
                            <span className="font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white">{day.name}</span>
                            <span className="text-xs text-slate-500 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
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
