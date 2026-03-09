"use client";

import { CSSProperties, FormEvent, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { SwipeRevealRow } from "@/components/ui/SwipeRevealRow";
import { apiFetch } from "@/lib/api";
import { startDaySession as startWorkoutDaySession } from "@/lib/workout/startDaySession";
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
  target_reps_min: number | null;
  target_reps_max: number | null;
  target_rir: number | null;
  target_rest_seconds: number | null;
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

interface LastPerformanceItem {
  exercise_id: number;
  set_id: number;
  session_id: number;
  session_date: string;
  weight: number | null;
  reps: number | null;
  rir: number | null;
}

type TargetDraft = {
  target_sets: number | null;
  target_reps_min: number | null;
  target_reps_max: number | null;
  target_rir: number | null;
  target_rest_seconds: number | null;
};

type AutoProgressSuggestion = {
  next: TargetDraft;
  reason: string;
  confidence: "low" | "medium" | "high";
  basis: string;
};

type TargetPreset = {
  id: string;
  label: string;
  target_sets: number;
  target_reps_min: number;
  target_reps_max: number;
  target_rir: number | null;
  target_rest_seconds: number | null;
};

const TARGET_PRESETS: TargetPreset[] = [
  {
    id: "hypertrophy-classic",
    label: "3x8-10 @2 RIR",
    target_sets: 3,
    target_reps_min: 8,
    target_reps_max: 10,
    target_rir: 2,
    target_rest_seconds: 90,
  },
  {
    id: "strength-volume",
    label: "4x6-8 @1-2 RIR",
    target_sets: 4,
    target_reps_min: 6,
    target_reps_max: 8,
    // A mező jelenleg egyetlen RIR értéket kezel, ezért a tartomány alsó értékét mentjük.
    target_rir: 1,
    target_rest_seconds: 120,
  },
  {
    id: "strength-5x5",
    label: "5x5",
    target_sets: 5,
    target_reps_min: 5,
    target_reps_max: 5,
    target_rir: 2,
    target_rest_seconds: 180,
  },
];

function formatRest(seconds: number | null): string | null {
  if (seconds === null || seconds <= 0) return null;
  if (seconds % 60 === 0) return `${seconds / 60} p`;
  return `${seconds} mp`;
}

function formatTargetReps(exercise: PlanExercise): string | null {
  if (exercise.target_reps_min !== null && exercise.target_reps_max !== null) {
    return `${exercise.target_reps_min}-${exercise.target_reps_max} ism`;
  }
  if (exercise.target_reps !== null) {
    return `${exercise.target_reps} ism`;
  }
  return null;
}

function formatTargetRepsCompact(exercise: PlanExercise): string | null {
  if (exercise.target_reps_min !== null && exercise.target_reps_max !== null) {
    return `${exercise.target_reps_min}-${exercise.target_reps_max}`;
  }
  if (exercise.target_reps !== null) {
    return `${exercise.target_reps}`;
  }
  return null;
}

function formatPrimaryTarget(exercise: PlanExercise): string | null {
  const reps = formatTargetRepsCompact(exercise);
  if (exercise.target_sets !== null && reps) return `${exercise.target_sets}x${reps}`;
  if (exercise.target_sets !== null) return `${exercise.target_sets}x`;
  return reps;
}

function formatPlannerTargets(exercise: PlanExercise): string {
  const chips: string[] = [];
  if (exercise.target_rir !== null) chips.push(`RIR ${exercise.target_rir}`);
  const rest = formatRest(exercise.target_rest_seconds);
  if (rest) chips.push(`Pihenő ${rest}`);
  if (chips.length > 0) return chips.join(" • ");
  return formatPrimaryTarget(exercise) ? "" : "Nincs célparaméter";
}

function formatLastPerformanceBadge(last: LastPerformanceItem): string {
  const chips: string[] = [];
  if (last.weight !== null && Number.isFinite(last.weight)) {
    chips.push(`${last.weight} kg`);
  }
  if (last.reps !== null) {
    chips.push(`${last.reps} ism`);
  }
  if (last.rir !== null) {
    chips.push(`RIR ${last.rir}`);
  }
  return chips.length > 0 ? `Legutóbb: ${chips.join(" × ")}` : "Legutóbb: naplózva";
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function buildAutoProgressSuggestion(
  draft: TargetDraft,
  lastPerformance: LastPerformanceItem | null
): AutoProgressSuggestion | null {
  if (!lastPerformance || lastPerformance.reps === null) return null;

  const next: TargetDraft = { ...draft };
  const reasons: string[] = [];
  let confidence: AutoProgressSuggestion["confidence"] = "low";

  if (draft.target_reps_min === null || draft.target_reps_max === null) {
    const baseReps = clampInt(lastPerformance.reps, 1, 50);
    next.target_reps_min = baseReps;
    next.target_reps_max = baseReps;
    if (next.target_sets === null) next.target_sets = 3;
    if (next.target_rir === null && lastPerformance.rir !== null) {
      next.target_rir = clampInt(lastPerformance.rir, 0, 10);
    }
    reasons.push("Nincs reps tartomány, ezért a legutóbbi teljesítményből kiinduló célt állítottam.");
    return {
      next,
      reason: reasons.join(" "),
      confidence: "low",
      basis: "1 legutóbbi szett (alapbeállítás-képzés)",
    };
  }

  if (lastPerformance.reps >= draft.target_reps_max) {
    const nextMax = clampInt(draft.target_reps_max + 1, 1, 50);
    const nextMin = clampInt(Math.min(draft.target_reps_min + 1, nextMax), 1, 50);
    if (nextMax !== draft.target_reps_max || nextMin !== draft.target_reps_min) {
      next.target_reps_min = nextMin;
      next.target_reps_max = nextMax;
      reasons.push("A legutóbbi ismétlésszám elérte a felső célt, ezért emeltem a reps tartományt.");
      confidence = "high";
    }
  } else if (lastPerformance.reps < draft.target_reps_min) {
    const nextMin = clampInt(draft.target_reps_min - 1, 1, 50);
    const nextMax = clampInt(Math.max(draft.target_reps_max - 1, nextMin), 1, 50);
    if (nextMax !== draft.target_reps_max || nextMin !== draft.target_reps_min) {
      next.target_reps_min = nextMin;
      next.target_reps_max = nextMax;
      reasons.push("A legutóbbi ismétlésszám a cél alatt volt, ezért kicsit visszavettem a reps tartományt.");
      confidence = "medium";
    }
  }

  if (draft.target_rir !== null && lastPerformance.rir !== null) {
    if (lastPerformance.rir <= Math.max(0, draft.target_rir - 2)) {
      const currentRest = draft.target_rest_seconds ?? 90;
      const nextRest = clampInt(currentRest + 15, 30, 900);
      if (nextRest !== draft.target_rest_seconds) {
        next.target_rest_seconds = nextRest;
        reasons.push("A szett a célhoz képest túl nehéznek tűnt, ezért növeltem a pihenőt.");
        if (confidence !== "high") confidence = "medium";
      }
    } else if (lastPerformance.rir >= draft.target_rir + 2) {
      const currentRest = draft.target_rest_seconds ?? 90;
      const nextRest = clampInt(currentRest - 15, 30, 900);
      if (nextRest !== draft.target_rest_seconds) {
        next.target_rest_seconds = nextRest;
        reasons.push("A szett a célhoz képest könnyű volt, ezért csökkentettem a pihenőt.");
        if (confidence !== "high") confidence = "medium";
      }
    }
  }

  if (reasons.length === 0) return null;
  return {
    next,
    reason: reasons.join(" "),
    confidence,
    basis:
      lastPerformance.rir === null
        ? "Legutóbbi reps teljesítmény"
        : "Legutóbbi reps + RIR teljesítmény",
  };
}

function getConfidenceMeta(confidence: AutoProgressSuggestion["confidence"]): {
  label: string;
  className: string;
} {
  if (confidence === "high") {
    return {
      label: "Magas",
      className: "border-emerald-300/50 bg-emerald-300/15 text-emerald-100",
    };
  }
  if (confidence === "medium") {
    return {
      label: "Közepes",
      className: "border-amber-300/45 bg-amber-300/10 text-amber-100",
    };
  }
  return {
    label: "Alacsony",
    className: "border-slate-300/35 bg-slate-300/10 text-slate-100",
  };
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
  const { refreshPlans, plans, exercises: allExercises, muscleGroups } = usePlannerContext();

  const selectedPlanId = searchParams.get("id") ? Number(searchParams.get("id")) : null;
  const [selectedPlanDetail, setSelectedPlanDetail] =
    useState<WorkoutPlanDetail | null>(null);

  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanDescription, setNewPlanDescription] = useState("");
  const [newDayName, setNewDayName] = useState("");
  const [newExerciseByDay, setNewExerciseByDay] = useState<Record<number, number | "">>({});

  const [loadingDetail, setLoadingDetail] = useState(false);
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
  const [editingTargetsExerciseId, setEditingTargetsExerciseId] = useState<number | null>(null);
  const [targetSetsInput, setTargetSetsInput] = useState("");
  const [targetRepsMinInput, setTargetRepsMinInput] = useState("");
  const [targetRepsMaxInput, setTargetRepsMaxInput] = useState("");
  const [targetRirInput, setTargetRirInput] = useState("");
  const [targetRestSecondsInput, setTargetRestSecondsInput] = useState("");
  const lastDragEndAtRef = useRef(0);
  const dragOverRafRef = useRef<number | null>(null);
  const pendingDraggedOverIdRef = useRef<string | null>(null);
  const committedDraggedOverIdRef = useRef<string | null>(null);
  const planMenuRef = useRef<HTMLDivElement | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [startingWorkoutDayId, setStartingWorkoutDayId] = useState<number | null>(null);
  const [lastPerformanceByExerciseId, setLastPerformanceByExerciseId] = useState<
    Record<number, LastPerformanceItem>
  >({});

  const muscleGroupsById = useMemo(
    () => new Map(muscleGroups.map((mg) => [mg.id, mg.name])),
    [muscleGroups]
  );
  const modalPanelClass =
    "bg-[var(--surface)]/35 rounded-2xl w-full max-w-md shadow-2xl shadow-black/25 p-6 border border-[var(--border)] backdrop-blur-xl";

  const openExercisesLibrary = useCallback(() => {
    router.prefetch("/exercises");
    router.push("/exercises");
  }, [router]);

  useEffect(() => {
    router.prefetch("/exercises");
  }, [router]);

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
    if (!selectedPlanId) {
      setSelectedPlanDetail(null);
      setOpenPlanSwipeId(null);
      return;
    }

    async function loadPlanDetail() {
      try {
        setLoadingDetail(true);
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
      } finally {
        setLoadingDetail(false);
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
    const activeDay = selectedPlanDetail?.days.find((day) => day.id === activeDayId);
    if (!activeDay) return;

    const uniqueExerciseIds = Array.from(
      new Set(activeDay.exercises.map((exercise) => exercise.exercise_id))
    );
    const missingExerciseIds = uniqueExerciseIds.filter(
      (exerciseId) => !(exerciseId in lastPerformanceByExerciseId)
    );
    if (missingExerciseIds.length === 0) return;

    let cancelled = false;

    (async () => {
      try {
        const params = new URLSearchParams();
        for (const exerciseId of missingExerciseIds) {
          params.append("exercise_ids", String(exerciseId));
        }
        const items = await apiFetch<LastPerformanceItem[]>(
          `/analytics/last-performance?${params.toString()}`,
          { auth: true }
        );
        if (cancelled) return;

        const nextByExerciseId: Record<number, LastPerformanceItem> = {};
        for (const item of items) {
          nextByExerciseId[item.exercise_id] = item;
        }
        setLastPerformanceByExerciseId((prev) => ({ ...prev, ...nextByExerciseId }));
      } catch (loadError) {
        console.error(loadError);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedPlanDetail, activeDayId, lastPerformanceByExerciseId]);

  useEffect(() => {
    if (!selectedPlanDetail || activeDayId === null) {
      setRenamingDayName("");
      setIsRenamingDay(false);
      setOpenDayExerciseSwipeId(null);
      setReplacingPlanExerciseId(null);
      setEditingTargetsExerciseId(null);
      return;
    }
    const activeDay = selectedPlanDetail.days.find((day) => day.id === activeDayId);
    setRenamingDayName(activeDay?.name ?? "");
    setOpenDayExerciseSwipeId(null);
    setReplacingPlanExerciseId(null);
    setEditingTargetsExerciseId(null);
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
      setIsCreateModalOpen(false);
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
      setIsPlanMenuOpen(false);
    } catch (renameError) {
      console.error(renameError);
      setError("Nem sikerült átnevezni a napot.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicateDay(dayId: number) {
    if (!selectedPlanDetail) return;
    try {
      setSaving(true);
      setError(null);
      await apiFetch<PlanDay>(`/planner/days/${dayId}/duplicate`, {
        method: "POST",
        auth: true,
      });

      const refreshed = await apiFetch<WorkoutPlanDetail>(
        `/planner/plans/${selectedPlanDetail.id}/detail`,
        { auth: true }
      );
      const orderedDays = refreshed.days.slice().sort((a, b) => a.order_index - b.order_index);
      const latestDay = orderedDays[orderedDays.length - 1];
      setSelectedPlanDetail(refreshed);
      setActiveDayId(latestDay?.id ?? null);
      setIsPlanMenuOpen(false);
      setIsAddingDay(false);
      setIsRenamingDay(false);
    } catch (duplicateError) {
      console.error(duplicateError);
      setError("Nem sikerült duplikálni a napot.");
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
  const selectedActiveDay = useMemo(() => {
    if (!selectedPlanDetail || activeDayId === null) return null;
    return selectedPlanDetail.days.find((day) => day.id === activeDayId) ?? null;
  }, [selectedPlanDetail, activeDayId]);

  const editablePlanExercise = useMemo(() => {
    if (!selectedPlanDetail || editingTargetsExerciseId === null) return null;
    return selectedPlanDetail.days
      .flatMap((day) => day.exercises)
      .find((exercise) => exercise.id === editingTargetsExerciseId) ?? null;
  }, [selectedPlanDetail, editingTargetsExerciseId]);
  const editableExerciseLastPerformance = useMemo(() => {
    if (!editablePlanExercise) return null;
    return lastPerformanceByExerciseId[editablePlanExercise.exercise_id] ?? null;
  }, [editablePlanExercise, lastPerformanceByExerciseId]);

  useEffect(() => {
    if (!editablePlanExercise) return;
    setError(null);
    setTargetSetsInput(editablePlanExercise.target_sets?.toString() ?? "");
    setTargetRepsMinInput(editablePlanExercise.target_reps_min?.toString() ?? "");
    setTargetRepsMaxInput(editablePlanExercise.target_reps_max?.toString() ?? "");
    setTargetRirInput(editablePlanExercise.target_rir?.toString() ?? "");
    setTargetRestSecondsInput(editablePlanExercise.target_rest_seconds?.toString() ?? "");
  }, [editablePlanExercise]);

  const parseNumberInput = (value: string): number | null => {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return Number.NaN;
    return parsed;
  };
  const autoProgressSuggestion = useMemo(() => {
    const draft: TargetDraft = {
      target_sets: parseNumberInput(targetSetsInput),
      target_reps_min: parseNumberInput(targetRepsMinInput),
      target_reps_max: parseNumberInput(targetRepsMaxInput),
      target_rir: parseNumberInput(targetRirInput),
      target_rest_seconds: parseNumberInput(targetRestSecondsInput),
    };
    if (Object.values(draft).some((value) => value !== null && Number.isNaN(value))) {
      return null;
    }
    return buildAutoProgressSuggestion(draft, editableExerciseLastPerformance);
  }, [
    targetSetsInput,
    targetRepsMinInput,
    targetRepsMaxInput,
    targetRirInput,
    targetRestSecondsInput,
    editableExerciseLastPerformance,
  ]);

  function applyTargetPreset(preset: TargetPreset) {
    setError(null);
    setTargetSetsInput(String(preset.target_sets));
    setTargetRepsMinInput(String(preset.target_reps_min));
    setTargetRepsMaxInput(String(preset.target_reps_max));
    setTargetRirInput(preset.target_rir !== null ? String(preset.target_rir) : "");
    setTargetRestSecondsInput(
      preset.target_rest_seconds !== null ? String(preset.target_rest_seconds) : ""
    );
  }

  function applyAutoProgressSuggestion(suggestion: AutoProgressSuggestion) {
    setError(null);
    setTargetSetsInput(suggestion.next.target_sets !== null ? String(suggestion.next.target_sets) : "");
    setTargetRepsMinInput(
      suggestion.next.target_reps_min !== null ? String(suggestion.next.target_reps_min) : ""
    );
    setTargetRepsMaxInput(
      suggestion.next.target_reps_max !== null ? String(suggestion.next.target_reps_max) : ""
    );
    setTargetRirInput(suggestion.next.target_rir !== null ? String(suggestion.next.target_rir) : "");
    setTargetRestSecondsInput(
      suggestion.next.target_rest_seconds !== null ? String(suggestion.next.target_rest_seconds) : ""
    );
  }

  async function handleSaveTargets() {
    if (!editablePlanExercise || !selectedPlanDetail) return;

    const target_sets = parseNumberInput(targetSetsInput);
    const target_reps_min = parseNumberInput(targetRepsMinInput);
    const target_reps_max = parseNumberInput(targetRepsMaxInput);
    const target_rir = parseNumberInput(targetRirInput);
    const target_rest_seconds = parseNumberInput(targetRestSecondsInput);

    if (
      (target_sets !== null && Number.isNaN(target_sets)) ||
      (target_reps_min !== null && Number.isNaN(target_reps_min)) ||
      (target_reps_max !== null && Number.isNaN(target_reps_max)) ||
      (target_rir !== null && Number.isNaN(target_rir)) ||
      (target_rest_seconds !== null && Number.isNaN(target_rest_seconds))
    ) {
      setError("Csak érvényes számokat adhatsz meg.");
      return;
    }
    if (target_sets !== null && (target_sets < 1 || target_sets > 12)) {
      setError("A szettek száma 1 és 12 között lehet.");
      return;
    }
    if (
      (target_reps_min === null) !== (target_reps_max === null)
    ) {
      setError("A reps tartománynál a minimumot és maximumot is add meg.");
      return;
    }
    if (
      target_reps_min !== null &&
      target_reps_max !== null &&
      (target_reps_min < 1 || target_reps_max > 50 || target_reps_min > target_reps_max)
    ) {
      setError("A reps tartomány érvénytelen (1-50, min <= max).");
      return;
    }
    if (target_rir !== null && (target_rir < 0 || target_rir > 10)) {
      setError("A RIR érték 0 és 10 között lehet.");
      return;
    }
    if (target_rest_seconds !== null && (target_rest_seconds < 5 || target_rest_seconds > 900)) {
      setError("A pihenőidő 5 és 900 másodperc között lehet.");
      return;
    }

    try {
      setSaving(true);
      setError(null);
      await apiFetch<PlanExercise>(`/planner/exercises/${editablePlanExercise.id}`, {
        method: "PUT",
        auth: true,
        body: {
          target_sets,
          target_reps_min,
          target_reps_max,
          target_rir,
          target_rest_seconds,
          target_reps: null,
        },
      });

      const refreshed = await apiFetch<WorkoutPlanDetail>(
        `/planner/plans/${selectedPlanDetail.id}/detail`,
        { auth: true }
      );
      setSelectedPlanDetail(refreshed);
      setEditingTargetsExerciseId(null);
      setSelectedPlanExerciseIds([]);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült menteni a célparamétereket.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUnlinkSelected() {
    if (!unlinkableGroupId) return;
    await handleUnlinkExercises(unlinkableGroupId);
    setSelectedPlanExerciseIds([]);
  }

  async function handleStartWorkoutFromDay(day: PlanDayWithExercises) {
    if (!selectedPlanDetail) return;
    try {
      setStartingWorkoutDayId(day.id);
      setError(null);
      const sessionId = await startWorkoutDaySession(selectedPlanDetail.id, day);
      router.push(`/workout/${sessionId}`);
    } catch (startError) {
      console.error(startError);
      setError("Nem sikerült elindítani az edzést erről a napról.");
    } finally {
      setStartingWorkoutDayId(null);
    }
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
      title={selectedPlanDetail ? `${selectedPlanDetail.name} Edzésterv` : undefined}
      mobileTitle={
        selectedPlanDetail
          ? `${selectedPlanDetail.name} Edzésterv`
          : "Edzéstervek"
      }
      headerActions={
        <button
          type="button"
          onMouseEnter={() => router.prefetch("/exercises")}
          onTouchStart={() => router.prefetch("/exercises")}
          onClick={openExercisesLibrary}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
          aria-label="Gyakorlat könyvtár"
          title="Gyakorlat könyvtár"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="h-4 w-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75A2.25 2.25 0 0 1 6 4.5h12a2.25 2.25 0 0 1 2.25 2.25v10.5A2.25 2.25 0 0 1 18 19.5H6a2.25 2.25 0 0 1-2.25-2.25V6.75ZM7.5 8.25h9m-9 3.75h9m-9 3.75h6" />
          </svg>
          <span>Gyakorlat-könyvtár</span>
        </button>
      }
      mobileHeaderActions={
        <button
          type="button"
          onTouchStart={() => router.prefetch("/exercises")}
          onClick={openExercisesLibrary}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
          aria-label="Gyakorlat könyvtár"
          title="Gyakorlat könyvtár"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="h-4 w-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75A2.25 2.25 0 0 1 6 4.5h12a2.25 2.25 0 0 1 2.25 2.25v10.5A2.25 2.25 0 0 1 18 19.5H6a2.25 2.25 0 0 1-2.25-2.25V6.75ZM7.5 8.25h9m-9 3.75h9m-9 3.75h6" />
          </svg>
        </button>
      }
    >
      {error && (
        <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {loadingDetail ? (
        <div className="h-5 w-24 rounded bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" aria-hidden="true" />
      ) : (
        <div>
          {!selectedPlanDetail ? (
            <div className="space-y-6 mt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Existing Plans */}
                {plans.map((plan) => (
                  <div
                    key={plan.id}
                    onClick={() => router.push(`/planner?id=${plan.id}`)}
                    className="relative flex flex-col p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)]/30 hover:bg-[var(--surface)]/60 hover:border-[var(--accent)]/50 transition-all cursor-pointer group min-h-[160px]"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="text-xl font-bold text-[var(--foreground)] line-clamp-2 pr-6">{plan.name}</h3>
                      {plan.is_active && (
                        <span className="absolute top-5 right-5 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 text-[10px] font-bold uppercase tracking-wider border border-emerald-500/20">
                          Aktív
                        </span>
                      )}
                    </div>

                    <p className="text-sm app-muted line-clamp-3 mb-4 flex-1">
                      {plan.description || "Nincs leírás."}
                    </p>

                    <div className="flex items-center justify-between mt-auto pt-4 border-t border-[var(--border)]/50">
                      <span className="text-xs font-medium app-muted group-hover:text-[var(--foreground)] transition-colors">
                        Szerkesztés
                      </span>
                      <div className="flex items-center gap-3">
                         <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handleDeletePlan(plan.id);
                            }}
                            className="p-1.5 -m-1.5 text-[var(--muted)] hover:text-red-500 transition-colors"
                            title="Törlés"
                         >
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                                <path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 001.5.06l.3-7.5z" clipRule="evenodd" />
                            </svg>
                         </button>
                         <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-[var(--muted)] group-hover:text-[var(--accent)] transition-colors">
                            <path fillRule="evenodd" d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z" clipRule="evenodd" />
                         </svg>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="relative flex flex-col items-center justify-center p-5 rounded-xl border border-[var(--border)] bg-[var(--surface)]/30 hover:bg-[var(--surface)]/60 hover:border-[var(--accent)]/50 transition-all group min-h-[160px]"
                >
                  <div className="w-12 h-12 rounded-full bg-[var(--surface)] group-hover:bg-[var(--accent)]/10 flex items-center justify-center mb-3 transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6 text-[var(--muted)] group-hover:text-[var(--accent)]">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                  </div>
                  <span className="font-semibold text-[var(--foreground)]">Új edzésterv létrehozása</span>
                </button>
              </div>

              {/* Create Modal */}
              {isCreateModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className={`${modalPanelClass} animate-in zoom-in-95 duration-200`}>
                    <h2 className="text-xl font-bold text-[var(--foreground)] mb-4">Új edzésterv</h2>
                    <form onSubmit={handleCreatePlan}>
                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-medium app-muted uppercase tracking-wider mb-1.5">Elnevezés</label>
                          <input
                            type="text"
                            value={newPlanName}
                            onChange={(e) => setNewPlanName(e.target.value)}
                            className="app-input"
                            placeholder="pl. Téli Tömegelés"
                            autoFocus
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium app-muted uppercase tracking-wider mb-1.5">Leírás (opcionális)</label>
                          <textarea
                            value={newPlanDescription}
                            onChange={(e) => setNewPlanDescription(e.target.value)}
                            className="app-input min-h-[80px]"
                            placeholder="Rövid leírás a terv céljáról..."
                          />
                        </div>
                      </div>
                      <div className="flex gap-3 mt-6">
                        <button
                          type="button"
                          onClick={() => setIsCreateModalOpen(false)}
                          className="flex-1 px-4 py-2.5 rounded-xl app-btn-secondary font-semibold"
                        >
                          Mégse
                        </button>
                        <button
                          type="submit"
                          disabled={!newPlanName.trim() || saving}
                          className="flex-1 px-4 py-2.5 rounded-xl app-btn-primary font-semibold disabled:opacity-50"
                        >
                          Létrehozás
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              <section className="space-y-4">
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/30 overflow-visible">
                <div className="p-3 pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 flex items-start gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlanDetail(null);
                      router.push("/planner");
                    }}
                    className="inline-flex items-center justify-center h-9 w-9 rounded-md app-muted hover:text-[var(--foreground)] hover:bg-[var(--surface)]/45 transition-colors shrink-0 mt-0.5"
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
                  </div>
                  </div>
                  <div className="relative shrink-0 mt-1 flex items-center gap-1.5" ref={planMenuRef}>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedActiveDay) {
                          void handleStartWorkoutFromDay(selectedActiveDay);
                        }
                      }}
                      disabled={
                        saving ||
                        startingWorkoutDayId !== null ||
                        !selectedActiveDay ||
                        selectedActiveDay.exercises.length === 0
                      }
                      className="h-9 w-9 inline-flex items-center justify-center rounded-md text-[var(--accent)] hover:text-[var(--accent-strong)] hover:bg-[color:color-mix(in_oklab,var(--accent)_14%,transparent)] transition-colors disabled:opacity-40"
                      aria-label="Edzés indítása"
                      title="Edzés indítása"
                    >
                      {startingWorkoutDayId === selectedActiveDay?.id ? (
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 animate-pulse">
                          <path fillRule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z" clipRule="evenodd" />
                        </svg>
                      ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                          <path fillRule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPlanMenuOpen((prev) => !prev)}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-md app-muted hover:text-[var(--foreground)] hover:bg-[var(--surface)]/45 transition-colors"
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
                            if (activeDayId !== null) {
                              handleDuplicateDay(activeDayId);
                            } else {
                              setIsPlanMenuOpen(false);
                            }
                          }}
                          disabled={activeDayId === null || saving}
                          className="w-full text-left px-3 py-2 rounded-md text-sm text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] disabled:opacity-40"
                        >
                          Aktív nap duplikálása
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
                </div>

                {/* Napok Navigációja (Egy közös kártya) */}
                <div className="border-t border-[var(--border)]/70">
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
                                ? "text-[var(--accent)] border-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_8%,transparent)]"
                                : "text-[var(--foreground)] border-transparent hover:text-[var(--accent-strong)] hover:bg-[var(--surface)]/45"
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
                <div>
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
                        <div className="border-t border-[var(--border)]/70 overflow-hidden">
                          {visualItems.length === 0 && addingExerciseDayId !== activeDay.id ? (
                            <p className="app-muted italic text-xs p-4">Nincs gyakorlat ehhez a naphoz.</p>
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
                                    const groupLastPerformance = lastPerformanceByExerciseId[representativeExercise.exercise_id];
                                    const groupPrimaryTarget = formatPrimaryTarget(representativeExercise);
                                    const groupSecondaryTargets = formatPlannerTargets(representativeExercise);

                                    return (
                                      <SwipeRevealRow
                                        key={item.itemId}
                                        rowId={item.itemId}
                                        openRowId={openDayExerciseSwipeId}
                                        setOpenRowId={setOpenDayExerciseSwipeId}
                                        className="overflow-visible border-b border-[var(--border)]/60 last:border-b-0"
                                        onDelete={() => handleDeletePlanExerciseGroup(groupExerciseIds)}
                                        disabled={saving || Boolean(draggedItemId)}
                                      >
                                        <SortablePlannerItem
                                          id={item.itemId}
                                          className={`planner-item exercise-row group flex items-center justify-between py-3 px-3 transition-colors cursor-pointer select-none [-webkit-touch-callout:none] ${
                                            isSelected
                                              ? "bg-[color:color-mix(in_oklab,var(--accent)_12%,var(--surface)_88%)] text-[var(--foreground)]"
                                              : "hover:bg-[var(--surface)]/52"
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
                                                  {groupSecondaryTargets ? (
                                                    <p className="text-[11px] app-muted mt-1">{groupSecondaryTargets}</p>
                                                  ) : null}
                                                  {groupLastPerformance ? (
                                                    <p className="text-[11px] mt-1 text-emerald-300/90">
                                                      {formatLastPerformanceBadge(groupLastPerformance)}
                                                    </p>
                                                  ) : null}
                                                </div>
                                              </div>
                                              <div className="flex items-start gap-2 shrink-0">
                                                {groupPrimaryTarget ? (
                                                  <span className="px-2.5 py-1 rounded-md text-sm font-bold text-[var(--foreground)] bg-[color:color-mix(in_oklab,var(--surface)_92%,transparent)] border border-[var(--border)] whitespace-nowrap">
                                                    {groupPrimaryTarget}
                                                  </span>
                                                ) : null}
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
                                  const lastPerformance = lastPerformanceByExerciseId[exercise.exercise_id];
                                  const primaryTarget = formatPrimaryTarget(exercise);
                                  const secondaryTargets = formatPlannerTargets(exercise);
                                  const isSelected = selectedPlanExerciseIds.includes(exercise.id);

                                  return (
                                    <SwipeRevealRow
                                      key={item.itemId}
                                      rowId={item.itemId}
                                      openRowId={openDayExerciseSwipeId}
                                      setOpenRowId={setOpenDayExerciseSwipeId}
                                      className="overflow-visible border-b border-[var(--border)]/60 last:border-b-0"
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
                                        className={`planner-item exercise-row group flex items-center justify-between py-3 px-3 transition-colors cursor-pointer select-none [-webkit-touch-callout:none] ${
                                          isSelected
                                            ? "bg-[color:color-mix(in_oklab,var(--accent)_12%,var(--surface)_88%)] text-[var(--foreground)]"
                                            : "hover:bg-[var(--surface)]/52"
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
                                                    <span className="ml-2 text-[10px] font-normal app-muted opacity-55 align-middle">
                                                      {muscleGroup}
                                                    </span>
                                                  )}
                                                </p>
                                                {secondaryTargets ? (
                                                  <p className="text-[11px] app-muted mt-1">{secondaryTargets}</p>
                                                ) : null}
                                                {lastPerformance ? (
                                                  <p className="text-[11px] mt-1 text-emerald-300/90">
                                                    {formatLastPerformanceBadge(lastPerformance)}
                                                  </p>
                                                ) : null}
                                              </div>
                                            </div>
                                            <div className="flex items-start gap-2 shrink-0">
                                              {primaryTarget ? (
                                                <span className="px-2.5 py-1 rounded-md text-sm font-bold text-[var(--foreground)] bg-[color:color-mix(in_oklab,var(--surface)_92%,transparent)] border border-[var(--border)] whitespace-nowrap">
                                                  {primaryTarget}
                                                </span>
                                              ) : null}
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
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {editablePlanExercise && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`${modalPanelClass} animate-in zoom-in-95 duration-200`}>
            <h2 className="text-xl font-bold text-[var(--foreground)] mb-1">Célparaméterek</h2>
            <p className="text-sm app-muted mb-4">
              {allExercises.find((exercise) => exercise.id === editablePlanExercise.exercise_id)?.name ??
                `Gyakorlat #${editablePlanExercise.exercise_id}`}
            </p>
            <div className="mb-4">
              <p className="text-[11px] app-muted uppercase tracking-wide mb-2">Gyors presetek</p>
              <div className="flex flex-wrap gap-2">
                {TARGET_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyTargetPreset(preset)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)] transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            {autoProgressSuggestion ? (
              <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                    Auto progress javaslat
                  </p>
                  <p className="text-[11px] text-emerald-100/75">
                    Ajánlás erőssége
                  </p>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getConfidenceMeta(autoProgressSuggestion.confidence).className}`}
                  >
                    {getConfidenceMeta(autoProgressSuggestion.confidence).label}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] text-emerald-100/75">
                    Alap: {autoProgressSuggestion.basis}
                  </p>
                  <button
                    type="button"
                    onClick={() => applyAutoProgressSuggestion(autoProgressSuggestion)}
                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-emerald-400/40 text-emerald-200 hover:bg-emerald-400/10"
                  >
                    Alkalmaz
                  </button>
                </div>
                <p className="text-xs text-emerald-100/85 mt-1">{autoProgressSuggestion.reason}</p>
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                max={12}
                value={targetSetsInput}
                onChange={(event) => setTargetSetsInput(event.target.value)}
                placeholder="Szett"
                className="app-input text-sm"
                autoFocus
              />
              <input
                type="number"
                min={0}
                max={10}
                value={targetRirInput}
                onChange={(event) => setTargetRirInput(event.target.value)}
                placeholder="Tartalék ismétlés (RIR)"
                className="app-input text-sm"
              />
              <input
                type="number"
                min={1}
                max={50}
                value={targetRepsMinInput}
                onChange={(event) => setTargetRepsMinInput(event.target.value)}
                placeholder="Reps min"
                className="app-input text-sm"
              />
              <input
                type="number"
                min={1}
                max={50}
                value={targetRepsMaxInput}
                onChange={(event) => setTargetRepsMaxInput(event.target.value)}
                placeholder="Reps max"
                className="app-input text-sm"
              />
              <input
                type="number"
                min={5}
                max={900}
                step={5}
                value={targetRestSecondsInput}
                onChange={(event) => setTargetRestSecondsInput(event.target.value)}
                placeholder="Pihenő (mp)"
                className="app-input text-sm col-span-2"
              />
            </div>
            <p className="text-[11px] app-muted mt-3">
              RIR = mennyi ismétlés maradt benned a szett végén (pl. RIR 2 = kb. 2 ismétlés maradt).
            </p>
            <p className="text-[11px] app-muted mt-2">
              Következő lépés: ha jó technikával elérted a reps tartomány tetejét, emelj kicsit. Ha nem éred el a minimumot, tartsd vagy vegyél vissza.
            </p>
            <p className="text-[11px] app-muted mt-2">
              Reps tartomány esetén a minimumot és maximumot is töltsd ki.
            </p>
            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={() => setEditingTargetsExerciseId(null)}
                className="flex-1 px-4 py-2.5 rounded-xl app-btn-secondary font-semibold"
              >
                Mégse
              </button>
              <button
                type="button"
                onClick={handleSaveTargets}
                disabled={saving}
                className="flex-1 px-4 py-2.5 rounded-xl app-btn-primary font-semibold disabled:opacity-50"
              >
                Mentés
              </button>
            </div>
          </div>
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
          {selectedPlanExerciseIds.length === 1 && !unlinkableGroupId && (
            <button
              onClick={() => {
                setEditingTargetsExerciseId(selectedPlanExerciseIds[0]);
                setReplacingPlanExerciseId(null);
                setOpenDayExerciseSwipeId(null);
              }}
              disabled={saving}
              className="px-3 py-1.5 rounded-md app-btn-secondary text-xs font-semibold disabled:opacity-50"
            >
              Paraméterek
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
        <AppShell title="Edzéstervező" mobileTitle="Edzéstervek">
          <div className="h-6 w-28 rounded bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" aria-hidden="true" />
        </AppShell>
      }
    >
      <PlannerPageContent />
    </Suspense>
  );
}
