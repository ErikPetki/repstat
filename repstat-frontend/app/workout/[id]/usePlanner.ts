import { useState, useEffect, useMemo } from "react";
import { apiFetch } from "@/lib/api";

// --- Típusdefiníciók (ezeket a page.tsx-ből átemelhetjük) ---

export interface WorkoutPlan {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
}

export interface PlanDay {
  id: number;
  plan_id: number;
  name: string;
  order_index: number;
}

export interface PlanExercise {
  id: number;
  day_id: number;
  exercise_id: number;
  order_index: number;
  target_sets: number | null;
  target_reps: number | null;
  notes: string | null;
  superset_group_id: number | null;
}

export interface PlanDayWithExercises extends PlanDay {
  exercises: PlanExercise[];
}

export interface WorkoutPlanDetail extends WorkoutPlan {
  days: PlanDayWithExercises[];
}

export interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
}

export interface MuscleGroup {
  id: number;
  name: string;
}

// --- A Custom Hook ---

export function usePlanner() {
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [selectedPlanDetail, setSelectedPlanDetail] =
    useState<WorkoutPlanDetail | null>(null);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const muscleGroupsById = useMemo(
    () => new Map(muscleGroups.map((mg) => [mg.id, mg.name])),
    [muscleGroups]
  );

  // Alapadatok betöltése
  useEffect(() => {
    async function loadBaseData() {
      try {
        setLoading(true);
        setError(null);

        const [plansData, exercisesData, muscleGroupsData] = await Promise.all([
          apiFetch<WorkoutPlan[]>("/planner/plans", { auth: true }),
          apiFetch<Exercise[]>("/exercises", { auth: true }),
          apiFetch<MuscleGroup[]>("/exercises/muscle-groups", { auth: true }),
        ]);

        setPlans(plansData);
        setAllExercises(exercisesData);
        setMuscleGroups(muscleGroupsData);
        if (plansData.length > 0 && !selectedPlanId) {
          setSelectedPlanId(plansData[0].id);
        }
      } catch (loadError) {
        console.error(loadError);
        setError("Nem sikerült betölteni a planner adatokat.");
      } finally {
        setLoading(false);
      }
    }

    loadBaseData();
  }, []); // Ezt csak egyszer futtatjuk

  // Terv részleteinek betöltése, ha változik a kiválasztott ID
  const refetchPlanDetail = async (planId: number) => {
    try {
      setError(null);
      const detail = await apiFetch<WorkoutPlanDetail>(
        `/planner/plans/${planId}/detail`,
        { auth: true }
      );
      setSelectedPlanDetail(detail);
    } catch (loadError) {
      console.error(loadError);
      setError("Nem sikerült betölteni a kiválasztott terv részleteit.");
    }
  };

  useEffect(() => {
    if (selectedPlanId) {
      refetchPlanDetail(selectedPlanId);
    } else {
      setSelectedPlanDetail(null);
    }
  }, [selectedPlanId]);

  const performActionAndRefetch = async (action: () => Promise<any>) => {
    try {
      setSaving(true);
      setError(null);
      await action();
      if (selectedPlanId) {
        await refetchPlanDetail(selectedPlanId);
      }
      // A tervek listáját is frissíthetjük, ha pl. egy tervet törlünk/létrehozunk
      const plansData = await apiFetch<WorkoutPlan[]>("/planner/plans", { auth: true });
      setPlans(plansData);
      if (action.toString().includes('DELETE') && !plansData.some(p => p.id === selectedPlanId)) {
        setSelectedPlanId(plansData.length > 0 ? plansData[0].id : null);
      }
    } catch (err) {
      console.error(err);
      // A hibaüzenetet a hívó oldalon specifikusabban is beállíthatjuk
      setError("Hiba történt a művelet során.");
    } finally {
      setSaving(false);
    }
  };

  return {
    // Állapotok
    plans,
    selectedPlanId,
    selectedPlanDetail,
    allExercises,
    muscleGroupsById,
    loading,
    saving,
    error,

    // Állapotkezelők
    setSelectedPlanId,
    setError,

    // Wrapper a műveletekhez
    performActionAndRefetch,
  };
}