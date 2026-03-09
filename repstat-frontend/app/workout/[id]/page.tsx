"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { ActiveWorkoutLogger } from "@/components/workout/ActiveWorkoutLogger";
import { AppShell, useAppShellMobileMenu } from "@/components/layout/AppShell";
import { useDataContext } from "@/contexts/DataProvider";

// --- Típusok ---

interface WorkoutSet {
  id: number;
  session_id?: number;
  exercise_id: number;
  exercise_name?: string;
  plan_order_index?: number | null;
  target_sets?: number | null;
  target_reps?: number | null;
  target_reps_min?: number | null;
  target_reps_max?: number | null;
  target_rir?: number | null;
  target_rest_seconds?: number | null;
  set_index: number;
  weight: number | null;
  reps: number | null;
  rir: number | null;
  superset_group_id: number | null;
  notes: string | null;
}

interface WorkoutSessionDetail {
  session: {
    id: number;
    session_date: string;
    notes: string | null;
    plan_name?: string | null;
    day_name?: string | null;
  };
  sets: WorkoutSet[];
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
}

interface PendingSetDelete {
  set: WorkoutSet;
  exerciseName: string;
}

interface ExerciseEntry {
  exerciseId: number;
  name: string;
  planOrder: number | null;
  supersetGroupId: number | null;
  targetSets: number | null;
  targetReps: number | null;
  targetRepsMin: number | null;
  targetRepsMax: number | null;
  targetRir: number | null;
  targetRestSeconds: number | null;
  sets: WorkoutSet[];
}

interface ExerciseStep {
  id: string;
  displayName: string;
  entries: ExerciseEntry[];
}

// --- Komponens ---

function MobileMenuTrigger() {
  const openMobileMenu = useAppShellMobileMenu();
  if (!openMobileMenu) return null;

  return (
    <button
      type="button"
      onClick={openMobileMenu}
      className="md:hidden inline-flex items-center justify-center h-8 w-8 rounded-md app-muted hover:text-[var(--foreground)] active:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] transition-colors"
      aria-label="Navigációs menü megnyitása"
      title="Menü"
    >
      <span className="sr-only">Menü megnyitása</span>
      <div className="space-y-0.5">
        <span className="block w-4 h-[2px] bg-current" />
        <span className="block w-4 h-[2px] bg-current" />
        <span className="block w-4 h-[2px] bg-current" />
      </div>
    </button>
  );
}

