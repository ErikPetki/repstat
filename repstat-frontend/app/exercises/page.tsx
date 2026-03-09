"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";
import { SwipeRevealRow } from "@/components/ui/SwipeRevealRow";
import { usePlannerContext, MuscleGroup, Exercise } from "@/contexts/PlannerContext";

export default function ExercisesPage() {
  const router = useRouter();
  const { exercises, muscleGroups, refreshExercises, loading } = usePlannerContext();

  const [newGroupName, setNewGroupName] = useState("");
  const [newExerciseName, setNewExerciseName] = useState("");
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<number | null>(null);
  const [isStrengthExercise, setIsStrengthExercise] = useState(false);

  // A loading most már a contextből jön, de a mentéshez kell helyi state
  const [savingGroup, setSavingGroup] = useState(false);
  const [savingExercise, setSavingExercise] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [editingExerciseId, setEditingExerciseId] = useState<number | null>(
    null
  );

  const [deletingGroupId, setDeletingGroupId] = useState<number | null>(null);
  const [deletingExerciseId, setDeletingExerciseId] = useState<number | null>(
    null
  );
  const [openGroupSwipeId, setOpenGroupSwipeId] = useState<number | null>(null);
  const [openExerciseSwipeId, setOpenExerciseSwipeId] = useState<number | null>(null);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [isExerciseModalOpen, setIsExerciseModalOpen] = useState(false);
  const modalPanelClass =
    "bg-[var(--surface)]/35 rounded-2xl w-full max-w-md shadow-2xl shadow-black/25 p-6 border border-[var(--border)] backdrop-blur-xl";

  // Izomcsoport mentése (új vagy szerkesztett)
  async function handleSaveMuscleGroup(e: FormEvent) {
    e.preventDefault();
    if (!newGroupName.trim()) return;

    try {
      setSavingGroup(true);
      setError(null);

      const body = { name: newGroupName.trim() };

      if (editingGroupId === null) {
        // Új izomcsoport
        await apiFetch<MuscleGroup>("/exercises/muscle-groups", {
          method: "POST",
          auth: true,
          body,
        });
      } else {
        // Szerkesztés
        await apiFetch<MuscleGroup>(`/exercises/muscle-groups/${editingGroupId}`, {
          method: "PUT",
          auth: true,
          body,
        });
      }

      await refreshExercises();
      setNewGroupName("");
      setEditingGroupId(null);
      setIsGroupModalOpen(false);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült menteni az izomcsoportot.");
    } finally {
      setSavingGroup(false);
    }
  }

  // Izomcsoport törlése
  async function handleDeleteMuscleGroup(id: number) {
    if (!confirm("Biztosan törlöd ezt az izomcsoportot?")) return;

    try {
      setDeletingGroupId(id);
      setError(null);

      await apiFetch<void>(`/exercises/muscle-groups/${id}`, {
        method: "DELETE",
        auth: true,
      });

      await refreshExercises();
      setOpenGroupSwipeId((prev) => (prev === id ? null : prev));
      if (selectedMuscleGroupId === id) {
        setSelectedMuscleGroupId(null);
      }

      if (editingGroupId === id) {
        setEditingGroupId(null);
        setNewGroupName("");
      }
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni az izomcsoportot.");
    } finally {
      setDeletingGroupId(null);
    }
  }

  // Gyakorlat mentése (új vagy szerkesztett)
  async function handleSaveExercise(e: FormEvent) {
    e.preventDefault();
    if (!newExerciseName.trim()) return;
    if (selectedMuscleGroupId === null) return;

    try {
      setSavingExercise(true);
      setError(null);

      const body = {
        name: newExerciseName.trim(),
        muscle_group_id: selectedMuscleGroupId,
        is_strength_exercise: isStrengthExercise,
      };

      if (editingExerciseId === null) {
        // Új gyakorlat
        await apiFetch<Exercise>("/exercises", {
          method: "POST",
          auth: true,
          body,
        });
      } else {
        // Szerkesztés
        await apiFetch<Exercise>(`/exercises/${editingExerciseId}`, {
          method: "PUT",
          auth: true,
          body,
        });
      }

      await refreshExercises();
      setNewExerciseName("");
      setIsStrengthExercise(false);
      setEditingExerciseId(null);
      setIsExerciseModalOpen(false);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült menteni a gyakorlatot.");
    } finally {
      setSavingExercise(false);
    }
  }

  // Gyakorlat törlése
  async function handleDeleteExercise(id: number) {
    if (!confirm("Biztosan törlöd ezt a gyakorlatot?")) return;

    try {
      setDeletingExerciseId(id);
      setError(null);

      await apiFetch<void>(`/exercises/${id}`, {
        method: "DELETE",
        auth: true,
      });

      await refreshExercises();
      setOpenExerciseSwipeId((prev) => (prev === id ? null : prev));

      if (editingExerciseId === id) {
        setEditingExerciseId(null);
        setNewExerciseName("");
        setIsStrengthExercise(false);
      }
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a gyakorlatot.");
    } finally {
      setDeletingExerciseId(null);
    }
  }

  const selectedGroup = muscleGroups.find(g => g.id === selectedMuscleGroupId);
  const filteredExercises = exercises.filter(ex => ex.muscle_group_id === selectedMuscleGroupId);
  const exercisesMobileTitle = selectedGroup
    ? `Gyakorlatok ⸱ ${selectedGroup.name}`
    : "Gyakorlatok";

  function openCreateGroupModal() {
    setEditingGroupId(null);
    setNewGroupName("");
    setIsGroupModalOpen(true);
  }

  function openEditGroupModal(group: MuscleGroup) {
    setEditingGroupId(group.id);
    setNewGroupName(group.name);
    setIsGroupModalOpen(true);
  }

  function openCreateExerciseModal() {
    setEditingExerciseId(null);
    setNewExerciseName("");
    setIsStrengthExercise(false);
    setIsExerciseModalOpen(true);
  }

  function openEditExerciseModal(exercise: Exercise) {
    setEditingExerciseId(exercise.id);
    setNewExerciseName(exercise.name);
    setIsStrengthExercise(Boolean(exercise.is_strength_exercise));
    setIsExerciseModalOpen(true);
  }

  return (
    <AppShell title="Gyakorlatok" mobileTitle={exercisesMobileTitle}>
      <div className="mb-3 flex items-center justify-start">
        <button
          type="button"
          onClick={() => router.push("/planner")}
          className="inline-flex items-center justify-center h-8 w-8 rounded-md app-muted hover:text-[var(--foreground)] hover:bg-[var(--surface)]/45 transition-colors"
          aria-label="Vissza"
          title="Vissza"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="h-4 w-4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
        </button>
      </div>

      {error && (
        <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {loading ? (
        <div className="h-5 w-24 rounded bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" aria-hidden="true" />
      ) : (
        <div>
          {!selectedMuscleGroupId ? (
            // --- IZOMCSOPORTOK LISTÁJA ---
            <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/28 overflow-hidden">
                <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-[var(--border)]/70">
                  <p className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--foreground)]">
                    Izomcsoportok
                  </p>
                  <button
                    type="button"
                    onClick={openCreateGroupModal}
                    className="inline-flex items-center justify-center h-9 w-9 rounded-md app-muted hover:text-[var(--foreground)] hover:bg-[var(--surface)]/45 transition-colors"
                    aria-label="Új izomcsoport"
                    title="Új izomcsoport"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                  </button>
                </div>
                <ul className="divide-y divide-[var(--border)]">
                  {muscleGroups.map((g) => (
                    <li key={g.id}>
                      <SwipeRevealRow
                        rowId={g.id}
                        openRowId={openGroupSwipeId}
                        setOpenRowId={setOpenGroupSwipeId}
                        onEdit={() => openEditGroupModal(g)}
                        onDelete={() => handleDeleteMuscleGroup(g.id)}
                        disabled={deletingGroupId === g.id}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedMuscleGroupId(g.id)}
                          className="w-full px-3 py-3 text-left font-semibold text-[var(--foreground)] hover:bg-[var(--surface)]/52 hover:text-[var(--accent)] transition-colors"
                        >
                          {g.name}
                        </button>
                      </SwipeRevealRow>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            // --- GYAKORLATOK LISTÁJA (Drill-down) ---
            <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/28 overflow-hidden">
                <div className="flex items-start justify-between gap-2 px-3 py-2.5 border-b border-[var(--border)]/70">
                  <div className="min-w-0 flex-1 flex items-start gap-1">
                    <button
                      onClick={() => {
                        setSelectedMuscleGroupId(null);
                        setEditingExerciseId(null);
                        setNewExerciseName("");
                        setIsStrengthExercise(false);
                        setOpenExerciseSwipeId(null);
                      }}
                      className="inline-flex items-center justify-center h-9 w-9 rounded-md app-muted hover:text-[var(--foreground)] hover:bg-[var(--surface)]/45 transition-colors shrink-0 mt-0.5"
                      aria-label="Vissza"
                      title="Vissza"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                      </svg>
                    </button>
                    <div className="min-w-0">
                      <p className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--foreground)] truncate">
                        {selectedGroup?.name}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openCreateExerciseModal}
                    className="inline-flex items-center justify-center h-9 w-9 rounded-md app-muted hover:text-[var(--foreground)] hover:bg-[var(--surface)]/45 transition-colors"
                    aria-label="Új gyakorlat"
                    title="Új gyakorlat"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                  </button>
                </div>
                <ul className="divide-y divide-[var(--border)]">
                  {filteredExercises.map((ex) => (
                    <li key={ex.id}>
                      <SwipeRevealRow
                        rowId={ex.id}
                        openRowId={openExerciseSwipeId}
                        setOpenRowId={setOpenExerciseSwipeId}
                        onEdit={() => openEditExerciseModal(ex)}
                        onDelete={() => handleDeleteExercise(ex.id)}
                        disabled={deletingExerciseId === ex.id}
                      >
                        <div className="w-full px-3 py-3 font-medium text-[var(--foreground)] hover:bg-[var(--surface)]/52 transition-colors">
                          <div className="flex items-center justify-between gap-2">
                            <span>{ex.name}</span>
                            {ex.is_strength_exercise && (
                              <span className="rounded-full border border-[var(--accent)]/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--accent)]">
                                Erő
                              </span>
                            )}
                          </div>
                        </div>
                      </SwipeRevealRow>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {isGroupModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`${modalPanelClass} animate-in zoom-in-95 duration-200`}>
            <h2 className="text-xl font-bold text-[var(--foreground)] mb-4">
              {editingGroupId ? "Izomcsoport szerkesztése" : "Új izomcsoport"}
            </h2>
            <form onSubmit={handleSaveMuscleGroup}>
              <input
                type="text"
                placeholder="Izomcsoport neve"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="app-input text-sm"
                autoFocus
              />
              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setIsGroupModalOpen(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl app-btn-secondary font-semibold"
                >
                  Mégse
                </button>
                <button
                  type="submit"
                  disabled={savingGroup || !newGroupName.trim()}
                  className="flex-1 px-4 py-2.5 rounded-xl app-btn-primary font-semibold disabled:opacity-50"
                >
                  {editingGroupId ? "Mentés" : "Létrehozás"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isExerciseModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className={`${modalPanelClass} animate-in zoom-in-95 duration-200`}>
            <h2 className="text-xl font-bold text-[var(--foreground)] mb-1">
              {editingExerciseId ? "Gyakorlat szerkesztése" : "Új gyakorlat"}
            </h2>
            <p className="text-sm app-muted mb-4">{selectedGroup?.name}</p>
            <form onSubmit={handleSaveExercise}>
              <input
                type="text"
                placeholder="Gyakorlat neve"
                value={newExerciseName}
                onChange={(e) => setNewExerciseName(e.target.value)}
                className="app-input text-sm"
                autoFocus
              />
              <label className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--foreground)]">
                <span>Erőgyakorlat (1RM statisztikákhoz)</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isStrengthExercise}
                  onClick={() => setIsStrengthExercise((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    isStrengthExercise
                      ? "bg-[color:color-mix(in_oklab,var(--accent)_70%,transparent)]"
                      : "bg-[color:color-mix(in_oklab,var(--border)_65%,transparent)]"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      isStrengthExercise ? "translate-x-5" : "translate-x-1"
                    }`}
                  />
                </button>
              </label>
              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setIsExerciseModalOpen(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl app-btn-secondary font-semibold"
                >
                  Mégse
                </button>
                <button
                  type="submit"
                  disabled={savingExercise || !newExerciseName.trim()}
                  className="flex-1 px-4 py-2.5 rounded-xl app-btn-primary font-semibold disabled:opacity-50"
                >
                  {editingExerciseId ? "Mentés" : "Létrehozás"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
