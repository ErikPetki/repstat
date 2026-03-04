"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";

interface MuscleGroup {
  id: number;
  name: string;
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
}

export default function ExercisesPage() {
  const router = useRouter();

  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);

  const [newGroupName, setNewGroupName] = useState("");
  const [newExerciseName, setNewExerciseName] = useState("");
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<number | null>(null);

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

  // Betöltés belépés után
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

      if (editingExerciseId === id) {
        setEditingExerciseId(null);
        setNewExerciseName("");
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

  return (
    <AppShell title="Gyakorlatok">
      {error && (
        <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-slate-400 text-sm">Betöltés...</p>
      ) : (
        <div>
          {!selectedMuscleGroupId ? (
            // --- IZOMCSOPORTOK LISTÁJA ---
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Izomcsoportok</h2>
              <ul className="divide-y divide-slate-200 dark:divide-slate-800 mb-4">
                {muscleGroups.map((g) => (
                  <li key={g.id} className="group flex items-center justify-between px-3 py-3 hover:bg-slate-100 dark:hover:bg-slate-900/50 transition-colors">
                    <button
                      onClick={() => setSelectedMuscleGroupId(g.id)}
                      className="flex-1 text-left font-semibold text-slate-700 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                    >
                      {g.name}
                    </button>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGroupId(g.id);
                          setNewGroupName(g.name);
                        }}
                        className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-400"
                        title="Szerkesztés"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" /></svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMuscleGroup(g.id)}
                        className="p-1.5 rounded-full hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400"
                        disabled={deletingGroupId === g.id}
                        title="Törlés"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <form onSubmit={handleSaveMuscleGroup} className="pt-2">
                <input
                  type="text"
                  placeholder="+ Új izomcsoport hozzáadása..."
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  className="w-full rounded-lg px-3 py-2 bg-transparent text-slate-600 dark:text-slate-400 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:bg-white dark:focus:bg-slate-950 focus:border-slate-300 dark:focus:border-slate-700 transition-colors text-sm"
                />
                {newGroupName && (
                  <button
                    type="submit"
                    disabled={savingGroup}
                    className="mt-2 w-full px-3 py-2 rounded-lg bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-900 text-sm font-semibold disabled:bg-emerald-800"
                  >
                    {editingGroupId ? "Módosítás mentése" : "Létrehozás"}
                  </button>
                )}
              </form>
            </div>
          ) : (
            // --- GYAKORLATOK LISTÁJA (Drill-down) ---
            <div>
              <div className="flex items-center gap-2 mb-4">
                <button 
                  onClick={() => {
                    setSelectedMuscleGroupId(null);
                    setEditingExerciseId(null);
                    setNewExerciseName("");
                  }} 
                  className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                  </svg>
                </button>
                <h2 className="text-lg font-semibold">{selectedGroup?.name}</h2>
              </div>

              <ul className="divide-y divide-slate-200 dark:divide-slate-800 mb-4">
                {filteredExercises.map((ex) => (
                  <li key={ex.id} className="group flex items-center justify-between px-3 py-3 hover:bg-slate-100 dark:hover:bg-slate-900/50 transition-colors">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {ex.name}
                    </span>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExerciseId(ex.id);
                          setNewExerciseName(ex.name);
                        }}
                        className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-400"
                        title="Szerkesztés"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" /></svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteExercise(ex.id)}
                        className="p-1.5 rounded-full hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400"
                        disabled={deletingExerciseId === ex.id}
                        title="Törlés"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <form onSubmit={handleSaveExercise} className="pt-2">
                <input
                  type="text"
                  placeholder="+ Új gyakorlat hozzáadása..."
                  value={newExerciseName}
                  onChange={(e) => setNewExerciseName(e.target.value)}
                  className="w-full rounded-lg px-3 py-2 bg-transparent text-slate-600 dark:text-slate-400 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:bg-white dark:focus:bg-slate-950 focus:border-slate-300 dark:focus:border-slate-700 transition-colors text-sm"
                />
                {newExerciseName && (
                  <button
                    type="submit"
                    disabled={savingExercise}
                    className="mt-2 w-full px-3 py-2 rounded-lg bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-900 text-sm font-semibold disabled:bg-emerald-800"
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
