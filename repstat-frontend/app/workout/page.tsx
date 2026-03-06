"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";

interface WorkoutSession {
  id: number;
}

export default function WorkoutStartPage() {
  const router = useRouter();
  const [activeWorkoutSessionId] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    const inProgress = localStorage.getItem("repstat_active_workout_in_progress") === "1";
    if (!inProgress) return null;
    const stored = localStorage.getItem("repstat_active_workout_session_id");
    const parsed = Number(stored);
    return Number.isNaN(parsed) ? null : parsed;
  });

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

  return (
    <AppShell title="Edzés Indítása" mobileBrandOnly>
      <div className="space-y-4 max-w-xl mx-auto pb-20 md:pb-0">
        {activeWorkoutSessionId !== null && (
          <button
            onClick={() => router.push(`/workout/${activeWorkoutSessionId}`)}
            className="w-full py-4 app-btn-primary text-lg"
          >
            Edzés folytatása
          </button>
        )}
        <button
          onClick={() => router.push("/workout/select")}
          className="w-full py-4 app-btn-secondary text-lg"
        >
          Tervből indítás
        </button>
      </div>

      <div className="md:hidden fixed left-4 right-4 z-30" style={{ bottom: "calc(56px + env(safe-area-inset-bottom) + 10px)" }}>
        <button
          onClick={startEmptyWorkout}
          className="w-full py-3 app-btn-primary text-base"
        >
          Gyors indítás
        </button>
      </div>
    </AppShell>
  );
}