export default function ActiveWorkoutPage() {
  const params = useParams<{ id: string }>();
  const sessionId = Number(params.id);
  const router = useRouter();
  const { refreshSessions } = useDataContext();

  const [detail, setDetail] = useState<WorkoutSessionDetail | null>(null);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(0); // Fókusz módhoz
  const [loading, setLoading] = useState(true);
  const [isExerciseMenuOpen, setIsExerciseMenuOpen] = useState(false);
  const [isFinishSummaryOpen, setIsFinishSummaryOpen] = useState(false);
  const [isFinishingWorkout, setIsFinishingWorkout] = useState(false);
  const [isAddExerciseOpen, setIsAddExerciseOpen] = useState(false);
  const [exerciseSearch, setExerciseSearch] = useState("");
  const [pendingDelete, setPendingDelete] = useState<PendingSetDelete | null>(null);
  const pendingDeleteRef = useRef<PendingSetDelete | null>(null);
  const deleteTimerRef = useRef<number | null>(null);
  const hasRestoredStepRef = useRef(false);
  const pendingJumpExerciseIdRef = useRef<number | null>(null);

  // Adatok betöltése
  useEffect(() => {
    async function loadData() {
      if (isNaN(sessionId)) return;

      try {
        localStorage.setItem("repstat_active_workout_session_id", String(sessionId));
        localStorage.setItem("repstat_active_workout_in_progress", "1");
        const [sessionData, exercisesData] = await Promise.all([
          apiFetch<WorkoutSessionDetail>(`/workouts/sessions/${sessionId}/detail`, { auth: true }),
          apiFetch<Exercise[]>("/exercises", { auth: true }),
        ]);
        setDetail({
          ...sessionData,
          sets: sessionData.sets.map((set) => ({
            ...set,
            superset_group_id: set.superset_group_id ?? null,
            plan_order_index: set.plan_order_index ?? null,
          })),
        });
        setAllExercises(exercisesData);
      } catch (err) {
        console.error(err);
        alert("Hiba az edzés betöltésekor.");
        router.push("/workout");
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [sessionId, router]);

  // Szettek csoportosítása gyakorlatok szerint
  const exerciseEntries = useMemo<ExerciseEntry[]>(() => {
    if (!detail) return [];
    const groups = new Map<number, ExerciseEntry>();

    detail.sets.forEach((set) => {
      if (!groups.has(set.exercise_id)) {
        groups.set(set.exercise_id, {
          exerciseId: set.exercise_id,
          name: set.exercise_name || "Gyakorlat",
          planOrder: set.plan_order_index ?? null,
          supersetGroupId: set.superset_group_id ?? null,
          targetSets: set.target_sets ?? null,
          targetReps: set.target_reps ?? null,
          targetRepsMin: set.target_reps_min ?? null,
          targetRepsMax: set.target_reps_max ?? null,
          targetRir: set.target_rir ?? null,
          targetRestSeconds: set.target_rest_seconds ?? null,
          sets: [],
        });
      }
      const entry = groups.get(set.exercise_id)!;
      entry.sets.push(set);
      if (entry.planOrder === null && set.plan_order_index !== null && set.plan_order_index !== undefined) {
        entry.planOrder = set.plan_order_index;
      }
      if (entry.supersetGroupId === null && set.superset_group_id !== null && set.superset_group_id !== undefined) {
        entry.supersetGroupId = set.superset_group_id;
      }
      if (entry.targetSets === null && set.target_sets !== null && set.target_sets !== undefined) entry.targetSets = set.target_sets;
      if (entry.targetReps === null && set.target_reps !== null && set.target_reps !== undefined) entry.targetReps = set.target_reps;
      if (entry.targetRepsMin === null && set.target_reps_min !== null && set.target_reps_min !== undefined) entry.targetRepsMin = set.target_reps_min;
      if (entry.targetRepsMax === null && set.target_reps_max !== null && set.target_reps_max !== undefined) entry.targetRepsMax = set.target_reps_max;
      if (entry.targetRir === null && set.target_rir !== null && set.target_rir !== undefined) entry.targetRir = set.target_rir;
      if (entry.targetRestSeconds === null && set.target_rest_seconds !== null && set.target_rest_seconds !== undefined) entry.targetRestSeconds = set.target_rest_seconds;
    });

    return Array.from(groups.values())
      .map((entry) => ({
        ...entry,
        sets: [...entry.sets].sort((a, b) => a.id - b.id),
      }))
      .sort((a, b) => {
        if (a.planOrder !== null && b.planOrder !== null) {
          if (a.planOrder !== b.planOrder) return a.planOrder - b.planOrder;
        } else if (a.planOrder !== null) {
          return -1;
        } else if (b.planOrder !== null) {
          return 1;
        }
        return (a.sets[0]?.id ?? 0) - (b.sets[0]?.id ?? 0);
      });
  }, [detail]);

  // Navigációs lépések: szuperszett = 1 lépés
  const exerciseSteps = useMemo<ExerciseStep[]>(() => {
    const steps: ExerciseStep[] = [];
    const consumedSupersets = new Set<number>();

    for (const entry of exerciseEntries) {
      if (entry.supersetGroupId === null) {
        steps.push({
          id: `single-${entry.exerciseId}`,
          displayName: entry.name,
          entries: [entry],
        });
        continue;
      }

      if (consumedSupersets.has(entry.supersetGroupId)) continue;
      consumedSupersets.add(entry.supersetGroupId);

      const supersetEntries = exerciseEntries.filter(
        (item) => item.supersetGroupId === entry.supersetGroupId
      );

      steps.push({
        id: `superset-${entry.supersetGroupId}`,
        displayName: supersetEntries.map((item) => item.name).join(", "),
        entries: supersetEntries,
      });
    }

    return steps;
  }, [exerciseEntries]);

  function clearDeleteTimer() {
    if (deleteTimerRef.current !== null) {
      window.clearTimeout(deleteTimerRef.current);
      deleteTimerRef.current = null;
    }
  }

  async function commitDelete(target: PendingSetDelete) {
    await apiFetch<void>(`/workouts/sessions/${sessionId}/sets/${target.set.id}`, {
      method: "DELETE",
      auth: true,
    });
  }

  // Ha új gyakorlatot adunk hozzá, ugorjunk rá
  useEffect(() => {
    if (exerciseSteps.length > 0 && currentExerciseIndex >= exerciseSteps.length) {
      setCurrentExerciseIndex(exerciseSteps.length - 1);
    }
  }, [exerciseSteps.length, currentExerciseIndex]);

  useEffect(() => {
    const pendingExerciseId = pendingJumpExerciseIdRef.current;
    if (pendingExerciseId === null) return;
    const targetIndex = exerciseSteps.findIndex((step) =>
      step.entries.some((entry) => entry.exerciseId === pendingExerciseId)
    );
    if (targetIndex >= 0) {
      setCurrentExerciseIndex(targetIndex);
      pendingJumpExerciseIdRef.current = null;
    }
  }, [exerciseSteps]);

  // --- Műveletek ---

  async function handleAddSet(exerciseId: number): Promise<WorkoutSet | undefined> {
    try {
      // Megkeressük, hányadik szett lesz
      const currentSets = detail?.sets.filter(s => s.exercise_id === exerciseId) || [];
      const nextIndex = currentSets.length + 1;

      // Előző szett adatainak másolása (kényelmi funkció)
      const lastSet = currentSets[currentSets.length - 1];
      
      const newSet = await apiFetch<WorkoutSet>(`/workouts/sessions/${sessionId}/sets`, {
        method: "POST",
        auth: true,
        body: {
          exercise_id: exerciseId,
          set_index: nextIndex,
          weight: null,
          reps: null,
          rir: null,
        },
      });

      // Ha nincs előző szett (új gyakorlat), keressük meg a nevét a listából
      let exerciseName = lastSet?.exercise_name;
      if (!exerciseName) {
        const exercise = allExercises.find(e => e.id === exerciseId);
        exerciseName = exercise?.name || "Gyakorlat";
      }

      // UI frissítése
      setDetail((prev) => {
        if (!prev) return null;
        const existing = prev.sets.find((set) => set.exercise_id === exerciseId);
        return {
          ...prev,
          sets: [
            ...prev.sets,
            {
              ...newSet,
              exercise_name: exerciseName,
              plan_order_index: existing?.plan_order_index ?? null,
              superset_group_id: existing?.superset_group_id ?? null,
            },
          ],
        };
      });
      
      return newSet; // Visszaadjuk az új szettet a láncoláshoz
    } catch (err) {
      console.error(err);
      alert("Nem sikerült hozzáadni a szettet.");
      return undefined;
    }
  }

  // Ez menti el az edzés összes szettjét a szerverre
  async function saveCurrentExerciseSets() {
    if (!detail) return;

    // Párhuzamosan mentjük a szetteket
    const promises = detail.sets.map(set => 
        apiFetch(`/workouts/sessions/${sessionId}/sets/${set.id}`, {
            method: "PUT",
            auth: true,
            body: {
                exercise_id: set.exercise_id,
                set_index: set.set_index,
                weight: set.weight,
                reps: set.reps,
                rir: set.rir,
                notes: set.notes
            }
        }).catch(err => console.error(`Hiba a ${set.id} szett mentésekor`, err))
    );

    await Promise.all(promises);
  }

  async function finalizeWorkout() {
    if (isFinishingWorkout) return;
    setIsFinishingWorkout(true);
    try {
      if (pendingDeleteRef.current) {
        try {
          await commitDelete(pendingDeleteRef.current);
        } catch (error) {
          console.error(error);
        }
        pendingDeleteRef.current = null;
        clearDeleteTimer();
        setPendingDelete(null);
      }
      await saveCurrentExerciseSets(); // Utolsó mentés
      localStorage.removeItem("repstat_active_workout_session_id");
      localStorage.removeItem("repstat_active_workout_in_progress");
      localStorage.removeItem(`repstat_active_workout_step_${sessionId}`);
      await refreshSessions(); // Frissítjük a központi adatokat, hogy a History/Stats naprakész legyen
      router.push("/history");
    } finally {
      setIsFinishingWorkout(false);
    }
  }

  const workoutTotals = useMemo(() => {
    if (!detail) return { totalReps: 0, totalVolume: 0 };
    let totalReps = 0;
    let totalVolume = 0;
    for (const set of detail.sets) {
      if (set.reps !== null) totalReps += set.reps;
      if (set.reps !== null && set.weight !== null) totalVolume += set.reps * set.weight;
    }
    return { totalReps, totalVolume };
  }, [detail]);

  const exerciseFinishSummary = useMemo(() => {
    if (!detail) return [];
    const grouped = new Map<number, { name: string; sets: number; reps: number; volume: number }>();
    for (const set of detail.sets) {
      if (set.weight === null || set.reps === null || set.rir === null) continue;
      if (!grouped.has(set.exercise_id)) {
        grouped.set(set.exercise_id, {
          name: set.exercise_name || "Gyakorlat",
          sets: 0,
          reps: 0,
          volume: 0,
        });
      }
      const target = grouped.get(set.exercise_id)!;
      target.sets += 1;
      target.reps += set.reps;
      target.volume += set.reps * set.weight;
    }
    return Array.from(grouped.values()).sort((a, b) => a.name.localeCompare(b.name, "hu"));
  }, [detail]);

  useEffect(() => {
    return () => {
      clearDeleteTimer();
    };
  }, []);

  useEffect(() => {
    if (!isExerciseMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsExerciseMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isExerciseMenuOpen]);

  const safeExerciseIndex = useMemo(() => {
    if (exerciseSteps.length === 0) return 0;
    return Math.min(currentExerciseIndex, exerciseSteps.length - 1);
  }, [currentExerciseIndex, exerciseSteps.length]);

  useEffect(() => {
    hasRestoredStepRef.current = false;
  }, [sessionId]);

  useEffect(() => {
    if (Number.isNaN(sessionId) || exerciseSteps.length === 0 || hasRestoredStepRef.current) return;
    const stored = localStorage.getItem(`repstat_active_workout_step_${sessionId}`);
    const parsed = stored ? Number(stored) : NaN;
    if (!Number.isNaN(parsed) && parsed >= 0) {
      setCurrentExerciseIndex(Math.min(parsed, exerciseSteps.length - 1));
    }
    hasRestoredStepRef.current = true;
  }, [exerciseSteps.length, sessionId]);

  useEffect(() => {
    if (Number.isNaN(sessionId) || exerciseSteps.length === 0) return;
    localStorage.setItem(`repstat_active_workout_step_${sessionId}`, String(safeExerciseIndex));
  }, [safeExerciseIndex, sessionId, exerciseSteps.length]);

  const currentStep = exerciseSteps[safeExerciseIndex];
  const prevStep = safeExerciseIndex > 0 ? exerciseSteps[safeExerciseIndex - 1] : null;
  const nextStep =
    safeExerciseIndex < exerciseSteps.length - 1 ? exerciseSteps[safeExerciseIndex + 1] : null;
  const currentDisplayName = currentStep?.displayName ?? "";
  const currentTargetGuide = useMemo(() => {
    if (!currentStep || currentStep.entries.length === 0) return null;
    const first = currentStep.entries[0];
    const guideParts: string[] = [];
    if (first.targetSets !== null) guideParts.push(`${first.targetSets} szett`);
    if (first.targetRepsMin !== null && first.targetRepsMax !== null) {
      guideParts.push(`${first.targetRepsMin}-${first.targetRepsMax} ism`);
    } else if (first.targetReps !== null) {
      guideParts.push(`${first.targetReps} ism`);
    }
    if (first.targetRir !== null) guideParts.push(`RIR ${first.targetRir}`);
    if (first.targetRestSeconds !== null) guideParts.push(`Pihenő ${first.targetRestSeconds} mp`);
    return guideParts.length > 0 ? guideParts.join(" • ") : null;
  }, [currentStep]);
  const prevDisplayName = prevStep?.displayName ?? "";
  const nextDisplayName = nextStep?.displayName ?? "";
  const currentSetLabel = (() => {
    const firstEntry = currentStep?.entries[0];
    if (!firstEntry || firstEntry.sets.length === 0) return null;
    const orderedSets = [...firstEntry.sets].sort((a, b) => a.set_index - b.set_index || a.id - b.id);
    const editingSet =
      orderedSets.find((set) => set.weight === null || set.reps === null || set.rir === null) ??
      orderedSets[orderedSets.length - 1];
    if (!editingSet) return null;
    const numberedSets = orderedSets.filter(
      (set) =>
        set.id === editingSet.id ||
        (set.weight !== null && set.reps !== null && set.rir !== null)
    );
    const displayIndex = numberedSets.findIndex((set) => set.id === editingSet.id);
    return `${displayIndex >= 0 ? displayIndex + 1 : editingSet.set_index}. szett`;
  })();
  const loggerExercises = exerciseEntries.map((entry, idx) => ({
    id: entry.exerciseId,
    name: entry.name,
    order_index: idx + 1,
    superset_group_id: entry.supersetGroupId,
    sets: entry.sets.map((set) => ({
      id: set.id,
      set_index: set.set_index,
      weight: set.weight,
      reps: set.reps,
      rir: set.rir,
    })),
  }));
  const activeLoggerExercise = (currentStep?.entries ?? [])
    .map((entry) => loggerExercises.find((exercise) => exercise.id === entry.exerciseId))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  async function goToPrevExercise() {
    if (safeExerciseIndex <= 0) return;
    await saveCurrentExerciseSets();
    setCurrentExerciseIndex(safeExerciseIndex - 1);
  }

  async function goToNextExercise() {
    if (safeExerciseIndex >= exerciseSteps.length - 1) return;
    await saveCurrentExerciseSets();
    setCurrentExerciseIndex(safeExerciseIndex + 1);
  }

  async function goToExerciseIndex(index: number) {
    if (index < 0 || index >= exerciseSteps.length) return;
    if (index === safeExerciseIndex) {
      setIsExerciseMenuOpen(false);
      return;
    }
    await saveCurrentExerciseSets();
    setCurrentExerciseIndex(index);
    setIsExerciseMenuOpen(false);
  }

  async function deleteExerciseStep(step: ExerciseStep) {
    const label = step.displayName;
    if (!confirm(`Biztosan törlöd ezt a gyakorlatot?\n${label}`)) return;

    if (pendingDeleteRef.current) {
      try {
        await commitDelete(pendingDeleteRef.current);
      } catch (error) {
        console.error(error);
      }
      pendingDeleteRef.current = null;
      clearDeleteTimer();
      setPendingDelete(null);
    }

    const setIds = step.entries.flatMap((entry) => entry.sets.map((set) => set.id));
    if (setIds.length === 0) return;

    try {
      await Promise.all(
        setIds.map((setId) =>
          apiFetch<void>(`/workouts/sessions/${sessionId}/sets/${setId}`, {
            method: "DELETE",
            auth: true,
          })
        )
      );
      const idSet = new Set(setIds);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              sets: prev.sets.filter((set) => !idSet.has(set.id)),
            }
          : null
      );
    } catch (error) {
      console.error(error);
      alert("Nem sikerült törölni a gyakorlatot.");
    }
  }

  async function addExerciseToActiveWorkout(exerciseId: number) {
    const created = await handleAddSet(exerciseId);
    if (!created) return;
    pendingJumpExerciseIdRef.current = exerciseId;
    setExerciseSearch("");
    setIsAddExerciseOpen(false);
    setIsExerciseMenuOpen(false);
  }

  const filteredExercises = useMemo(() => {
    const query = exerciseSearch.trim().toLowerCase();
    if (!query) return allExercises.slice(0, 40);
    return allExercises
      .filter((exercise) => exercise.name.toLowerCase().includes(query))
      .slice(0, 40);
  }, [allExercises, exerciseSearch]);

  function handleLoggerSetUpdate(
    exerciseId: number,
    setId: number,
    patch: Partial<Pick<WorkoutSet, "weight" | "reps" | "rir">>
  ) {
    setDetail((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        sets: prev.sets.map((set) =>
          set.id === setId && set.exercise_id === exerciseId ? { ...set, ...patch } : set
        ),
      };
    });
  }

  async function handleLoggerSetDelete(exerciseId: number, setId: number) {
    if (!detail) return;

    const existing = pendingDeleteRef.current;
    if (existing) {
      try {
        await commitDelete(existing);
      } catch (error) {
        console.error(error);
      }
      pendingDeleteRef.current = null;
      clearDeleteTimer();
      setPendingDelete(null);
    }

    const targetSet = detail.sets.find((set) => set.id === setId && set.exercise_id === exerciseId);
    if (!targetSet) return;

    const pending: PendingSetDelete = {
      set: targetSet,
      exerciseName: targetSet.exercise_name || "Gyakorlat",
    };

    setDetail((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        sets: prev.sets.filter((set) => set.id !== setId),
      };
    });

    pendingDeleteRef.current = pending;
    setPendingDelete(pending);
    clearDeleteTimer();
    deleteTimerRef.current = window.setTimeout(() => {
      const toDelete = pendingDeleteRef.current;
      if (!toDelete) return;
      void commitDelete(toDelete).catch((error) => {
        console.error(error);
      });
      pendingDeleteRef.current = null;
      setPendingDelete(null);
      deleteTimerRef.current = null;
    }, 5200);
  }

  function undoDeleteSet() {
    const pending = pendingDeleteRef.current;
    if (!pending) return;
    clearDeleteTimer();
    setDetail((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        sets: [...prev.sets, pending.set],
      };
    });
    pendingDeleteRef.current = null;
    setPendingDelete(null);
  }

  if (loading) {
    return (
      <div className="p-8">
        <div className="mx-auto h-6 w-36 rounded bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" aria-hidden="true" />
      </div>
    );
  }

  return (
    <AppShell title="Aktív edzés" fullBleed hideMobileHeader>
      <div className="text-[var(--foreground)] min-h-[72dvh] flex flex-col">
        <div className="flex flex-col flex-1 max-w-full mx-auto w-full relative min-h-0">
        
        {/* --- TOP BAR (Műszerfal) --- */}
        <div className="relative grid grid-cols-[minmax(88px,1fr)_auto_minmax(88px,1fr)] items-center px-4 py-3 sticky top-0 z-[70] pt-[calc(env(safe-area-inset-top)+12px)]">
            <div className="min-w-[92px] flex items-center gap-2">
              <MobileMenuTrigger />
              <div>
              <div className="text-[10px] uppercase tracking-wide app-muted font-bold">Total reps</div>
              <div className="font-mono text-sm font-bold text-[var(--foreground)]">{workoutTotals.totalReps}</div>
              </div>
            </div>

            {/* Középen: Terv/Nap */}
            <div className="min-w-0 flex items-center justify-center px-2">
              <button
                type="button"
                onClick={() => setIsExerciseMenuOpen((prev) => !prev)}
                className="min-w-0 inline-flex items-center justify-center gap-2 text-base md:text-lg font-bold text-[var(--accent)] tracking-tight text-center leading-tight hover:text-[var(--accent-strong)] transition-colors"
                aria-expanded={isExerciseMenuOpen}
                aria-haspopup="dialog"
              >
                <span className="truncate">
                {detail?.session.plan_name
                  ? `${detail.session.plan_name}${detail.session.day_name ? ` - ${detail.session.day_name}` : ""}`
                  : "Szabad edzés"}
                </span>
                <span
                  className={`shrink-0 text-sm transition-transform duration-200 ${
                    isExerciseMenuOpen ? "rotate-180" : "rotate-0"
                  }`}
                  aria-hidden="true"
                >
                  ▼
                </span>
              </button>
            </div>

            <div className="min-w-[92px] flex items-center justify-end gap-2 text-right">
              <div>
                <div className="text-[10px] uppercase tracking-wide app-muted font-bold">Total volume</div>
                <div className="font-mono text-sm font-bold text-[var(--foreground)]">
                  {Math.round(workoutTotals.totalVolume).toLocaleString("hu-HU")}
                </div>
              </div>
            </div>
        </div>

        {currentStep && (
          <div className="px-3 py-2 relative z-[70]">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-h-9">
              <div className="min-w-0 flex justify-start">
                {prevStep ? (
                <button
                  onClick={() => {
                    void goToPrevExercise();
                  }}
                  className="max-w-full h-10 px-3 inline-flex items-center rounded-md text-sm font-semibold text-[var(--foreground)] hover:text-[var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] active:bg-[color:color-mix(in_oklab,var(--accent)_20%,transparent)] transition-colors"
                  aria-label="Előző gyakorlat"
                  title={prevDisplayName}
                >
                  <span className="truncate">&lt; {prevDisplayName}</span>
                </button>
              ) : (
                <span className="h-8 w-8" aria-hidden="true" />
              )}
              </div>

              <div className="text-center min-w-0 flex items-center justify-center gap-2">
                <div className="min-w-0">
                  <p className="text-lg font-bold text-[var(--foreground)] truncate">{currentDisplayName}</p>
                  <div className="flex items-center justify-center gap-2">
                    {currentSetLabel && (
                      <span className="text-sm font-semibold app-muted shrink-0">{currentSetLabel}</span>
                    )}
                    {currentTargetGuide && (
                      <span className="text-xs app-muted truncate">{currentTargetGuide}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="min-w-0 flex justify-end">
              {nextStep ? (
                <button
                  onClick={() => {
                    void goToNextExercise();
                  }}
                  className="max-w-full h-10 px-3 inline-flex items-center rounded-md text-sm font-semibold text-[var(--foreground)] hover:text-[var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] active:bg-[color:color-mix(in_oklab,var(--accent)_20%,transparent)] transition-colors"
                  aria-label="Következő gyakorlat"
                  title={nextDisplayName}
                >
                  <span className="truncate">{nextDisplayName} &gt;</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsExerciseMenuOpen(false);
                    setIsFinishSummaryOpen(true);
                  }}
                  className="h-10 px-4 inline-flex items-center rounded-md text-sm font-bold text-[var(--accent)] hover:text-[var(--accent-strong)] hover:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] active:bg-[color:color-mix(in_oklab,var(--accent)_20%,transparent)] transition-colors"
                >
                  Edzés vége
                </button>
              )}
              </div>
            </div>
            {exerciseSteps.length > 1 && (
              <div className="mt-1.5 flex items-center justify-center gap-1.5">
                {exerciseSteps.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === safeExerciseIndex
                        ? "w-4 bg-[var(--accent)]"
                        : "w-1.5 bg-[color:color-mix(in_oklab,var(--foreground)_35%,transparent)]"
                    }`}
                    aria-hidden="true"
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* --- TARTALOM --- */}
        {!currentStep ? (
          <div className="flex-1 flex flex-col items-center justify-center app-muted space-y-4">
            <p>Még nincsenek gyakorlatok ebben az edzésben.</p>
          </div>
        ) : (
          <div className="flex-1 min-h-0">
            <ActiveWorkoutLogger
              exercises={activeLoggerExercise}
              onSetUpdate={handleLoggerSetUpdate}
              onAddSet={async (exerciseId) => {
                const created = await handleAddSet(exerciseId);
                if (!created) return undefined;
                return {
                  id: created.id,
                  set_index: created.set_index,
                  weight: created.weight,
                  reps: created.reps,
                  rir: created.rir,
                };
              }}
              onDeleteSet={handleLoggerSetDelete}
              onAutoSave={saveCurrentExerciseSets}
            />
          </div>
        )}

        {pendingDelete && (
          <div className="fixed left-1/2 -translate-x-1/2 bottom-[max(12px,env(safe-area-inset-bottom))] z-[90] w-[min(92vw,480px)]">
            <div className="rounded-md bg-[color:color-mix(in_oklab,var(--surface)_88%,black_12%)] border border-[var(--border)] px-3 py-2 flex items-center justify-between gap-3">
              <span className="text-xs md:text-sm text-[var(--foreground)] truncate">
                {pendingDelete.exerciseName} szett törölve
              </span>
              <button
                type="button"
                onClick={undoDeleteSet}
                className="shrink-0 h-8 px-3 rounded-md text-xs font-semibold text-[var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] active:bg-[color:color-mix(in_oklab,var(--accent)_20%,transparent)] transition-colors"
              >
                Undo
              </button>
            </div>
          </div>
        )}

        <div
          className={`fixed inset-0 md:left-72 z-[95] bg-[color:color-mix(in_oklab,var(--surface)_92%,black_8%)] backdrop-blur-xl transition-[opacity,transform] duration-200 ${
            isExerciseMenuOpen ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 -translate-y-2 pointer-events-none"
          }`}
          aria-hidden={!isExerciseMenuOpen}
        >
          <div className="h-full w-full overflow-y-auto px-4 pt-[max(env(safe-area-inset-top),20px)] pb-[max(env(safe-area-inset-bottom),20px)]">
            <div className="max-w-2xl mx-auto">
                <div className="flex items-center justify-between py-2">
                  <div className="text-sm uppercase tracking-wide app-muted font-semibold">Gyakorlatok</div>
                  <button
                    type="button"
                    onClick={() => setIsExerciseMenuOpen(false)}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-md app-muted hover:text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] transition-colors"
                    aria-label="Menü bezárása"
                  >
                    ✕
                  </button>
                </div>
                <div className="mt-2 divide-y divide-[var(--border)]">
                  {exerciseSteps.map((step, idx) => (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => {
                        void goToExerciseIndex(idx);
                      }}
                      className={`w-full py-4 text-left flex items-center justify-between gap-3 transition-colors ${
                        idx === safeExerciseIndex
                          ? "text-[var(--accent)]"
                          : "text-[var(--foreground)] hover:text-[var(--accent)]"
                      }`}
                    >
                      <span className="min-w-0 truncate text-lg font-semibold">{step.displayName}</span>
                      <span className="shrink-0">
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            void deleteExerciseStep(step);
                          }}
                          onKeyDown={(event) => {
                            if (event.key !== "Enter" && event.key !== " ") return;
                            event.preventDefault();
                            event.stopPropagation();
                            void deleteExerciseStep(step);
                          }}
                          className="inline-flex h-8 px-3 items-center justify-center rounded-md text-xs font-semibold text-red-300 hover:bg-red-500/12 active:bg-red-500/20 transition-colors"
                        >
                          Törlés
                        </span>
                      </span>
                    </button>
                  ))}
                </div>

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => setIsAddExerciseOpen((prev) => !prev)}
                    className="w-full h-10 rounded-md text-sm font-semibold text-[var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] active:bg-[color:color-mix(in_oklab,var(--accent)_18%,transparent)] transition-colors"
                  >
                    + Gyakorlat hozzáadása
                  </button>

                  {isAddExerciseOpen && (
                    <div className="mt-2 space-y-2">
                      <input
                        value={exerciseSearch}
                        onChange={(event) => setExerciseSearch(event.target.value)}
                        placeholder="Keresés gyakorlatra..."
                        className="w-full h-10 px-3 rounded-md bg-transparent border border-[var(--border)] text-sm text-[var(--foreground)] placeholder:app-muted focus:outline-none focus:border-[var(--accent)]"
                      />
                      <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border)]">
                        {filteredExercises.length === 0 ? (
                          <div className="py-3 text-sm app-muted">Nincs találat</div>
                        ) : (
                          filteredExercises.map((exercise) => (
                            <button
                              key={exercise.id}
                              type="button"
                              onClick={() => {
                                void addExerciseToActiveWorkout(exercise.id);
                              }}
                              className="w-full py-3 text-left text-sm text-[var(--foreground)] hover:text-[var(--accent)] transition-colors"
                            >
                              {exercise.name}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
        </div>

        <div
          className={`fixed inset-0 md:left-72 z-[100] bg-[color:color-mix(in_oklab,var(--surface)_92%,black_8%)] backdrop-blur-xl transition-[opacity,transform] duration-200 ${
            isFinishSummaryOpen ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-2 pointer-events-none"
          }`}
          aria-hidden={!isFinishSummaryOpen}
        >
          <div className="h-full w-full overflow-y-auto px-4 pt-[max(env(safe-area-inset-top),20px)] pb-[max(env(safe-area-inset-bottom),20px)]">
            <div className="max-w-2xl mx-auto">
              <div className="flex items-center justify-between py-2">
                <div className="text-sm uppercase tracking-wide app-muted font-semibold">Edzés összesítő</div>
                <button
                  type="button"
                  onClick={() => setIsFinishSummaryOpen(false)}
                  className="h-9 w-9 inline-flex items-center justify-center rounded-md app-muted hover:text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] transition-colors"
                  aria-label="Összesítő bezárása"
                >
                  ✕
                </button>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                <div>
                  <div className="text-[10px] uppercase tracking-wide app-muted font-bold">Total reps</div>
                  <div className="font-mono text-lg font-bold text-[var(--foreground)]">{workoutTotals.totalReps}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wide app-muted font-bold">Total volume</div>
                  <div className="font-mono text-lg font-bold text-[var(--foreground)]">
                    {Math.round(workoutTotals.totalVolume).toLocaleString("hu-HU")}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wide app-muted font-bold">Gyakorlatok</div>
                  <div className="font-mono text-lg font-bold text-[var(--foreground)]">{exerciseFinishSummary.length}</div>
                </div>
              </div>

              <div className="mt-5 divide-y divide-[var(--border)]">
                {exerciseFinishSummary.length === 0 ? (
                  <div className="py-5 text-sm app-muted">Még nincs teljesen kitöltött szett.</div>
                ) : (
                  exerciseFinishSummary.map((item) => (
                    <div key={item.name} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--foreground)]">{item.name}</div>
                        <div className="text-xs app-muted">{item.sets} szett</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-mono text-[var(--foreground)]">{item.reps} ism</div>
                        <div className="text-xs app-muted">{Math.round(item.volume).toLocaleString("hu-HU")} vol</div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => {
                    void finalizeWorkout();
                  }}
                  disabled={isFinishingWorkout}
                  className="w-full h-11 rounded-md text-sm font-semibold text-[var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] active:bg-[color:color-mix(in_oklab,var(--accent)_18%,transparent)] disabled:opacity-50 transition-colors"
                >
                  {isFinishingWorkout ? "Mentés..." : "Edzés befejezése"}
                </button>
              </div>
            </div>
          </div>
        </div>

        </div>
      </div>
    </AppShell>
  );
}
