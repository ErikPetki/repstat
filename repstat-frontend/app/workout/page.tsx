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
      <div className="space-y-6 max-w-md mx-auto">
        
        {/* Gyors indítás kártya */}
        <button
          onClick={startEmptyWorkout}
          className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 p-6 rounded-2xl font-bold text-xl shadow-lg shadow-emerald-900/20 transition-transform active:scale-95 flex items-center justify-center gap-3"
        >
          <span>⚡️</span>
          Gyors Indítás (Üres)
        </button>

        <div className="space-y-3">
          <h2 className="text-slate-400 text-sm uppercase tracking-wider font-semibold ml-1">
            Saját Tervek
          </h2>
          
          {loading ? (
            <div className="text-center py-8 text-slate-500">Betöltés...</div>
          ) : plans.length === 0 ? (
            <div className="text-slate-500 text-center py-4 bg-slate-900 rounded-xl border border-slate-800">
              Nincsenek még terveid.
            </div>
          ) : (
            <div className="grid gap-3">
              {plans.map((plan) => (
                <div key={plan.id} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                  <button
                    onClick={() => togglePlan(plan.id)}
                    className="w-full text-left p-4 flex justify-between items-center hover:bg-slate-800/50 transition-colors"
                  >
                    <div>
                      <div className="font-semibold text-lg text-slate-100">
                        {plan.name}
                      </div>
                      {plan.description && (
                        <div className="text-sm text-slate-500 mt-1 truncate">
                          {plan.description}
                        </div>
                      )}
                    </div>
                    <div className={`text-slate-500 transition-transform ${expandedPlanId === plan.id ? "rotate-180" : ""}`}>
                      ▼
                    </div>
                  </button>

                  {/* Napok listája (lenyíló) */}
                  {expandedPlanId === plan.id && (
                    <div className="border-t border-slate-800 bg-slate-950/30 p-2 space-y-2">
                      {planDays.length === 0 ? (
                        <p className="text-center text-sm text-slate-500 py-2">Betöltés...</p>
                      ) : (
                        planDays.map(day => (
                          <button
                            key={day.id}
                            onClick={() => startDaySession(plan.id, day)}
                            className="w-full text-left p-3 rounded-lg bg-slate-800 hover:bg-emerald-600 hover:text-white transition-colors flex justify-between items-center group"
                          >
                            <span className="font-medium">{day.name}</span>
                            <span className="text-xs text-slate-500 group-hover:text-emerald-200">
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
