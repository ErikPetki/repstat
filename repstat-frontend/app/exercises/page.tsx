"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, getToken, clearToken } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";

interface MuscleGroup {
  id: number;
  name: string;
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
  is_favorite: boolean;
}

export default function ExercisesPage() {
  const router = useRouter();

  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);

  const [newGroupName, setNewGroupName] = useState("");
  const [newExerciseName, setNewExerciseName] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState<number | "">("");

  const [loading, setLoading] = useState(true);
  const [savingGroup, setSavingGroup] = useState(false);
  const [savingExercise, setSavingExercise] = useState(false);
  const [togglingFavoriteId, setTogglingFavoriteId] = useState<number | null>(
    null
  );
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
    const token = getToken();
    if (!token) {
      router.push("/login");
      return;
    }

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
        clearToken();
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
    if (selectedGroupId === "") return;

    try {
      setSavingExercise(true);
      setError(null);

      const body = {
        name: newExerciseName.trim(),
        muscle_group_id: selectedGroupId,
        is_favorite:
          editingExerciseId === null
            ? false
            : exercises.find((ex) => ex.id === editingExerciseId)?.is_favorite ??
              false,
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
      setSelectedGroupId("");
      setEditingExerciseId(null);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült menteni a gyakorlatot.");
    } finally {
      setSavingExercise(false);
    }
  }

  async function handleToggleFavorite(exercise: Exercise) {
    try {
      setTogglingFavoriteId(exercise.id);
      setError(null);

      const updated = await apiFetch<Exercise>(`/exercises/${exercise.id}`, {
        method: "PUT",
        auth: true,
        body: {
          name: exercise.name,
          muscle_group_id: exercise.muscle_group_id,
          is_favorite: !exercise.is_favorite,
        },
      });

      setExercises((prev) =>
        prev.map((ex) => (ex.id === updated.id ? updated : ex))
      );
    } catch (err) {
      console.error(err);
      setError("Nem sikerült frissíteni a kedvenc jelölést.");
    } finally {
      setTogglingFavoriteId(null);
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
        setSelectedGroupId("");
      }
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a gyakorlatot.");
    } finally {
      setDeletingExerciseId(null);
    }
  }

  const musclesById = new Map(muscleGroups.map((g) => [g.id, g.name]));

  return (
    <AppShell title="Gyakorlatok & izomcsoportok">
      {error && (
        <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-slate-400 text-sm">Betöltés...</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Izomcsoport létrehozása + lista */}
          <section className="bg-slate-900 rounded-2xl border border-slate-800 p-4">
            <h2 className="text-lg font-semibold mb-3">Izomcsoportok</h2>

            <form
              onSubmit={handleSaveMuscleGroup}
              className="flex flex-col sm:flex-row gap-2 mb-4"
            >
              <input
                type="text"
                placeholder="Pl. Chest, Back, Legs..."
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="flex-1 rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
              />
              <button
                type="submit"
                disabled={savingGroup || !newGroupName.trim()}
                className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold text-sm hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed"
              >
                {savingGroup
                  ? "Mentés..."
                  : editingGroupId === null
                  ? "Izomcsoport hozzáadása"
                  : "Izomcsoport módosítása"}
              </button>
            </form>

            {muscleGroups.length === 0 ? (
              <p className="text-sm text-slate-400">
                Még nincs egy izomcsoportod sem. Adj hozzá egyet fent!
              </p>
            ) : (
              <ul className="space-y-1 text-sm text-slate-200 max-h-80 overflow-y-auto pr-1">
                {muscleGroups.map((g) => (
                  <li
                    key={g.id}
                    className="border-b border-slate-800 py-1 flex justify-between items-center gap-2"
                  >
                    <span>{g.name}</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGroupId(g.id);
                          setNewGroupName(g.name);
                        }}
                        className="text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
                      >
                        Szerk.
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMuscleGroup(g.id)}
                        className="text-xs px-2 py-1 rounded bg-red-600 hover:bg-red-500"
                        disabled={deletingGroupId === g.id}
                      >
                        {deletingGroupId === g.id ? "Törlés..." : "Törlés"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Gyakorlatok létrehozása + lista */}
          <section className="bg-slate-900 rounded-2xl border border-slate-800 p-4">
            <h2 className="text-lg font-semibold mb-3">Gyakorlatok</h2>

            <form
              onSubmit={handleSaveExercise}
              className="space-y-2 mb-4"
            >
              <input
                type="text"
                placeholder="Pl. Bench Press, Squat..."
                value={newExerciseName}
                onChange={(e) => setNewExerciseName(e.target.value)}
                className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />

              <select
                value={selectedGroupId}
                onChange={(e) =>
                  setSelectedGroupId(
                    e.target.value === "" ? "" : Number(e.target.value)
                  )
                }
                className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
              >
                <option value="">Válassz izomcsoportot.</option>
                {muscleGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                disabled={
                  savingExercise ||
                  selectedGroupId === "" ||
                  !newExerciseName.trim()
                }
                className="w-full px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed text-sm"
              >
                {savingExercise
                  ? "Mentés..."
                  : editingExerciseId === null
                  ? "Gyakorlat hozzáadása"
                  : "Gyakorlat módosítása"}
              </button>
            </form>

            {exercises.length === 0 ? (
              <p className="text-sm text-slate-400">
                Még nincs egy gyakorlatod sem. Adj hozzá egyet fent!
              </p>
            ) : (
              <ul className="space-y-1 text-sm text-slate-200 max-h-80 overflow-y-auto pr-1">
                {[...exercises]
                  .sort(
                    (a, b) =>
                      Number(b.is_favorite) - Number(a.is_favorite) ||
                      a.name.localeCompare(b.name)
                  )
                  .map((ex) => (
                  <li
                    key={ex.id}
                    className="border-b border-slate-800 py-1 flex justify-between items-center gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(ex)}
                        className="text-lg leading-none text-amber-400 hover:text-amber-300"
                        aria-label="Kedvenc jelölés"
                      >
                        {togglingFavoriteId === ex.id
                          ? "⟳"
                          : ex.is_favorite
                          ? "★"
                          : "☆"}
                      </button>
                      <span>
                        #{ex.id} – {ex.name}
                      </span>
                      <span className="ml-2 text-xs text-slate-400">
                        {musclesById.get(ex.muscle_group_id) ?? "Ismeretlen"}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExerciseId(ex.id);
                          setNewExerciseName(ex.name);
                          setSelectedGroupId(ex.muscle_group_id);
                        }}
                        className="text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
                      >
                        Szerk.
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteExercise(ex.id)}
                        className="text-xs px-2 py-1 rounded bg-red-600 hover:bg-red-500"
                        disabled={deletingExerciseId === ex.id}
                      >
                        {deletingExerciseId === ex.id ? "Törlés..." : "Törlés"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}


