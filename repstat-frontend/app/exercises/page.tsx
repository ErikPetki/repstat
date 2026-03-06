"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";
import { PlannerExercisesTabs } from "@/components/layout/PlannerExercisesTabs";
import { SwipeRevealRow } from "@/components/ui/SwipeRevealRow";

interface MuscleGroup {
  id: number;
  name: string;
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
  is_strength_exercise: boolean;
}

export default function ExercisesPage() {
  const router = useRouter();

  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);

  const [newGroupName, setNewGroupName] = useState("");
  const [newExerciseName, setNewExerciseName] = useState("");
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<number | null>(null);
  const [isStrengthExercise, setIsStrengthExercise] = useState(false);

  const [loading, setLoading] = useState(true);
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

  // Adatok lekérése belépés után
  useEffect(() => {
    async function loadAll() {
      try {
        setError(null);
        setLoading(true);

        const [groupsData, exercisesData] = await Promise.all([
          apiFetch<MuscleGroup[]>("/exercises/muscle-groups", { auth: true }),
          apiFetch<Exercise[]>("/exercises", { auth: true }),
        ]);

        setMuscleGroups(groupsData);
        setExercises(exercisesData);
      } catch (err) {
        console.error(err);
        setError("Nem sikerült betölteni az adatokat.");
        router.push("/login");
      } finally {
        setLoading(false);
      }
    }

    loadAll();
  }, [router]);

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
        const created = await apiFetch<MuscleGroup>("/exercises/muscle-groups", {
          method: "POST",
          auth: true,
          body,
        });
        setMuscleGroups((prev) => [...prev, created]);
      } else {
        // Szerkesztés
        const updated = await apiFetch<MuscleGroup>(
          `/exercises/muscle-groups/${editingGroupId}`,
          {
            method: "PUT",
            auth: true,
            body,
          }
        );
        setMuscleGroups((prev) =>
          prev.map((g) => (g.id === updated.id ? updated : g))
        );
      }

      setNewGroupName("");
      setEditingGroupId(null);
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

      setMuscleGroups((prev) => prev.filter((g) => g.id !== id));
      // opcionálisan a hozzá tartozó gyakorlatokat is kiszedheted:
      setExercises((prev) => prev.filter((ex) => ex.muscle_group_id !== id));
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
        const created = await apiFetch<Exercise>("/exercises", {
          method: "POST",
          auth: true,
          body,
        });
        setExercises((prev) => [...prev, created]);
      } else {
        // Szerkesztés
        const updated = await apiFetch<Exercise>(
          `/exercises/${editingExerciseId}`,
          {
            method: "PUT",
            auth: true,
            body,
          }
        );
        setExercises((prev) =>
          prev.map((ex) => (ex.id === updated.id ? updated : ex))
        );
      }

      setNewExerciseName("");
      setIsStrengthExercise(false);
      setEditingExerciseId(null);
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

      setExercises((prev) => prev.filter((ex) => ex.id !== id));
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

  return (
    <AppShell title="Gyakorlatok" mobileTitle={exercisesMobileTitle}>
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
          {!selectedMuscleGroupId ? (
            // --- IZOMCSOPORTOK LISTÁJA ---
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-[var(--foreground)]">Izomcsoportok</h2>
              <ul className="divide-y divide-[var(--border)] mb-4">
                {muscleGroups.map((g) => (
                  <li key={g.id}>
                    <SwipeRevealRow
                      rowId={g.id}
                      openRowId={openGroupSwipeId}
                      setOpenRowId={setOpenGroupSwipeId}
                      onEdit={() => {
                        setEditingGroupId(g.id);
                        setNewGroupName(g.name);
                      }}
                      onDelete={() => handleDeleteMuscleGroup(g.id)}
                      disabled={deletingGroupId === g.id}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedMuscleGroupId(g.id)}
                        className="w-full px-3 py-3 text-left font-semibold text-[var(--foreground)] hover:text-[var(--accent)] transition-colors"
                      >
                        {g.name}
                      </button>
                    </SwipeRevealRow>
                  </li>
                ))}
              </ul>

              <form onSubmit={handleSaveMuscleGroup} className="pt-2">
                <input
                  type="text"
                  placeholder="+ Új izomcsoport hozzáadása..."
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  className="app-input text-sm"
                />
                {newGroupName && (
                  <button
                    type="submit"
                    disabled={savingGroup}
                    className="mt-2 w-full px-3 py-2 app-btn-primary text-sm disabled:opacity-70"
                  >
                    {editingGroupId ? "Módosítás mentése" : "Létrehozás"}
                  </button>
                )}
              </form>
            </div>
          ) : (
            // --- GYAKORLATOK LISTÁJA (Drill-down) ---
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-lg font-semibold text-[var(--foreground)]">{selectedGroup?.name}</h2>
                <button 
                  onClick={() => {
                    setSelectedMuscleGroupId(null);
                    setEditingExerciseId(null);
                    setNewExerciseName("");
                    setIsStrengthExercise(false);
                    setOpenExerciseSwipeId(null);
                  }} 
                  className="inline-flex items-center justify-center h-9 w-9 rounded-md app-muted hover:text-[var(--foreground)] transition-colors"
                  aria-label="Vissza"
                  title="Vissza"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                  </svg>
                </button>
              </div>

              <ul className="divide-y divide-[var(--border)] mb-4">
                {filteredExercises.map((ex) => (
                  <li key={ex.id}>
                    <SwipeRevealRow
                      rowId={ex.id}
                      openRowId={openExerciseSwipeId}
                      setOpenRowId={setOpenExerciseSwipeId}
                      onEdit={() => {
                        setEditingExerciseId(ex.id);
                        setNewExerciseName(ex.name);
                        setIsStrengthExercise(Boolean(ex.is_strength_exercise));
                      }}
                      onDelete={() => handleDeleteExercise(ex.id)}
                      disabled={deletingExerciseId === ex.id}
                    >
                      <div className="w-full px-3 py-3 font-medium text-[var(--foreground)]">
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

              <form onSubmit={handleSaveExercise} className="pt-2">
                <input
                  type="text"
                  placeholder="+ Új gyakorlat hozzáadása..."
                  value={newExerciseName}
                  onChange={(e) => setNewExerciseName(e.target.value)}
                  className="app-input text-sm"
                />
                {newExerciseName && (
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
                )}
                {newExerciseName && (
                  <button
                    type="submit"
                    disabled={savingExercise}
                    className="mt-2 w-full px-3 py-2 app-btn-primary text-sm disabled:opacity-70"
                  >
                    {editingExerciseId ? "Módosítás mentése" : "Létrehozás"}
                  </button>
                )}
              </form>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
