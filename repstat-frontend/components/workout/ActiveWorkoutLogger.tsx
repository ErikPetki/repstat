"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { NumpadDrawer } from "@/components/ui/NumpadDrawer";

type EditableField = "weight" | "reps" | "rir";

export interface ActiveWorkoutSet {
  id: number;
  set_index: number;
  weight: number | null;
  reps: number | null;
  rir: number | null;
}

export interface ActiveWorkoutExercise {
  id: number;
  name: string;
  order_index: number;
  superset_group_id: number | null;
  sets: ActiveWorkoutSet[];
}

interface ActiveWorkoutLoggerProps {
  exercises: ActiveWorkoutExercise[];
  onSetUpdate: (
    exerciseId: number,
    setId: number,
    patch: Partial<Pick<ActiveWorkoutSet, "weight" | "reps" | "rir">>
  ) => void;
  onAddSet?: (exerciseId: number) => Promise<ActiveWorkoutSet | undefined> | ActiveWorkoutSet | undefined;
  onDeleteSet?: (exerciseId: number, setId: number) => void | Promise<void>;
  onAutoSave?: () => Promise<void> | void;
  className?: string;
}

interface CellTarget {
  exerciseId: number;
  setId: number;
  field: EditableField;
}

interface ExerciseBlock {
  id: string;
  superset: boolean;
  groupId: number | null;
  items: ActiveWorkoutExercise[];
}

function parseNumpadValue(raw: string): number | null {
  const normalized = raw.replace(",", ".").trim();
  if (normalized === "") return null;
  const asNum = Number(normalized);
  return Number.isFinite(asNum) ? asNum : null;
}

function rirTone(rir: number | null): string {
  if (rir === null) return "app-muted";
  if (rir <= 1) return "text-red-400";
  if (rir <= 3) return "text-yellow-400";
  return "text-emerald-400";
}

function formatNumber(value: number | null): string {
  if (value === null) return "-";
  return value.toLocaleString("hu-HU", { maximumFractionDigits: 2 });
}

function groupIntoBlocks(exercises: ActiveWorkoutExercise[]): ExerciseBlock[] {
  const ordered = [...exercises].sort((a, b) => a.order_index - b.order_index);
  const consumed = new Set<number>();
  const blocks: ExerciseBlock[] = [];

  for (const exercise of ordered) {
    if (consumed.has(exercise.id)) continue;

    if (exercise.superset_group_id === null) {
      blocks.push({
        id: `single-${exercise.id}`,
        superset: false,
        groupId: null,
        items: [exercise],
      });
      consumed.add(exercise.id);
      continue;
    }

    const supersetItems = ordered.filter((x) => x.superset_group_id === exercise.superset_group_id);
    supersetItems.forEach((x) => consumed.add(x.id));
    blocks.push({
      id: `superset-${exercise.superset_group_id}`,
      superset: true,
      groupId: exercise.superset_group_id,
      items: supersetItems,
    });
  }

  return blocks;
}

