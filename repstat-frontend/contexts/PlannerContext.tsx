"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";

export interface WorkoutPlan {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
}

export interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
  is_strength_exercise: boolean;
}

export interface MuscleGroup {
  id: number;
  name: string;
}

interface PlannerContextType {
  plans: WorkoutPlan[];
  exercises: Exercise[];
  muscleGroups: MuscleGroup[];
  loading: boolean;
  refreshPlans: () => Promise<void>;
  refreshExercises: () => Promise<void>;
}

const PlannerContext = createContext<PlannerContextType | undefined>(undefined);

export function PlannerProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshPlans = useCallback(async () => {
    try {
      // Itt nem állítjuk a loading-ot true-ra, hogy ne villogjon a menü frissítéskor
      const data = await apiFetch<WorkoutPlan[]>("/planner/plans", { auth: true });
      setPlans(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isAuthError =
        message.includes("Nem sikerült hitelesíteni a felhasználót") ||
        message.includes("API error: 401") ||
        message.includes("401");

      if (isAuthError) {
        router.push("/login");
        return;
      }

      if (!isAuthError) {
        console.error("Nem sikerült betölteni a terveket a menühöz.", error);
      }
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, [router]);

  const refreshExercises = useCallback(async () => {
    try {
      const [exercisesData, muscleGroupsData] = await Promise.all([
        apiFetch<Exercise[]>("/exercises", { auth: true }),
        apiFetch<MuscleGroup[]>("/exercises/muscle-groups", { auth: true }),
      ]);
      setExercises(exercisesData);
      setMuscleGroups(muscleGroupsData);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("401") || message.includes("Nem sikerült hitelesíteni")) {
        router.push("/login");
        return;
      }
      console.error("Nem sikerült betölteni a gyakorlatokat.", error);
    }
  }, [router]);

  useEffect(() => {
    const isPublicRoute = pathname === "/login" || pathname === "/register";
    if (isPublicRoute) {
      setPlans([]);
      setExercises([]);
      setMuscleGroups([]);
      setLoading(false);
      return;
    }
    // Párhuzamosan indítjuk a lekéréseket
    Promise.all([refreshPlans(), refreshExercises()]);
  }, [pathname, refreshPlans, refreshExercises]);

  return (
    <PlannerContext.Provider value={{ plans, exercises, muscleGroups, loading, refreshPlans, refreshExercises }}>
      {children}
    </PlannerContext.Provider>
  );
}

export function usePlannerContext() {
  const context = useContext(PlannerContext);
  if (context === undefined) {
    throw new Error("usePlannerContext must be used within a PlannerProvider");
  }
  return context;
}
