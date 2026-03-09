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
const CONTEXT_STALE_MS = 2 * 60 * 1000;

export function PlannerProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoadedProtectedData, setHasLoadedProtectedData] = useState(false);
  const [plansFetchedAt, setPlansFetchedAt] = useState<number | null>(null);
  const [exercisesFetchedAt, setExercisesFetchedAt] = useState<number | null>(null);

  const shouldUseCache = useCallback((fetchedAt: number | null) => {
    if (fetchedAt === null) return false;
    return Date.now() - fetchedAt < CONTEXT_STALE_MS;
  }, []);

  const loadPlans = useCallback(async (force = false) => {
    if (!force && shouldUseCache(plansFetchedAt)) return;
    try {
      // Itt nem állítjuk a loading-ot true-ra, hogy ne villogjon a menü frissítéskor
      const data = await apiFetch<WorkoutPlan[]>("/planner/plans", { auth: true });
      setPlans(data);
      setPlansFetchedAt(Date.now());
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
    }
  }, [plansFetchedAt, router, shouldUseCache]);

  const loadExercises = useCallback(async (force = false) => {
    if (!force && shouldUseCache(exercisesFetchedAt)) return;
    try {
      const [exercisesData, muscleGroupsData] = await Promise.all([
        apiFetch<Exercise[]>("/exercises", { auth: true }),
        apiFetch<MuscleGroup[]>("/exercises/muscle-groups", { auth: true }),
      ]);
      setExercises(exercisesData);
      setMuscleGroups(muscleGroupsData);
      setExercisesFetchedAt(Date.now());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("401") || message.includes("Nem sikerült hitelesíteni")) {
        router.push("/login");
        return;
      }
      console.error("Nem sikerült betölteni a gyakorlatokat.", error);
    }
  }, [exercisesFetchedAt, router, shouldUseCache]);

  const refreshPlans = useCallback(async () => {
    await loadPlans(true);
  }, [loadPlans]);

  const refreshExercises = useCallback(async () => {
    await loadExercises(true);
  }, [loadExercises]);

  useEffect(() => {
    const isPublicRoute = pathname === "/login" || pathname === "/register";
    if (isPublicRoute) {
      setPlans([]);
      setExercises([]);
      setMuscleGroups([]);
      setLoading(false);
      setHasLoadedProtectedData(false);
      setPlansFetchedAt(null);
      setExercisesFetchedAt(null);
      return;
    }

    let isCancelled = false;
    async function ensureProtectedData() {
      if (!hasLoadedProtectedData) {
        setLoading(true);
      }
      await Promise.all([loadPlans(false), loadExercises(false)]);
      if (!isCancelled) {
        setHasLoadedProtectedData(true);
        setLoading(false);
      }
    }
    ensureProtectedData();

    return () => {
      isCancelled = true;
    };
  }, [hasLoadedProtectedData, loadExercises, loadPlans, pathname]);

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
