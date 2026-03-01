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

interface WorkoutSession {
  id: number;
}

export default function WorkoutStartPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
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

  const startPlan = async (planId: number) => {
    try {
      const session = await apiFetch<WorkoutSession>("/workouts/sessions", {
        method: "POST",
        auth: true,
        body: { plan_id: planId },
      });
      router.push(`/workout/${session.id}`);
    } catch (err) {
      console.error(err);
      alert("Nem sikerült elindítani a tervet.");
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
                <button
                  key={plan.id}
                  onClick={() => startPlan(plan.id)}
                  className="w-full text-left bg-slate-900 border border-slate-800 hover:border-emerald-500/50 p-4 rounded-xl transition-all active:scale-[0.98] group"
                >
                  <div className="font-semibold text-lg text-slate-100 group-hover:text-emerald-400 transition-colors">
                    {plan.name}
                  </div>
                  {plan.description && (
                    <div className="text-sm text-slate-500 mt-1 truncate">
                      {plan.description}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}