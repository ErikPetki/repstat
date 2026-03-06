"use client";

import { CSSProperties, FormEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  closestCenter,
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { AppShell } from "@/components/layout/AppShell";
import { PlannerExercisesTabs } from "@/components/layout/PlannerExercisesTabs";
import { SwipeRevealRow } from "@/components/ui/SwipeRevealRow";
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

function SortablePlannerItem({
  id,
  className,
  style,
  onClick,
  children,
}: {
  id: string;
  className: string;
  style?: CSSProperties;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  children: (handleProps: {
    attributes: ReturnType<typeof useSortable>["attributes"];
    listeners: ReturnType<typeof useSortable>["listeners"];
    setActivatorNodeRef: ReturnType<typeof useSortable>["setActivatorNodeRef"];
    isDragging: boolean;
  }) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id,
    transition: {
      duration: 140,
      easing: "cubic-bezier(0.2, 0, 0, 1)",
    },
  });
  const sortableStyle: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    ...style,
  };

  return (
    <div
      ref={setNodeRef}
      style={sortableStyle}
      className={`${className} ${isDragging ? "planner-item-dragging" : ""}`}
      onClick={onClick}
    >
      {children({ attributes, listeners, setActivatorNodeRef, isDragging })}
    </div>
  );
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
  const [draggedOverId, setDraggedOverId] = useState<string | null>(null);
  const [isPlanMenuOpen, setIsPlanMenuOpen] = useState(false);
  const [isRenamingPlan, setIsRenamingPlan] = useState(false);
  const [renamingPlanName, setRenamingPlanName] = useState("");
  const [isRenamingDay, setIsRenamingDay] = useState(false);
  const [renamingDayName, setRenamingDayName] = useState("");
  const [openPlanSwipeId, setOpenPlanSwipeId] = useState<number | null>(null);
  const [openDayExerciseSwipeId, setOpenDayExerciseSwipeId] = useState<string | null>(null);
  const [replacingPlanExerciseId, setReplacingPlanExerciseId] = useState<number | null>(null);
  const lastDragEndAtRef = useRef(0);
  const dragOverRafRef = useRef<number | null>(null);
  const pendingDraggedOverIdRef = useRef<string | null>(null);
  const committedDraggedOverIdRef = useRef<string | null>(null);
  const planMenuRef = useRef<HTMLDivElement | null>(null);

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
      setOpenPlanSwipeId(null);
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
    if (!selectedPlanDetail || activeDayId === null) {
      setRenamingDayName("");
      setIsRenamingDay(false);
      setOpenDayExerciseSwipeId(null);
      setReplacingPlanExerciseId(null);
      return;
    }
    const activeDay = selectedPlanDetail.days.find((day) => day.id === activeDayId);
    setRenamingDayName(activeDay?.name ?? "");
    setOpenDayExerciseSwipeId(null);
    setReplacingPlanExerciseId(null);
  }, [selectedPlanDetail, activeDayId]);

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

      setOpenPlanSwipeId((prev) => (prev === planId ? null : prev));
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

  async function handleRenameDaySubmit(event: FormEvent) {
    event.preventDefault();
    if (!selectedPlanDetail || activeDayId === null) return;

    const trimmed = renamingDayName.trim();
    if (!trimmed) return;
    const activeDay = selectedPlanDetail.days.find((day) => day.id === activeDayId);
    if (!activeDay) return;
    if (trimmed === activeDay.name.trim()) {
      setIsRenamingDay(false);
      return;
    }

    try {
      setSaving(true);
      setError(null);
      await apiFetch<PlanDay>(`/planner/days/${activeDayId}`, {
        method: "PUT",
        auth: true,
        body: { name: trimmed },
      });

      const refreshed = await apiFetch<WorkoutPlanDetail>(
        `/planner/plans/${selectedPlanDetail.id}/detail`,
        { auth: true }
      );
      setSelectedPlanDetail(refreshed);
      setIsRenamingDay(false);
      setIsDayMenuOpen(false);
    } catch (renameError) {
      console.error(renameError);
      setError("Nem sikerült átnevezni a napot.");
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
      setSelectedPlanExerciseIds((prev) => prev.filter((id) => id !== planExerciseId));
      setOpenDayExerciseSwipeId(null);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a gyakorlatot.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePlanExerciseGroup(planExerciseIds: number[]) {
    if (planExerciseIds.length === 0) return;
    if (!confirm(`${planExerciseIds.length} gyakorlat törlésére készülsz. Biztos vagy benne?`)) return;

    try {
      setSaving(true);
      setError(null);
      await Promise.all(
        planExerciseIds.map((id) =>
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
      setSelectedPlanExerciseIds((prev) => prev.filter((id) => !planExerciseIds.includes(id)));
      setOpenDayExerciseSwipeId(null);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a gyakorlatokat.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReplacePlanExercise(planExerciseId: number, nextExerciseId: number) {
    try {
      setSaving(true);
      setError(null);
      await apiFetch<PlanExercise>(`/planner/exercises/${planExerciseId}`, {
        method: "PUT",
        auth: true,
        body: { exercise_id: nextExerciseId },
      });

      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
      setReplacingPlanExerciseId(null);
      setOpenDayExerciseSwipeId(null);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült lecserélni a gyakorlatot.");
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

  // --- Drag and Drop Handlers (dnd-kit) ---
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const getVisualItemIds = (sortedExercises: PlanExercise[]) => {
    const visualIds: string[] = [];
    const processedSupersetGroups = new Set<number>();

    sortedExercises.forEach((exercise) => {
      if (exercise.superset_group_id) {
        if (processedSupersetGroups.has(exercise.superset_group_id)) return;
        processedSupersetGroups.add(exercise.superset_group_id);
        visualIds.push(`group-${exercise.superset_group_id}`);
      } else {
        visualIds.push(`exercise-${exercise.id}`);
      }
    });

    return visualIds;
  };

  const getExercisesForVisualId = (exercises: PlanExercise[], visualId: string) => {
    if (visualId.startsWith("group-")) {
      const groupId = Number(visualId.replace("group-", ""));
      return exercises.filter((exercise) => exercise.superset_group_id === groupId);
    }
    const exerciseId = Number(visualId.replace("exercise-", ""));
    return exercises.filter((exercise) => exercise.id === exerciseId);
  };

  const reorderExercisesByVisualIds = async (
    dayId: number,
    activeVisualId: string,
    overVisualId: string
  ) => {
    if (!selectedPlanDetail || activeVisualId === overVisualId) {
      setDraggedItemId(null);
      return;
    }

    const activeDay = selectedPlanDetail.days.find((day) => day.id === dayId);
    if (!activeDay) {
      setDraggedItemId(null);
      return;
    }

    const sortedExercises = activeDay.exercises.slice().sort((a, b) => a.order_index - b.order_index);
    const visualIds = getVisualItemIds(sortedExercises);
    const oldIndex = visualIds.indexOf(activeVisualId);
    const newIndex = visualIds.indexOf(overVisualId);

    if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
      setDraggedItemId(null);
      return;
    }

    const reorderedVisualIds = arrayMove(visualIds, oldIndex, newIndex);
    const reorderedExercises = reorderedVisualIds.flatMap((visualId) =>
      getExercisesForVisualId(sortedExercises, visualId)
    );
    const updatedExercises = reorderedExercises.map((exercise, index) => ({
      ...exercise,
      order_index: index + 1,
    }));

    const updateState = () => {
      if (!selectedPlanDetail) return;
      const updatedDays = selectedPlanDetail.days.map((day) =>
        day.id === dayId ? { ...day, exercises: updatedExercises } : day
      );
      setSelectedPlanDetail({ ...selectedPlanDetail, days: updatedDays });
      setDraggedItemId(null);
    };
    updateState();

    await apiFetch(`/planner/days/${dayId}/exercises/reorder`, {
      method: "POST",
      auth: true,
      body: { exercise_ids: updatedExercises.map((exercise) => exercise.id) },
    });
  };

  const handleDndDragStart = (event: DragStartEvent) => {
    setOpenDayExerciseSwipeId(null);
    setReplacingPlanExerciseId(null);
    setDraggedItemId(String(event.active.id));
    setDraggedOverId(null);
    pendingDraggedOverIdRef.current = null;
    committedDraggedOverIdRef.current = null;
  };

  const handleDndDragOver = (event: DragOverEvent) => {
    pendingDraggedOverIdRef.current = event.over ? String(event.over.id) : null;
    if (dragOverRafRef.current !== null) return;
    dragOverRafRef.current = window.requestAnimationFrame(() => {
      dragOverRafRef.current = null;
      const nextOverId = pendingDraggedOverIdRef.current;
      if (committedDraggedOverIdRef.current === nextOverId) return;
      committedDraggedOverIdRef.current = nextOverId;
      setDraggedOverId(nextOverId);
    });
  };

  const handleDndDragCancel = () => {
    if (dragOverRafRef.current !== null) {
      window.cancelAnimationFrame(dragOverRafRef.current);
      dragOverRafRef.current = null;
    }
    pendingDraggedOverIdRef.current = null;
    committedDraggedOverIdRef.current = null;
    lastDragEndAtRef.current = Date.now();
    setDraggedItemId(null);
    setDraggedOverId(null);
  };

  const handleDndDragEnd = async (event: DragEndEvent) => {
    if (dragOverRafRef.current !== null) {
      window.cancelAnimationFrame(dragOverRafRef.current);
      dragOverRafRef.current = null;
    }
    pendingDraggedOverIdRef.current = null;
    committedDraggedOverIdRef.current = null;
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;

    if (!overId || activeId === overId || activeDayId === null) {
      lastDragEndAtRef.current = Date.now();
      setDraggedItemId(null);
      setDraggedOverId(null);
      return;
    }

    lastDragEndAtRef.current = Date.now();
    await reorderExercisesByVisualIds(activeDayId, activeId, overId);
    setDraggedOverId(null);
  };

  return (
    <AppShell
      title={selectedPlanDetail?.name ?? undefined}
      mobileTitle={
        selectedPlanDetail
          ? `Tervek ⸱ ${selectedPlanDetail.name}`
          : "Tervek"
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
                <section>
                  <div className="divide-y divide-[var(--border)]">
                    {plans.map((plan) => (
                      <SwipeRevealRow
                        key={plan.id}
                        rowId={plan.id}
                        openRowId={openPlanSwipeId}
                        setOpenRowId={setOpenPlanSwipeId}
                        onDelete={() => handleDeletePlan(plan.id)}
                      >
                        <button
                          type="button"
                          onClick={() => router.push(`/planner?id=${plan.id}`)}
                          className="w-full py-4 text-left transition-colors hover:text-[var(--accent)]"
                        >
                          <div className="text-2xl sm:text-3xl font-semibold text-[var(--foreground)] tracking-tight">{plan.name}</div>
                          {plan.description && (
                            <div className="mt-1 text-sm app-muted">{plan.description}</div>
                          )}
                        </button>
                      </SwipeRevealRow>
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
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 flex items-start gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlanDetail(null);
                      router.push("/planner");
                    }}
                    className="inline-flex items-center justify-center h-11 w-11 -ml-1.5 -mr-1 app-muted hover:text-[var(--foreground)] transition-colors shrink-0 mt-0.5"
                    aria-label="Vissza"
                    title="Vissza"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                    </svg>
                  </button>
                  <div className="min-w-0 flex-1">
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
                  <div className="mt-1.5">
                    <span className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--foreground)]">
                      {selectedPlanDetail.name}
                    </span>
                  </div>
                  </div>
                  </div>
                  <div className="relative shrink-0 mt-1" ref={planMenuRef}>
                    <button
                      type="button"
                      onClick={() => setIsPlanMenuOpen((prev) => !prev)}
                      className="h-9 w-9 inline-flex items-center justify-center app-muted hover:text-[var(--foreground)] transition-colors"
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
                            setIsAddingDay(true);
                            setIsRenamingDay(false);
                            setNewDayName("");
                          }}
                          className="w-full text-left px-3 py-2 rounded-md text-sm text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]"
                        >
                          Új nap hozzáadása
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const activeDay = selectedPlanDetail.days.find((day) => day.id === activeDayId);
                            setRenamingDayName(activeDay?.name ?? "");
                            setIsRenamingDay(true);
                            setIsAddingDay(false);
                            setIsPlanMenuOpen(false);
                          }}
                          disabled={activeDayId === null}
                          className="w-full text-left px-3 py-2 rounded-md text-sm text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] disabled:opacity-40"
                        >
                          Nap átnevezése
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeDayId !== null) handleDeleteDay(activeDayId);
                            setIsPlanMenuOpen(false);
                          }}
                          disabled={activeDayId === null}
                          className="w-full text-left px-3 py-2 rounded-md text-sm text-red-500 hover:bg-red-500/10 disabled:opacity-40"
                        >
                          Nap törlése
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeDayId !== null) setAddingExerciseDayId(activeDayId);
                            setIsAddingDay(false);
                            setIsRenamingDay(false);
                            setIsPlanMenuOpen(false);
                          }}
                          disabled={activeDayId === null}
                          className="w-full text-left px-3 py-2 rounded-md text-sm text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] disabled:opacity-40"
                        >
                          Gyakorlat hozzáadása
                        </button>
                        <div className="my-1 h-px bg-[var(--border)]" />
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
                </div>

                {/* Napok Navigációja (Text-only) */}
                <div className="sticky top-0 z-10 border-b border-[var(--border)] bg-transparent">
                  <div
                    className="grid w-full"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(selectedPlanDetail.days.length, 1)}, minmax(0, 1fr))`,
                    }}
                  >
                    {selectedPlanDetail.days
                      .slice()
                      .sort((a, b) => a.order_index - b.order_index)
                      .map((day) => {
                        const isActive = activeDayId === day.id;
                        return (
                          <button
                            key={day.id}
                            onClick={() => {
                              setActiveDayId(day.id);
                              setIsRenamingDay(false);
                              setIsAddingDay(false);
                            }}
                            className={`w-full py-3 text-base font-semibold text-center transition-colors border-b-2 ${
                              isActive
                                ? "text-[var(--accent)] border-[var(--accent)]"
                                : "text-[var(--foreground)] border-transparent hover:text-[var(--accent-strong)]"
                            }`}
                          >
                            {day.name}
                          </button>
                        );
                      })}
                  </div>
                </div>
                {isAddingDay && (
                  <form onSubmit={handleCreateDay} className="mt-3 flex items-center gap-2 max-w-lg">
                    <input
                      type="text"
                      value={newDayName}
                      onChange={(event) => setNewDayName(event.target.value)}
                      placeholder="Nap neve..."
                      className="app-input text-sm"
                      autoFocus
                    />
                    <button type="submit" className="px-3 py-2 rounded-lg app-btn-primary text-sm" disabled={saving || !newDayName.trim()}>
                      Hozzáad
                    </button>
                    <button
                      type="button"
                      className="px-3 py-2 rounded-lg app-btn-secondary text-sm"
                      onClick={() => {
                        setNewDayName("");
                        setIsAddingDay(false);
                      }}
                    >
                      Mégse
                    </button>
                  </form>
                )}
                {isRenamingDay && activeDayId !== null && (
                  <form onSubmit={handleRenameDaySubmit} className="mt-3 flex items-center gap-2 max-w-lg">
                    <input
                      type="text"
                      value={renamingDayName}
                      onChange={(event) => setRenamingDayName(event.target.value)}
                      className="app-input text-sm"
                      autoFocus
                    />
                    <button type="submit" className="px-3 py-2 rounded-lg app-btn-primary text-sm" disabled={saving || !renamingDayName.trim()}>
                      Mentés
                    </button>
                    <button
                      type="button"
                      className="px-3 py-2 rounded-lg app-btn-secondary text-sm"
                      onClick={() => {
                        const activeDay = selectedPlanDetail.days.find((day) => day.id === activeDayId);
                        setRenamingDayName(activeDay?.name ?? "");
                        setIsRenamingDay(false);
                      }}
                    >
                      Mégse
                    </button>
                  </form>
                )}

                {/* Aktív nap tartalma */}
                <div className="pt-4">
                  {(() => {
                    const activeDay = selectedPlanDetail.days.find(d => d.id === activeDayId);
                    if (!activeDay) {
                      return <p className="text-sm app-muted">Válassz egy napot a szerkesztéshez, vagy adj hozzá újat.</p>;
                    }

                    const sortedExercises = activeDay.exercises.slice().sort((a, b) => a.order_index - b.order_index);
                    const visualItems = getVisualItemIds(sortedExercises).map((itemId) => {
                      if (itemId.startsWith("group-")) {
                        const groupId = Number(itemId.replace("group-", ""));
                        const groupExercises = sortedExercises.filter(
                          (exercise) => exercise.superset_group_id === groupId
                        );
                        return { type: "group" as const, itemId, groupExercises };
                      }
                      const planExerciseId = Number(itemId.replace("exercise-", ""));
                      const planExercise = sortedExercises.find((exercise) => exercise.id === planExerciseId);
                      return { type: "exercise" as const, itemId, planExercise };
                    });
                    const visualItemIds = visualItems.map((item) => item.itemId);
                    const projectedVisualItemIds =
                      draggedItemId && draggedOverId
                        ? (() => {
                            const oldIndex = visualItemIds.indexOf(draggedItemId);
                            const newIndex = visualItemIds.indexOf(draggedOverId);
                            if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return visualItemIds;
                            return arrayMove(visualItemIds, oldIndex, newIndex);
                          })()
                        : visualItemIds;
                    const displayIndexByItemId = new Map(
                      projectedVisualItemIds.map((itemId, index) => [itemId, index + 1])
                    );
                    const replacingPlanExercise = replacingPlanExerciseId
                      ? sortedExercises.find((exercise) => exercise.id === replacingPlanExerciseId)
                      : null;

                    return (
                      <div className="space-y-4">
                        <div className="space-y-2.5">
                          {visualItems.length === 0 && addingExerciseDayId !== activeDay.id ? (
                            <p className="app-muted italic text-xs">Nincs gyakorlat ehhez a naphoz.</p>
                          ) : (
                            <DndContext
                              sensors={sensors}
                              collisionDetection={closestCenter}
                              modifiers={[restrictToVerticalAxis]}
                              autoScroll={true}
                              onDragStart={handleDndDragStart}
                              onDragOver={handleDndDragOver}
                              onDragCancel={handleDndDragCancel}
                              onDragEnd={handleDndDragEnd}
                            >
                              <SortableContext
                                items={visualItems.map((item) => item.itemId)}
                                strategy={verticalListSortingStrategy}
                              >
                                {visualItems.map((item) => {
                                  if (item.type === "group") {
                                    const group = item.groupExercises;
                                    const representativeExercise = group[0];
                                    const isSelected = group.every((exercise) =>
                                      selectedPlanExerciseIds.includes(exercise.id)
                                    );
                                    const exerciseNames = group
                                      .map(
                                        (exercise) =>
                                          allExercises.find((allExercise) => allExercise.id === exercise.exercise_id)?.name
                                          || `Gyakorlat #${exercise.exercise_id}`
                                      )
                                      .join(", ");
                                    const groupExerciseIds = group.map((exercise) => exercise.id);

                                    return (
                                      <SwipeRevealRow
                                        key={item.itemId}
                                        rowId={item.itemId}
                                        openRowId={openDayExerciseSwipeId}
                                        setOpenRowId={setOpenDayExerciseSwipeId}
                                        className="overflow-visible"
                                        onDelete={() => handleDeletePlanExerciseGroup(groupExerciseIds)}
                                        disabled={saving || Boolean(draggedItemId)}
                                      >
                                        <SortablePlannerItem
                                          id={item.itemId}
                                          className={`planner-item exercise-row group flex items-center justify-between py-3 px-3 rounded-lg transition-colors cursor-pointer select-none [-webkit-touch-callout:none] ${
                                            isSelected
                                              ? "border border-[var(--accent)]/50 text-[var(--foreground)]"
                                              : "hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)]"
                                          } ${draggedItemId === item.itemId ? "planner-item-dragging" : ""} ${draggedItemId ? "planner-item--dragging-active" : ""}`}
                                          onClick={(event) => {
                                            if (Date.now() - lastDragEndAtRef.current < 220) return;
                                            const allCurrentlySelected = groupExerciseIds.every((id) =>
                                              selectedPlanExerciseIds.includes(id)
                                            );
                                            const newSelection = allCurrentlySelected
                                              ? selectedPlanExerciseIds.filter((id) => !groupExerciseIds.includes(id))
                                              : [...new Set([...selectedPlanExerciseIds, ...groupExerciseIds])];
                                            setSelectedPlanExerciseIds(newSelection);
                                            setMenuAnchor(event.currentTarget);
                                          }}
                                        >
                                          {({ attributes, listeners, setActivatorNodeRef }) => (
                                            <div className="flex items-start justify-between gap-3 w-full min-w-0">
                                              <div className="flex items-start gap-3 min-w-0">
                                                <span className="app-muted font-mono text-xs w-5 text-center select-none mt-0.5">
                                                  {displayIndexByItemId.get(item.itemId) ?? representativeExercise.order_index}.
                                                </span>
                                                <div className="min-w-0">
                                                  <p className="text-[var(--foreground)] font-semibold text-[15px] leading-5 break-words">
                                                    {exerciseNames}
                                                  </p>
                                                  <p className="text-[11px] uppercase tracking-wide text-[var(--accent)] mt-1">Szuperszett</p>
                                                </div>
                                              </div>
                                              <button
                                                ref={setActivatorNodeRef}
                                                type="button"
                                                className="cursor-grab active:cursor-grabbing p-1 mt-0.5 app-muted hover:text-[var(--foreground)] touch-none shrink-0"
                                                aria-label="Elem mozgatása"
                                                {...attributes}
                                                {...listeners}
                                              >
                                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9h16.5m-16.5 6.75h16.5" />
                                                </svg>
                                              </button>
                                            </div>
                                          )}
                                        </SortablePlannerItem>
                                      </SwipeRevealRow>
                                    );
                                  }

                                  const exercise = item.planExercise;
                                  if (!exercise) return null;
                                  const exerciseInfo = allExercises.find((allExercise) => allExercise.id === exercise.exercise_id);
                                  const muscleGroup = muscleGroupsById.get(exerciseInfo?.muscle_group_id || 0);
                                  const isSelected = selectedPlanExerciseIds.includes(exercise.id);

                                  return (
                                    <SwipeRevealRow
                                      key={item.itemId}
                                      rowId={item.itemId}
                                      openRowId={openDayExerciseSwipeId}
                                      setOpenRowId={setOpenDayExerciseSwipeId}
                                      className="overflow-visible"
                                      onEdit={() => {
                                        setReplacingPlanExerciseId(exercise.id);
                                      }}
                                      editLabel="Csere"
                                      editVariant="swap"
                                      onDelete={() => handleDeletePlanExercise(exercise.id)}
                                      disabled={saving || Boolean(draggedItemId)}
                                    >
                                      <SortablePlannerItem
                                        id={item.itemId}
                                        className={`planner-item exercise-row group flex items-center justify-between py-3 px-3 rounded-lg transition-colors cursor-pointer select-none [-webkit-touch-callout:none] ${
                                          isSelected
                                            ? "border border-[var(--accent)]/50 text-[var(--foreground)]"
                                            : "hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)]"
                                        } ${draggedItemId === item.itemId ? "planner-item-dragging" : ""} ${draggedItemId ? "planner-item--dragging-active" : ""}`}
                                        onClick={(event) => {
                                          if (Date.now() - lastDragEndAtRef.current < 220) return;
                                          handleToggleExerciseSelection(exercise.id, event.currentTarget);
                                        }}
                                      >
                                        {({ attributes, listeners, setActivatorNodeRef }) => (
                                          <div className="flex items-start justify-between gap-3 w-full min-w-0">
                                            <div className="flex items-start gap-3 min-w-0">
                                              <span className="app-muted font-mono text-xs w-5 text-center select-none mt-0.5">
                                                {displayIndexByItemId.get(item.itemId) ?? exercise.order_index}.
                                              </span>
                                              <div className="min-w-0">
                                                <p className="text-[var(--foreground)] font-semibold text-[15px] leading-5 break-words">
                                                  {exerciseInfo?.name ?? `Gyakorlat #${exercise.exercise_id}`}
                                                  {muscleGroup && (
                                                    <span className="ml-2 text-[11px] font-normal app-muted opacity-80 align-middle">
                                                      {muscleGroup}
                                                    </span>
                                                  )}
                                                </p>
                                              </div>
                                            </div>
                                            <button
                                              ref={setActivatorNodeRef}
                                              type="button"
                                              className="cursor-grab active:cursor-grabbing p-1 mt-0.5 app-muted hover:text-[var(--foreground)] touch-none shrink-0"
                                              aria-label="Elem mozgatása"
                                              {...attributes}
                                              {...listeners}
                                            >
                                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9h16.5m-16.5 6.75h16.5" />
                                              </svg>
                                            </button>
                                          </div>
                                        )}
                                      </SortablePlannerItem>
                                    </SwipeRevealRow>
                                  );
                                })}
                              </SortableContext>
                            </DndContext>
                          )}
                        </div>

                        {replacingPlanExercise ? (
                          <div className="mt-2">
                            <select
                              onChange={(event) => {
                                const nextValue = Number(event.target.value);
                                if (!Number.isFinite(nextValue) || nextValue === replacingPlanExercise.exercise_id) return;
                                handleReplacePlanExercise(replacingPlanExercise.id, nextValue);
                              }}
                              onBlur={() => {
                                setReplacingPlanExerciseId(null);
                              }}
                              className="w-full app-input text-base"
                              autoFocus
                            >
                              {allExercises
                                .filter((exercise) => exercise.id !== replacingPlanExercise.exercise_id)
                                .map((exercise) => (
                                  <option key={exercise.id} value={exercise.id}>
                                    {exercise.name}
                                  </option>
                                ))}
                            </select>
                          </div>
                        ) : null}

                        {/* Gyakorlat hozzáadása */}
                        {addingExerciseDayId === activeDay.id ? (
                          <div className="animate-in fade-in slide-in-from-top-2 mt-2 space-y-3">
                            <p className="text-[11px] app-muted uppercase tracking-wide">Új gyakorlat a naphoz</p>
                            <div className="flex gap-3">
                              <select
                                value={newExerciseByDay[activeDay.id] ?? ""}
                                onChange={(event) =>
                                  setNewExerciseByDay((prev) => ({
                                    ...prev,
                                    [activeDay.id]:
                                      event.target.value === "" ? "" : Number(event.target.value),
                                  }))
                                }
                                className="flex-1 app-input text-base"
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
                                className="px-4 py-2.5 rounded-lg app-btn-primary text-sm font-semibold disabled:opacity-50"
                              >
                                Hozzáad
                              </button>
                              <button type="button" onClick={() => setAddingExerciseDayId(null)} className="px-4 py-2.5 rounded-lg app-btn-secondary text-sm font-medium">Mégse</button>
                            </div>
                          </div>
                        ) : null}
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
          className="flex items-center gap-1 p-1 rounded-lg border border-[var(--border)] bg-[var(--background)]/92 backdrop-blur z-50 animate-in fade-in zoom-in-95"
        >
          <span className="text-xs font-medium text-[var(--foreground)] pl-3 pr-2">
            {selectedPlanExerciseIds.length} kijelölve
          </span>
          <div className="h-4 w-px bg-[var(--border)]"></div>
          {selectedPlanExerciseIds.length >= 2 && !unlinkableGroupId && (
            <button
              onClick={handleLinkSelected}
              disabled={saving}
              className="px-3 py-1.5 rounded-md app-btn-primary text-xs font-semibold disabled:opacity-50"
            >
              Szuperszettbe
            </button>
          )}
          {unlinkableGroupId && (
            <button
              onClick={handleUnlinkSelected}
              disabled={saving}
              className="px-3 py-1.5 rounded-md app-btn-secondary text-xs font-semibold disabled:opacity-50"
            >
              Szétválasztás
            </button>
          )}
          <button onClick={handleDeleteSelected} disabled={saving} className="px-3 py-1.5 rounded-md border border-red-500/50 text-red-500 text-xs font-semibold hover:text-red-400 disabled:opacity-50">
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
        <AppShell title="Edzéstervező" mobileTitle="Tervek">
          <div className="h-6 w-28 rounded bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" aria-hidden="true" />
        </AppShell>
      }
    >
      <PlannerPageContent />
    </Suspense>
  );
}
