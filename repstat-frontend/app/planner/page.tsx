"use client";

import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { PlannerExercisesTabs } from "@/components/layout/PlannerExercisesTabs";
import { apiFetch } from "@/lib/api";
import { usePlannerContext } from "@/contexts/PlannerContext";

interface WorkoutPlan {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
}

interface PlanDay {
  id: number;
  plan_id: number;
  name: string;
  order_index: number;
}

interface PlanExercise {
  id: number;
  day_id: number;
  exercise_id: number;
  order_index: number;
  target_sets: number | null;
  target_reps: number | null;
  notes: string | null;
  superset_group_id: number | null;
}

interface PlanDayWithExercises extends PlanDay {
  exercises: PlanExercise[];
}

interface WorkoutPlanDetail extends WorkoutPlan {
  days: PlanDayWithExercises[];
}

interface WorkoutPlanUpdate {
  name?: string;
  description?: string | null;
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
}

interface MuscleGroup {
  id: number;
  name: string;
}

function PlannerPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshPlans, plans } = usePlannerContext();

  const selectedPlanId = searchParams.get("id") ? Number(searchParams.get("id")) : null;
  const [selectedPlanDetail, setSelectedPlanDetail] =
    useState<WorkoutPlanDetail | null>(null);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);

  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanDescription, setNewPlanDescription] = useState("");
  const [newDayName, setNewDayName] = useState("");
  const [newExerciseByDay, setNewExerciseByDay] = useState<Record<number, number | "">>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeDayId, setActiveDayId] = useState<number | null>(null);
  const [addingExerciseDayId, setAddingExerciseDayId] = useState<number | null>(null);
  const [isAddingDay, setIsAddingDay] = useState(false);
  const [selectedPlanExerciseIds, setSelectedPlanExerciseIds] = useState<number[]>([]);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{ targetId: string; position: "top" | "bottom" } | null>(null);
  const [isPlanMenuOpen, setIsPlanMenuOpen] = useState(false);
  const [isRenamingPlan, setIsRenamingPlan] = useState(false);
  const [renamingPlanName, setRenamingPlanName] = useState("");
  const planMenuRef = useRef<HTMLDivElement | null>(null);
  const draggedItemIdRef = useRef<string | null>(null);
  const dropIndicatorRef = useRef<{ targetId: string; position: "top" | "bottom" } | null>(null);

  const muscleGroupsById = useMemo(
    () => new Map(muscleGroups.map((mg) => [mg.id, mg.name])),
    [muscleGroups]
  );

  useEffect(() => {
    if (selectedPlanExerciseIds.length > 0 && menuAnchor) {
      const rect = menuAnchor.getBoundingClientRect();
      setMenuPosition({
        top: rect.top - 55, // Position above the element
        left: rect.left + rect.width / 2,
      });
    } else {
      setMenuPosition(null);
    }
  }, [selectedPlanExerciseIds, menuAnchor]);

  useEffect(() => {
    async function loadBaseData() {
      try {
        setLoading(true);
        setError(null);

        const [exercisesData, muscleGroupsData] = await Promise.all([
          apiFetch<Exercise[]>("/exercises", { auth: true }),
          apiFetch<MuscleGroup[]>("/exercises/muscle-groups", { auth: true }),
        ]);

        setAllExercises(exercisesData);
        setMuscleGroups(muscleGroupsData);
      } catch (loadError) {
        console.error(loadError);
        setError("Nem sikerült betölteni a planner adatokat.");
        router.push("/login");
      } finally {
        setLoading(false);
      }
    }

    loadBaseData();
  }, [router]);

  useEffect(() => {
    if (!selectedPlanId) {
      setSelectedPlanDetail(null);
      return;
    }

    async function loadPlanDetail() {
      try {
        setError(null);
        const detail = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanId}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(detail);
        // Ha van nap, az első legyen az aktív
        if (detail.days && detail.days.length > 0) {
          setActiveDayId(detail.days.sort((a,b) => a.order_index - b.order_index)[0].id);
        } else {
          setActiveDayId(null);
        }
      } catch (loadError) {
        console.error(loadError);
        setError("Nem sikerült betölteni a kiválasztott terv részleteit.");
      }
    }

    loadPlanDetail();
  }, [selectedPlanId]);

  useEffect(() => {
    if (selectedPlanDetail) {
      setRenamingPlanName(selectedPlanDetail.name);
    } else {
      setRenamingPlanName("");
    }
    setIsPlanMenuOpen(false);
    setIsRenamingPlan(false);
  }, [selectedPlanDetail?.id, selectedPlanDetail?.name]);

  useEffect(() => {
    if (!isPlanMenuOpen) return;

    const onDocMouseDown = (event: MouseEvent) => {
      if (!planMenuRef.current) return;
      if (!planMenuRef.current.contains(event.target as Node)) {
        setIsPlanMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [isPlanMenuOpen]);

  const handleBackToPlans = () => {
    router.push("/planner");
  };

  async function handleRenamePlanSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selectedPlanDetail) return;

    const trimmed = renamingPlanName.trim();
    if (!trimmed) return;
    if (trimmed === selectedPlanDetail.name.trim()) {
      setIsRenamingPlan(false);
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const updated = await apiFetch<WorkoutPlan>(
        `/planner/plans/${selectedPlanDetail.id}`,
        {
          method: "PUT",
          auth: true,
          body: {
            name: trimmed,
            description: selectedPlanDetail.description,
          } satisfies WorkoutPlanUpdate,
        }
      );

      setSelectedPlanDetail((prev) =>
        prev ? { ...prev, name: updated.name, description: updated.description } : prev
      );
      await refreshPlans();
      setIsRenamingPlan(false);
    } catch (renameError) {
      console.error(renameError);
      setError("Nem sikerült átnevezni a tervet.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreatePlan(event: FormEvent) {
    event.preventDefault();
    if (!newPlanName.trim()) return;

    try {
      setSaving(true);
      setError(null);

      const created = await apiFetch<WorkoutPlan>("/planner/plans", {
        method: "POST",
        auth: true,
        body: {
          name: newPlanName.trim(),
          description: newPlanDescription.trim() || null,
        },
      });

      await refreshPlans();
      router.push(`/planner?id=${created.id}`);
      setNewPlanName("");
      setNewPlanDescription("");
    } catch (saveError) {
      console.error(saveError);
      setError("Nem sikerült létrehozni a tervet.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePlan(planId: number) {
    if (!confirm("Biztosan törlöd ezt a tervet és minden napját?")) return;

    try {
      setSaving(true);
      setError(null);
      await apiFetch<void>(`/planner/plans/${planId}`, {
        method: "DELETE",
        auth: true,
      });

      await refreshPlans();
      if (selectedPlanId === planId) {
        router.push("/planner");
      }
    } catch (deleteError) {
      console.error(deleteError);
      setError("Nem sikerült törölni a tervet.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateDay(event: FormEvent) {
    event.preventDefault();
    if (!selectedPlanDetail || !newDayName.trim()) return;

    try {
      setSaving(true);
      setError(null);

      const orderIndex = selectedPlanDetail.days.length + 1;
      await apiFetch<PlanDay>(`/planner/plans/${selectedPlanDetail.id}/days`, {
        method: "POST",
        auth: true,
        body: { name: newDayName.trim(), order_index: orderIndex },
      });

      const refreshed = await apiFetch<WorkoutPlanDetail>(
        `/planner/plans/${selectedPlanDetail.id}/detail`,
        { auth: true }
      );
      setSelectedPlanDetail(refreshed);
      setActiveDayId(refreshed.days[refreshed.days.length - 1].id); // Az új nap legyen aktív
      setIsAddingDay(false);
    } catch (saveError) {
      console.error(saveError);
      setError("Nem sikerült napot hozzáadni a tervhez.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDay(dayId: number) {
    if (!confirm("Biztosan törlöd ezt a napot?")) return;

    try {
      setSaving(true);
      setError(null);
      await apiFetch<void>(`/planner/days/${dayId}`, {
        method: "DELETE",
        auth: true,
      });

      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        const remainingDays = refreshed.days.sort((a,b) => a.order_index - b.order_index);
        setSelectedPlanDetail(refreshed);
        if (activeDayId === dayId) {
          setActiveDayId(remainingDays.length > 0 ? remainingDays[0].id : null);
        }
      } else {
        setActiveDayId(null);
      }
    } catch (deleteError) {
      console.error(deleteError);
      setError("Nem sikerült törölni a napot.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddExerciseToDay(dayId: number) {
    const selectedExercise = newExerciseByDay[dayId];
    if (!selectedExercise) return;

    try {
      setSaving(true);
      setError(null);
      const dayDetail = selectedPlanDetail?.days.find((day) => day.id === dayId);
      const orderIndex = (dayDetail?.exercises.length ?? 0) + 1;

      await apiFetch<PlanExercise>(`/planner/days/${dayId}/exercises`, {
        method: "POST",
        auth: true,
        body: { exercise_id: Number(selectedExercise), order_index: orderIndex },
      });

      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }

      setNewExerciseByDay((prev) => ({ ...prev, [dayId]: "" }));
      setAddingExerciseDayId(null);
    } catch (saveError) {
      console.error(saveError);
      setError("Nem sikerült gyakorlatot hozzáadni a naphoz.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePlanExercise(planExerciseId: number) {
    if (!confirm("Biztosan törlöd ezt a gyakorlatot?")) return;
    try {
      setSaving(true);
      setError(null);
      await apiFetch<void>(`/planner/exercises/${planExerciseId}`, {
        method: "DELETE",
        auth: true,
      });
      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a gyakorlatot.");
    } finally {
      setSaving(false);
    }
  }

  const handleToggleExerciseSelection = (id: number, targetElement: HTMLElement | null) => {
    if (targetElement) setMenuAnchor(targetElement);
    setSelectedPlanExerciseIds((prev) =>
      prev.includes(id) ? prev.filter((exId) => exId !== id) : [...prev, id],
    );
  };

  async function handleLinkSelected() {
    if (selectedPlanExerciseIds.length < 2) return;
    try {
      setSaving(true);
      setError(null);
      await apiFetch("/planner/exercises/link", {
        method: "POST",
        auth: true,
        body: { exercise_ids: selectedPlanExerciseIds },
      });

      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
      setSelectedPlanExerciseIds([]);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült összekapcsolni a gyakorlatokat.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSelected() {
    if (selectedPlanExerciseIds.length === 0) return;
    if (!confirm(`${selectedPlanExerciseIds.length} gyakorlat törlésére készülsz. Biztos vagy benne?`)) return;

    try {
      setSaving(true);
      setError(null);
      await Promise.all(
        selectedPlanExerciseIds.map(id =>
          apiFetch<void>(`/planner/exercises/${id}`, {
            method: "DELETE",
            auth: true,
          })
        )
      );
      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
      setSelectedPlanExerciseIds([]);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a gyakorlatokat.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLinkExercises(exerciseId1: number, exerciseId2: number) {
    try {
      setError(null);
      setSaving(true);
      await apiFetch<PlanExercise[]>("/planner/exercises/link", {
        method: "POST",
        auth: true,
        body: { exercise_ids: [exerciseId1, exerciseId2] },
      });

      // Refetch the plan detail to update the UI
      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
    } catch (err) {
      console.error(err);
      setError("Nem sikerült összekapcsolni a gyakorlatokat.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUnlinkExercises(supersetGroupId: number) {
    try {
      setError(null);
      setSaving(true);
      await apiFetch<PlanExercise[]>("/planner/exercises/unlink", {
        method: "POST",
        auth: true,
        body: { superset_group_id: supersetGroupId },
      });

      // Refetch
      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
    } catch (err) {
      console.error(err);
      setError("Nem sikerült szétválasztani a gyakorlatokat.");
    } finally {
      setSaving(false);
    }
  }

  const unlinkableGroupId = useMemo(() => {
    if (selectedPlanExerciseIds.length === 0 || !selectedPlanDetail) return null;

    const allExercisesInPlan = selectedPlanDetail.days.flatMap(d => d.exercises);
    const selectedExercises = selectedPlanExerciseIds.map(id => allExercisesInPlan.find(ex => ex.id === id));

    if (selectedExercises.some(ex => !ex)) return null;

    const firstGroupId = selectedExercises[0]!.superset_group_id;
    if (!firstGroupId) return null;

    const allInSameGroup = selectedExercises.every(ex => ex!.superset_group_id === firstGroupId);

    return allInSameGroup ? firstGroupId : null;
  }, [selectedPlanExerciseIds, selectedPlanDetail]);

  async function handleUnlinkSelected() {
    if (!unlinkableGroupId) return;
    await handleUnlinkExercises(unlinkableGroupId);
    setSelectedPlanExerciseIds([]);
  }

  // --- Drag and Drop Handlers ---

  const handleDragStart = (e: React.DragEvent, itemId: string) => {
    draggedItemIdRef.current = itemId;
    setDraggedItemId(itemId);
    e.dataTransfer.effectAllowed = "move";
    // Opcionális: itt beállíthatnánk egyedi drag képet
  };

  const handleDragEnd = () => {
    draggedItemIdRef.current = null;
    dropIndicatorRef.current = null;
    setDraggedItemId(null);
    setDropIndicator(null);
  };

  const handleDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";

    const activeDraggedItemId = draggedItemIdRef.current ?? draggedItemId;
    if (!activeDraggedItemId || !selectedPlanDetail || activeDayId === null) return;

    if (activeDraggedItemId === targetId) {
      dropIndicatorRef.current = null;
      setDropIndicator(null);
      return;
    }

    const activeDay = selectedPlanDetail.days.find((d) => d.id === activeDayId);
    if (!activeDay) return;

    const sortedExercises = activeDay.exercises
      .slice()
      .sort((a, b) => a.order_index - b.order_index);
    const visualItems: string[] = [];
    const processedSupersetGroups = new Set<number>();

    sortedExercises.forEach((exercise) => {
      if (exercise.superset_group_id) {
        if (processedSupersetGroups.has(exercise.superset_group_id)) return;
        processedSupersetGroups.add(exercise.superset_group_id);
        visualItems.push(`group-${exercise.superset_group_id}`);
      } else {
        visualItems.push(`exercise-${exercise.id}`);
      }
    });

    const draggedIndex = visualItems.indexOf(activeDraggedItemId);
    const targetIndex = visualItems.indexOf(targetId);

    if (draggedIndex === -1 || targetIndex === -1) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    const position = e.clientY < midY ? "top" : "bottom";

    if (targetIndex === draggedIndex + 1 && position === "top") {
      dropIndicatorRef.current = null;
      setDropIndicator(null);
      return;
    }

    if (targetIndex === draggedIndex - 1 && position === "bottom") {
      dropIndicatorRef.current = null;
      setDropIndicator(null);
      return;
    }

    if (
      dropIndicator?.targetId !== targetId ||
      dropIndicator?.position !== position
    ) {
      const nextIndicator = { targetId, position } as const;
      dropIndicatorRef.current = nextIndicator;
      setDropIndicator(nextIndicator);
    }
  };

  const handleIndicatorDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = async (
    e: React.DragEvent,
    dayId: number,
    explicitTargetId?: string,
    explicitPosition?: "top" | "bottom"
  ) => {
    e.preventDefault();

    const activeDraggedItemId = draggedItemIdRef.current;
    const activeDropIndicator = dropIndicatorRef.current;
    const targetItemId: string | null = explicitTargetId ?? activeDropIndicator?.targetId ?? null;
    let position: "top" | "bottom" | null = explicitPosition ?? activeDropIndicator?.position ?? null;

    if (targetItemId && !position) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      position = e.clientY < midY ? "top" : "bottom";
    }

    // Ha nincs dropIndicator (pl. nem valid helyre húztuk), akkor nem csinálunk semmit
    if (!activeDraggedItemId || !targetItemId || !position) {
      dropIndicatorRef.current = null;
      setDropIndicator(null);
      return;
    }

    if (activeDraggedItemId === targetItemId) {
      dropIndicatorRef.current = null;
      setDropIndicator(null);
      return;
    }

    const activeDay = selectedPlanDetail?.days.find(d => d.id === dayId);
    if (!activeDay) {
      setDropIndicator(null);
      return;
    }

    const exercises = activeDay.exercises.slice().sort((a, b) => a.order_index - b.order_index);
    
    const getExercisesForId = (id: string) => {
      if (id.startsWith('group-')) {
        const groupId = Number(id.replace('group-', ''));
        return exercises.filter(e => e.superset_group_id === groupId);
      } else {
        const exId = Number(id.replace('exercise-', ''));
        return exercises.filter(e => e.id === exId);
      }
    };

    const draggedExercises = getExercisesForId(activeDraggedItemId);
    const targetExercises = getExercisesForId(targetItemId);

    if (draggedExercises.length === 0 || targetExercises.length === 0) return;

    const remaining = exercises.filter(e => !draggedExercises.includes(e));
    const targetIndex = remaining.findIndex(e => e.id === targetExercises[0].id);
    
    if (targetIndex === -1) return;

    // Ha az alsó felére dobtuk, akkor mögé szúrjuk be (index + 1)
    const insertIndex = position === "bottom" ? targetIndex + 1 : targetIndex;

    const newOrder = [...remaining.slice(0, insertIndex), ...draggedExercises, ...remaining.slice(insertIndex)];
    const updatedExercises = newOrder.map((ex, idx) => ({ ...ex, order_index: idx + 1 }));
    
    const updateState = () => {
      if (selectedPlanDetail) {
        const updatedDays = selectedPlanDetail.days.map(d => d.id === dayId ? { ...d, exercises: updatedExercises } : d);
        setSelectedPlanDetail({ ...selectedPlanDetail, days: updatedDays });
      }
      draggedItemIdRef.current = null;
      dropIndicatorRef.current = null;
      setDraggedItemId(null);
      setDropIndicator(null);
    };

    if ((document as any).startViewTransition) {
      (document as any).startViewTransition(() => {
        flushSync(() => {
          updateState();
        });
      });
    } else {
      updateState();
    }

    await apiFetch(`/planner/days/${dayId}/exercises/reorder`, { method: "POST", auth: true, body: { exercise_ids: updatedExercises.map(e => e.id) } });
  };

  return (
    <AppShell
      title={selectedPlanDetail?.name ?? undefined}
      headerActions={
        selectedPlanDetail ? (
          <div className="relative" ref={planMenuRef}>
            <button
              type="button"
              onClick={() => setIsPlanMenuOpen((prev) => !prev)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-[var(--border)] app-muted hover:text-[var(--foreground)] hover:border-[var(--accent)]/50 transition-colors"
              aria-label="Terv műveletek"
              title="Terv műveletek"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
                <path d="M12 7a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM12 13.5A1.5 1.5 0 1 0 12 10.5a1.5 1.5 0 0 0 0 3ZM12 20a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
              </svg>
            </button>
            {isPlanMenuOpen && (
              <div className="absolute right-0 mt-2 w-44 rounded-lg border border-[var(--border)] bg-[var(--background)]/95 backdrop-blur p-1 z-30 shadow-lg shadow-black/10">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlanMenuOpen(false);
                    setIsRenamingPlan(true);
                  }}
                  className="w-full text-left px-3 py-2 rounded-md text-sm text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]"
                >
                  Terv átnevezése
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlanMenuOpen(false);
                    handleDeletePlan(selectedPlanDetail.id);
                  }}
                  className="w-full text-left px-3 py-2 rounded-md text-sm text-red-500 hover:bg-red-500/10"
                >
                  Terv törlése
                </button>
              </div>
            )}
          </div>
        ) : null
      }
    >
      <PlannerExercisesTabs />

      {error && (
        <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {loading ? (
        <div className="h-5 w-24 rounded bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" aria-hidden="true" />
      ) : (
        <div>
          {!selectedPlanDetail ? (
            <div className="space-y-8 max-w-xl mx-auto mt-6">
              {plans.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-base font-semibold text-[var(--foreground)]">Jelenlegi tervek</h2>
                  <div className="divide-y divide-[var(--border)]">
                    {plans.map((plan) => (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => router.push(`/planner?id=${plan.id}`)}
                        className="w-full py-3 text-left transition-colors hover:text-[var(--accent)]"
                      >
                        <div className="text-sm font-semibold text-[var(--foreground)]">{plan.name}</div>
                        {plan.description && (
                          <div className="mt-1 text-xs app-muted">{plan.description}</div>
                        )}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-4">
                <h2 className="text-lg font-semibold text-center text-[var(--foreground)]">Új terv létrehozása</h2>
                <form onSubmit={handleCreatePlan} className="pt-2">
                  <input
                    type="text"
                    value={newPlanName}
                    onChange={(event) => setNewPlanName(event.target.value)}
                    placeholder="+ Új terv hozzáadása..."
                    className="app-input text-sm"
                  />
                  {newPlanName && (
                    <div className="space-y-2 mt-2 animate-in fade-in duration-200">
                      <textarea
                        value={newPlanDescription}
                        onChange={(event) => setNewPlanDescription(event.target.value)}
                        placeholder="Leírás (opcionális)"
                        rows={2}
                        className="app-input text-sm"
                      />
                      <button
                        type="submit"
                        disabled={saving || !newPlanName.trim()}
                        className="w-full px-3 py-2 app-btn-primary text-sm disabled:opacity-50"
                      >
                        Terv létrehozása
                      </button>
                    </div>
                  )}
                </form>
              </section>
            </div>
          ) : (
            <div>
              <section className="space-y-4">
                <div>
                  {isRenamingPlan ? (
                    <form onSubmit={handleRenamePlanSubmit} className="flex items-center gap-2 max-w-lg mb-2">
                      <input
                        type="text"
                        value={renamingPlanName}
                        onChange={(event) => setRenamingPlanName(event.target.value)}
                        className="app-input text-sm"
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="px-3 py-2 rounded-lg app-btn-primary text-sm"
                        disabled={saving || !renamingPlanName.trim()}
                      >
                        Mentés
                      </button>
                      <button
                        type="button"
                        className="px-3 py-2 rounded-lg app-btn-secondary text-sm"
                        onClick={() => {
                          setRenamingPlanName(selectedPlanDetail.name);
                          setIsRenamingPlan(false);
                        }}
                      >
                        Mégse
                      </button>
                    </form>
                  ) : null}
                  <div className="mt-2 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:gap-2 text-xs app-muted">
                    {selectedPlanDetail.description && (
                      <span>{selectedPlanDetail.description}</span>
                    )}
                    {selectedPlanDetail.description && (
                      <span className="hidden sm:inline">•</span>
                    )}
                    <span>{selectedPlanDetail.days.length} nap</span>
                    <span className="hidden sm:inline">•</span>
                    <span>{selectedPlanDetail.days.reduce((sum, d) => sum + d.exercises.length, 0)} gyakorlat</span>
                  </div>
                </div>

                {/* Napok Navigációja (Text-only) */}
                <div className="sticky top-0 z-10 flex items-center gap-5 border-b border-[var(--border)] pb-2 pt-1 overflow-x-auto bg-transparent">
                  {selectedPlanDetail.days.slice().sort((a,b) => a.order_index - b.order_index).map(day => {
                    const isActive = activeDayId === day.id;
                    return (
                      <div key={day.id} className="flex items-center gap-2 shrink-0 group">
                        <button
                          onClick={() => setActiveDayId(day.id)}
                          className={`text-sm transition-colors ${isActive ? 'font-bold text-[var(--accent)]' : 'font-medium app-muted hover:text-[var(--foreground)]'}`}
                        >
                          {day.name}
                        </button>
                        {isActive && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleDeleteDay(day.id); }}
                            className="app-muted hover:text-red-500 transition-colors p-1"
                            title="Nap törlése"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {isAddingDay ? (
                    <form onSubmit={handleCreateDay}>
                      <input
                        type="text"
                        value={newDayName}
                        onChange={(event) => setNewDayName(event.target.value)}
                        onBlur={() => setIsAddingDay(false)}
                        placeholder="Nap neve..."
                        className="w-24 bg-transparent text-sm font-medium text-[var(--foreground)] border-b border-[var(--accent)] outline-none placeholder:app-muted"
                        autoFocus
                      />
                    </form>
                  ) : (
                    <button
                      onClick={() => setIsAddingDay(true)}
                      className="text-sm font-medium app-muted hover:text-[var(--accent)] transition-colors shrink-0"
                      title="Új nap hozzáadása"
                    >
                      + Új nap
                    </button>
                  )}
                </div>

                {/* Aktív nap tartalma */}
                <div className="pt-4">
                  {(() => {
                    const activeDay = selectedPlanDetail.days.find(d => d.id === activeDayId);
                    if (!activeDay) {
                      return <p className="text-sm app-muted">Válassz egy napot a szerkesztéshez, vagy adj hozzá újat.</p>;
                    }

                    const sortedExercises = activeDay.exercises.slice().sort((a, b) => a.order_index - b.order_index);

                    return (
                      <div className="space-y-3">
                        <div className="space-y-2">
                          {sortedExercises.length === 0 && addingExerciseDayId !== activeDay.id ? (
                            <p className="app-muted italic text-xs">Nincs gyakorlat ehhez a naphoz.</p>
                          ) : (() => {
                              const elements: React.ReactNode[] = [];
                              const processedSupersetGroups = new Set<number>();
    
                              sortedExercises.forEach((exercise) => {
                                if (exercise.superset_group_id) {
                                  if (processedSupersetGroups.has(exercise.superset_group_id)) return;
    
                                  const group = sortedExercises.filter(e => e.superset_group_id === exercise.superset_group_id);
                                  processedSupersetGroups.add(exercise.superset_group_id);
                                  const isSelected = group.every(ex => selectedPlanExerciseIds.includes(ex.id));
                                  const exerciseNames = group.map(e => allExercises.find(ae => ae.id === e.exercise_id)?.name || `Gyakorlat #${e.exercise_id}`).join(", ");
    
                                  const itemId = `group-${exercise.superset_group_id}`;
                                  const isDropTarget = dropIndicator?.targetId === itemId;

                                  if (isDropTarget && dropIndicator.position === "top") {
                                    elements.push(
                                      <div 
                                        key={`drop-top-${itemId}`} 
                                        className="my-2 px-2 animate-in fade-in duration-150" 
                                      onDragOver={handleIndicatorDragOver}
                                        onDrop={(e) => handleDrop(e, activeDay.id, itemId, "top")}
                                      >
                                        <div className="planner-drop-line" />
                                      </div>
                                    );
                                  }

                                  elements.push(
                                    <div
                                      key={itemId}
                                      draggable
                                      onDragStart={(e) => handleDragStart(e, itemId)}
                                      onDragEnd={handleDragEnd}
                                      onDragOver={(e) => handleDragOver(e, itemId)}
                                      onDrop={(e) => handleDrop(e, activeDay.id, itemId)}
                                      className={`planner-item exercise-row group flex items-center justify-between py-2 px-2 rounded-lg transition-colors cursor-pointer ${isSelected ? "border border-[var(--accent)]/50 text-[var(--foreground)]" : "hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)]"} ${draggedItemId === itemId ? 'planner-item-dragging' : ''}`}
                                      style={{ viewTransitionName: itemId } as any}
                                      onClick={(e) => {
                                        const groupIds = group.map(ex => ex.id);
                                        const allCurrentlySelected = groupIds.every(id => selectedPlanExerciseIds.includes(id));
                                        const newSelection = allCurrentlySelected
                                          ? selectedPlanExerciseIds.filter(id => !groupIds.includes(id))
                                          : [...new Set([...selectedPlanExerciseIds, ...groupIds])];
                                        setSelectedPlanExerciseIds(newSelection);
                                        setMenuAnchor(e.currentTarget);
                                      }}
                                    >
                                      <div className="flex items-center gap-3">
                                        <div className="cursor-grab active:cursor-grabbing p-1 -ml-1 app-muted hover:text-[var(--foreground)]">
                                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9h16.5m-16.5 6.75h16.5" />
                                          </svg>
                                        </div>
                                        <span className="app-muted font-mono text-xs w-4 text-center select-none">{exercise.order_index}.</span>
                                        <span className="text-[var(--foreground)] font-medium text-sm">
                                          {exerciseNames}
                                          <span className="text-[var(--accent)] font-normal ml-1">szuperszett</span>
                                        </span>
                                      </div>
                                    </div>
                                  );

                                  if (isDropTarget && dropIndicator.position === "bottom") {
                                    elements.push(
                                      <div 
                                        key={`drop-bottom-${itemId}`} 
                                        className="my-2 px-2 animate-in fade-in duration-150" 
                                        onDragOver={handleIndicatorDragOver}
                                        onDrop={(e) => handleDrop(e, activeDay.id, itemId, "bottom")}
                                      >
                                        <div className="planner-drop-line" />
                                      </div>
                                    );
                                  }
                                }
                                else {
                                  const exerciseInfo = allExercises.find((e) => e.id === exercise.exercise_id);
                                  const muscleGroup = muscleGroupsById.get(exerciseInfo?.muscle_group_id || 0);
                                  const isSelected = selectedPlanExerciseIds.includes(exercise.id);
                                  
                                  const itemId = `exercise-${exercise.id}`;
                                  const isDropTarget = dropIndicator?.targetId === itemId;

                                  if (isDropTarget && dropIndicator.position === "top") {
                                    elements.push(
                                      <div 
                                        key={`drop-top-${itemId}`} 
                                        className="my-2 px-2 animate-in fade-in duration-150" 
                                        onDragOver={handleIndicatorDragOver}
                                        onDrop={(e) => handleDrop(e, activeDay.id, itemId, "top")}
                                      >
                                        <div className="planner-drop-line" />
                                      </div>
                                    );
                                  }

                                  elements.push(
                                    <div
                                      key={itemId}
                                      draggable
                                      onDragStart={(e) => handleDragStart(e, itemId)}
                                      onDragEnd={handleDragEnd}
                                      onDragOver={(e) => handleDragOver(e, itemId)}
                                      onDrop={(e) => handleDrop(e, activeDay.id, itemId)}
                                      className={`planner-item exercise-row group flex items-center justify-between py-2 px-2 rounded-lg transition-colors cursor-pointer ${isSelected ? "border border-[var(--accent)]/50 text-[var(--foreground)]" : "hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)]"} ${draggedItemId === itemId ? 'planner-item-dragging' : ''}`}
                                      style={{ viewTransitionName: itemId } as any}
                                      onClick={(e) => handleToggleExerciseSelection(exercise.id, e.currentTarget)}
                                    >
                                      <div className="flex items-center gap-3">
                                        <div className="cursor-grab active:cursor-grabbing p-1 -ml-1 app-muted hover:text-[var(--foreground)]">
                                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9h16.5m-16.5 6.75h16.5" />
                                          </svg>
                                        </div>
                                        <span className="app-muted font-mono text-xs w-4 text-center select-none">{exercise.order_index}.</span>
                                        <span className="text-[var(--foreground)] font-medium text-sm">{exerciseInfo?.name ?? `Gyakorlat #${exercise.exercise_id}`}</span>
                                        {muscleGroup && <span className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--border)] app-muted">{muscleGroup}</span>}
                                      </div>
                                    </div>
                                  );

                                  if (isDropTarget && dropIndicator.position === "bottom") {
                                    elements.push(
                                      <div 
                                        key={`drop-bottom-${itemId}`} 
                                        className="my-2 px-2 animate-in fade-in duration-150" 
                                        onDragOver={handleIndicatorDragOver}
                                        onDrop={(e) => handleDrop(e, activeDay.id, itemId, "bottom")}
                                      >
                                        <div className="planner-drop-line" />
                                      </div>
                                    );
                                  }
                                }
                              });
    
                              return elements;
                          })()}
                        </div>

                        {/* Gyakorlat hozzáadása */}
                        {addingExerciseDayId === activeDay.id ? (
                          <div className="animate-in fade-in slide-in-from-top-2 mt-2 space-y-2">
                            <p className="text-[11px] app-muted uppercase tracking-wide">Új gyakorlat a naphoz</p>
                            <div className="flex gap-2">
                              <select
                                value={newExerciseByDay[activeDay.id] ?? ""}
                                onChange={(event) =>
                                  setNewExerciseByDay((prev) => ({
                                    ...prev,
                                    [activeDay.id]:
                                      event.target.value === "" ? "" : Number(event.target.value),
                                  }))
                                }
                                className="flex-1 app-input text-sm"
                                autoFocus
                              >
                                <option value="">Válassz gyakorlatot...</option>
                                {allExercises.map((exercise) => (
                                  <option key={exercise.id} value={exercise.id}>
                                    {exercise.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleAddExerciseToDay(activeDay.id)}
                                disabled={saving || !newExerciseByDay[activeDay.id]}
                                className="px-3 py-2 rounded-lg app-btn-primary text-sm font-semibold disabled:opacity-50"
                              >
                                Hozzáad
                              </button>
                              <button type="button" onClick={() => setAddingExerciseDayId(null)} className="px-3 py-2 rounded-lg app-btn-secondary text-sm">Mégse</button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-3 planner-add-row">
                            <div className="planner-add-line" />
                            <button
                              type="button"
                              onClick={() => setAddingExerciseDayId(activeDay.id)}
                              className="planner-add-trigger text-xs app-muted whitespace-nowrap"
                            >
                              + Gyakorlat hozzáadása
                            </button>
                            <div className="planner-add-line" />
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {menuPosition && (
        <div
          style={{
            position: "fixed",
            top: `${menuPosition.top}px`,
            left: `${menuPosition.left}px`,
            transform: "translateX(-50%)",
          }}
          className="flex items-center gap-1 p-1 rounded-full border border-[var(--border)] bg-[var(--background)]/92 backdrop-blur z-50 animate-in fade-in zoom-in-95"
        >
          <span className="text-xs font-medium text-[var(--foreground)] pl-3 pr-2">
            {selectedPlanExerciseIds.length} kijelölve
          </span>
          <div className="h-4 w-px bg-[var(--border)]"></div>
          {selectedPlanExerciseIds.length >= 2 && !unlinkableGroupId && (
            <button
              onClick={handleLinkSelected}
              disabled={saving}
              className="px-3 py-1.5 rounded-full app-btn-primary text-xs font-semibold disabled:opacity-50"
            >
              Szuperszettbe
            </button>
          )}
          {unlinkableGroupId && (
            <button
              onClick={handleUnlinkSelected}
              disabled={saving}
              className="px-3 py-1.5 rounded-full app-btn-secondary text-xs font-semibold disabled:opacity-50"
            >
              Szétválasztás
            </button>
          )}
          <button onClick={handleDeleteSelected} disabled={saving} className="px-3 py-1.5 rounded-full border border-red-500/50 text-red-500 text-xs font-semibold hover:text-red-400 disabled:opacity-50">
            Törlés
          </button>
        </div>
      )}
    </AppShell>
  );
}

export default function PlannerPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Edzéstervező">
          <div className="h-6 w-28 rounded bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" aria-hidden="true" />
        </AppShell>
      }
    >
      <PlannerPageContent />
    </Suspense>
  );
}