export function ActiveWorkoutLogger({
  exercises,
  onSetUpdate,
  onAddSet,
  onDeleteSet,
  onAutoSave,
  className,
}: ActiveWorkoutLoggerProps) {
  const [activeCell, setActiveCell] = useState<CellTarget | null>(null);
  const [numpadHeight, setNumpadHeight] = useState(0);
  const [swipedSetId, setSwipedSetId] = useState<number | null>(null);
  const [supersetFocusByGroup, setSupersetFocusByGroup] = useState<Record<number, number>>({});
  const [justAddedSetId, setJustAddedSetId] = useState<number | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const historyScrollRef = useRef<HTMLDivElement | null>(null);
  const hasMountedRef = useRef(false);
  const prevSetCountRef = useRef(0);
  const swipeStartRef = useRef<{ setId: number; x: number; pointerId: number; dragged: boolean } | null>(null);
  const suppressClickUntilRef = useRef(0);

  const blocks = useMemo(() => groupIntoBlocks(exercises), [exercises]);

  const activeSet = useMemo(() => {
    if (!activeCell) return null;
    return (
      exercises
        .find((ex) => ex.id === activeCell.exerciseId)
        ?.sets.find((set) => set.id === activeCell.setId) ?? null
    );
  }, [activeCell, exercises]);
  const totalSetCount = useMemo(
    () => exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0),
    [exercises]
  );

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (justAddedSetId === null) return;
    const timer = window.setTimeout(() => {
      setJustAddedSetId((prev) => (prev === justAddedSetId ? null : prev));
    }, 520);
    return () => window.clearTimeout(timer);
  }, [justAddedSetId]);

  useEffect(() => {
    if (exercises.length === 0) {
      return;
    }

    const currentStillExists =
      activeCell !== null &&
      exercises.some(
        (exercise) =>
          exercise.id === activeCell.exerciseId &&
          exercise.sets.some((set) => set.id === activeCell.setId)
      );
    if (currentStillExists) return;

    const firstExercise = [...exercises].sort((a, b) => a.order_index - b.order_index || a.id - b.id)[0];
    if (!firstExercise || firstExercise.sets.length === 0) {
      return;
    }

    const orderedSets = [...firstExercise.sets].sort((a, b) => a.set_index - b.set_index || a.id - b.id);
    const targetSet =
      orderedSets.find((set) => set.weight === null || set.reps === null || set.rir === null) ??
      orderedSets[orderedSets.length - 1];
    if (!targetSet) return;

    const targetField: EditableField =
      targetSet.weight === null
        ? "weight"
        : targetSet.reps === null
          ? "reps"
          : targetSet.rir === null
            ? "rir"
            : "weight";

    const rafId = window.requestAnimationFrame(() => {
      setActiveCell({
        exerciseId: firstExercise.id,
        setId: targetSet.id,
        field: targetField,
      });
      if (firstExercise.superset_group_id !== null && firstExercise.superset_group_id !== undefined) {
        setSupersetFocusByGroup((prev) =>
          prev[firstExercise.superset_group_id!] === firstExercise.id
            ? prev
            : { ...prev, [firstExercise.superset_group_id!]: firstExercise.id }
        );
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [exercises, activeCell]);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      prevSetCountRef.current = totalSetCount;
      return;
    }

    if (totalSetCount > prevSetCountRef.current) {
      window.requestAnimationFrame(() => {
        if (listScrollRef.current) {
          listScrollRef.current.scrollTo({
            top: listScrollRef.current.scrollHeight,
            behavior: "smooth",
          });
        }
        if (historyScrollRef.current) {
          historyScrollRef.current.scrollTo({
            top: historyScrollRef.current.scrollHeight,
            behavior: "smooth",
          });
        }
      });
    }

    prevSetCountRef.current = totalSetCount;
  }, [totalSetCount]);

  function scheduleAutosave() {
    if (!onAutoSave) return;
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      void onAutoSave();
    }, 550);
  }

  function openNumpad(exerciseId: number, setId: number, field: EditableField) {
    const currentExercise = exercises.find((exercise) => exercise.id === exerciseId);
    if (currentExercise?.superset_group_id !== null && currentExercise?.superset_group_id !== undefined) {
      setSupersetFocusByGroup((prev) =>
        prev[currentExercise.superset_group_id!] === exerciseId
          ? prev
          : { ...prev, [currentExercise.superset_group_id!]: exerciseId }
      );
    }
    setActiveCell({ exerciseId, setId, field });
  }

  function handleHistoryPointerDown(event: React.PointerEvent, setId: number) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    swipeStartRef.current = {
      setId,
      x: event.clientX,
      pointerId: event.pointerId,
      dragged: false,
    };
  }

  function handleHistoryPointerMove(event: React.PointerEvent, setId: number) {
    const state = swipeStartRef.current;
    if (!state || state.setId !== setId || state.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - state.x;
    if (Math.abs(deltaX) > 8) {
      state.dragged = true;
    }
    if (deltaX < -26 && swipedSetId !== setId) setSwipedSetId(setId);
    if (deltaX > 20 && swipedSetId === setId) setSwipedSetId(null);
  }

  function handleHistoryPointerUp(event: React.PointerEvent) {
    const state = swipeStartRef.current;
    if (state && state.pointerId === event.pointerId && state.dragged) {
      suppressClickUntilRef.current = Date.now() + 220;
    }
    swipeStartRef.current = null;
  }

  function handleHistoryPointerCancel() {
    swipeStartRef.current = null;
  }

  function updateCell(
    exerciseId: number,
    setId: number,
    field: EditableField,
    value: number | null
  ) {
    onSetUpdate(exerciseId, setId, { [field]: value });
    scheduleAutosave();
  }

  async function handleAdvanceField(trigger: "confirm" | "keyboard" = "confirm") {
    if (!activeCell) return;

    if (activeCell.field === "weight") {
      setActiveCell({ ...activeCell, field: "reps" });
      return;
    }
    if (activeCell.field === "reps") {
      setActiveCell({ ...activeCell, field: "rir" });
      return;
    }
    if (activeCell.field === "rir" && trigger !== "confirm") {
      return;
    }
    const finishedSetId = activeCell.setId;

    // RIR után Enter/Tab/confirm esetén automatikus új szett
    const currentExercise = exercises.find((exercise) => exercise.id === activeCell.exerciseId);
    if (currentExercise?.superset_group_id !== null && currentExercise?.superset_group_id !== undefined) {
      const supersetExercises = exercises
        .filter((exercise) => exercise.superset_group_id === currentExercise.superset_group_id)
        .sort((a, b) => a.order_index - b.order_index || a.id - b.id);
      if (supersetExercises.length > 1) {
        const currentIndex = supersetExercises.findIndex((exercise) => exercise.id === activeCell.exerciseId);
        const nextExercise = supersetExercises[(currentIndex + 1) % supersetExercises.length];

        if (nextExercise) {
          const nextIncompleteSet = [...nextExercise.sets]
            .sort((a, b) => a.set_index - b.set_index || a.id - b.id)
            .find((set) => set.weight === null || set.reps === null || set.rir === null);

          setSupersetFocusByGroup((prev) => ({
            ...prev,
            [currentExercise.superset_group_id!]: nextExercise.id,
          }));

          if (nextIncompleteSet) {
            setJustAddedSetId(finishedSetId);
            setActiveCell({
              exerciseId: nextExercise.id,
              setId: nextIncompleteSet.id,
              field: "weight",
            });
            scheduleAutosave();
            return;
          }

          if (onAddSet) {
            const createdNext = await onAddSet(nextExercise.id);
            if (createdNext) {
              setJustAddedSetId(finishedSetId);
              setActiveCell({
                exerciseId: nextExercise.id,
                setId: createdNext.id,
                field: "weight",
              });
              scheduleAutosave();
              return;
            }
          }
        }
      }
    }

    if (onAddSet) {
      const created = await onAddSet(activeCell.exerciseId);
      if (created) {
        setJustAddedSetId(finishedSetId);
        setActiveCell({
          exerciseId: activeCell.exerciseId,
          setId: created.id,
          field: "weight",
        });
        scheduleAutosave();
        return;
      }
    }
    setActiveCell(null);
  }

  useEffect(() => {
    if (!activeCell) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== "Tab") return;
      if (activeCell.field === "rir") return;
      event.preventDefault();
      void handleAdvanceField("keyboard");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCell]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className={`relative flex h-full min-h-0 flex-col ${className ?? ""}`}>
      <div
        ref={listScrollRef}
        className="flex-1 overflow-y-auto"
        style={{
          paddingBottom: activeCell ? `${Math.max(numpadHeight + 8, 8)}px` : undefined,
        }}
      >
        {blocks.map((block) => (
          <div key={block.id}>
            {block.items.map((exercise) => {
              const orderedSets = [...exercise.sets].sort((a, b) => a.set_index - b.set_index || a.id - b.id);
              const focusedSupersetExerciseId =
                block.superset && block.groupId !== null
                  ? (
                      block.items.some((item) => item.id === (activeCell?.exerciseId ?? -1))
                        ? activeCell?.exerciseId
                        : supersetFocusByGroup[block.groupId] ?? block.items[0]?.id
                  )
                  : null;
              const showEditingInputs =
                !block.superset || focusedSupersetExerciseId === null || exercise.id === focusedSupersetExerciseId;
              const shouldRenderExerciseRow =
                !block.superset || focusedSupersetExerciseId === null || exercise.id === focusedSupersetExerciseId;

              if (!shouldRenderExerciseRow) {
                return null;
              }

              const editingSet =
                (activeCell?.exerciseId === exercise.id
                  ? exercise.sets.find((set) => set.id === activeCell.setId)
                  : null) ??
                orderedSets.find((set) => set.weight === null || set.reps === null || set.rir === null) ??
                orderedSets[orderedSets.length - 1];
              const numberedSets = orderedSets.filter(
                (set) =>
                  set.id === editingSet?.id ||
                  (set.weight !== null && set.reps !== null && set.rir !== null)
              );
              const displayIndexBySetId = new Map<number, number>(
                numberedSets.map((set, idx) => [set.id, idx + 1])
              );

              const completedSets = numberedSets.filter(
                (set) =>
                  set.id !== editingSet?.id &&
                  set.weight !== null &&
                  set.reps !== null &&
                  set.rir !== null
              );
              const compactHistory = completedSets;
              const activeEditingSetId = activeCell?.setId ?? editingSet?.id ?? null;
              const mergedSupersetHistory = block.superset
                ? block.items
                    .flatMap((item) =>
                      item.sets
                        .filter(
                          (set) =>
                            set.id !== activeEditingSetId &&
                            set.weight !== null &&
                            set.reps !== null &&
                            set.rir !== null
                        )
                        .map((set) => ({
                          exerciseId: item.id,
                          set,
                        }))
                    )
                    .sort((a, b) => a.set.id - b.set.id)
                : [];
              const historyRows = block.superset
                ? mergedSupersetHistory.map((entry, idx) => ({
                    id: entry.set.id,
                    exerciseId: entry.exerciseId,
                    set: entry.set,
                    displayIndex: idx + 1,
                  }))
                : compactHistory.map((set) => ({
                    id: set.id,
                    exerciseId: exercise.id,
                    set,
                    displayIndex: displayIndexBySetId.get(set.id) ?? set.set_index,
                  }));
              const historyRowsForDisplay = [...historyRows].reverse();

              return (
                <div key={exercise.id} className="py-1">
                  {showEditingInputs && editingSet && (
                    <div className="px-3 py-1.5">
                      <div className="grid grid-cols-3 gap-2 items-center">
                        {(["weight", "reps", "rir"] as const).map((field) => (
                          (() => {
                            const isFieldActive =
                              activeCell?.exerciseId === exercise.id &&
                              activeCell?.setId === editingSet.id &&
                              activeCell?.field === field;
                            const fieldLabel = field === "weight" ? "SULY" : field === "reps" ? "ISM" : "RIR";
                            const fieldValue = editingSet[field];
                            const activeFormattedFieldValue =
                              field === "weight"
                                ? `SULY: ${formatNumber(editingSet.weight)}KG`
                                : field === "reps"
                                  ? `ISM: ${formatNumber(editingSet.reps)}`
                                  : `RIR: ${formatNumber(editingSet.rir)}`;
                            const inactiveFormattedFieldValue =
                              field === "weight"
                                ? `${formatNumber(editingSet.weight)}KG`
                                : `${formatNumber(editingSet[field])}`;
                            return (
                          <button
                            key={`${editingSet.id}-${field}`}
                            type="button"
                            data-numpad-trigger="true"
                            onClick={() => openNumpad(exercise.id, editingSet.id, field)}
                            className="text-left border-0 outline-none"
                          >
                            <div
                              className={`h-12 w-full text-2xl md:text-3xl font-extrabold text-center flex items-center justify-center rounded-md transition-colors border-0 ${
                                isFieldActive
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-transparent text-[var(--foreground)]"
                              } ${
                                field === "rir"
                                  ? `${rirTone(editingSet.rir)} ${isFieldActive ? "drop-shadow-[0_0_8px_color-mix(in_oklab,var(--accent)_35%,transparent)]" : ""}`
                                  : ""
                              }`}
                            >
                              {fieldValue !== null ? (
                                <span className="text-xl md:text-2xl tracking-wide">
                                  {isFieldActive ? activeFormattedFieldValue : inactiveFormattedFieldValue}
                                </span>
                              ) : (
                                <span className="text-2xl md:text-3xl tracking-wide app-muted">{fieldLabel}</span>
                              )}
                            </div>
                          </button>
                            );
                          })()
                        ))}
                      </div>
                    </div>
                  )}

                  {historyRows.length > 0 && (
                    <div className="px-3 py-1.5">
                      <div className="text-xs uppercase font-bold tracking-wider app-muted mb-0.5 text-center">
                        Korábbi szettek
                      </div>
                      <div
                        ref={historyScrollRef}
                        className="space-y-0.5 overflow-y-auto overscroll-contain pr-1"
                        style={{
                          maxHeight: activeCell
                            ? `max(7rem, calc(100dvh - ${numpadHeight + 292}px))`
                            : undefined,
                          scrollbarWidth: "thin",
                        }}
                      >
                        {historyRowsForDisplay.map((row) => (
                          <div key={row.id} className="group relative overflow-hidden rounded-md">
                            <button
                              type="button"
                              onClick={() => {
                                setSwipedSetId(null);
                                void onDeleteSet?.(row.exerciseId, row.id);
                              }}
                              className={`absolute inset-y-0 right-0 z-20 w-20 flex items-center justify-center text-xs font-semibold text-red-300 bg-red-500/20 hover:bg-red-500/30 active:bg-red-500/40 transition-[color,background-color,opacity] md:opacity-0 md:pointer-events-none md:group-hover:opacity-100 md:group-hover:pointer-events-auto ${
                                swipedSetId === row.id ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
                              }`}
                              aria-label="Szett törlése"
                            >
                              Törlés
                            </button>
                            <div
                              role="button"
                              tabIndex={0}
                              data-numpad-trigger="true"
                              onClick={() => {
                                if (Date.now() < suppressClickUntilRef.current) return;
                                if (swipedSetId === row.id) {
                                  setSwipedSetId(null);
                                  return;
                                }
                                openNumpad(row.exerciseId, row.id, "weight");
                              }}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  if (swipedSetId === row.id) {
                                    setSwipedSetId(null);
                                    return;
                                  }
                                  openNumpad(row.exerciseId, row.id, "weight");
                                }
                              }}
                              onPointerDown={(event) => handleHistoryPointerDown(event, row.id)}
                              onPointerMove={(event) => handleHistoryPointerMove(event, row.id)}
                              onPointerUp={handleHistoryPointerUp}
                              onPointerCancel={handleHistoryPointerCancel}
                              className={`w-full min-h-10 px-2.5 py-1.5 text-left font-semibold tabular-nums rounded-md hover:bg-[color-mix(in_oklab,var(--accent)_10%,transparent)] active:bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] hover:text-[var(--foreground)] transition-[transform,color,background-color] ${
                                swipedSetId === row.id ? "-translate-x-20 md:translate-x-0" : "translate-x-0"
                              } ${justAddedSetId === row.id ? "history-set-fly-in" : ""} bg-transparent`}
                            >
                              <div className="grid grid-cols-3 gap-2 items-center text-center text-lg md:text-xl">
                                <div className="relative">
                                  <span className="absolute left-0 top-1/2 -translate-y-1/2 text-sm md:text-base text-white/60 tracking-wide">
                                    {row.displayIndex}.
                                  </span>
                                  <span className="text-[var(--foreground)] tracking-wide">
                                    {formatNumber(row.set.weight)}KG
                                  </span>
                                </div>
                                <span className="text-[var(--foreground)] tracking-wide">
                                  {formatNumber(row.set.reps)}
                                </span>
                                <span className={`font-bold tracking-wide ${rirTone(row.set.rir)}`}>
                                  {row.set.rir ?? "-"}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* 4) Letisztult közös numpad */}
      <NumpadDrawer
        isOpen={activeCell !== null}
        onClose={() => setActiveCell(null)}
        onHeightChange={setNumpadHeight}
        value={activeSet && activeCell ? activeSet[activeCell.field] : ""}
        onChange={(raw) => {
          if (!activeCell) return;
          updateCell(
            activeCell.exerciseId,
            activeCell.setId,
            activeCell.field,
            parseNumpadValue(raw)
          );
        }}
        onConfirm={() => {
          void handleAdvanceField();
        }}
        confirmLabel={activeCell?.field === "rir" ? "+ set" : "→"}
      />
    </section>
  );
}
