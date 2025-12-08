"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, getToken } from "@/lib/api";
import { WorkoutBlock, WorkoutBlockCreate, BlockExercise } from "../types";

// Segéd típus a gyakorlatok betöltéséhez
interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
}

// Mivel ez App Router, a params egy Promise
interface PageProps {
  params: Promise<{ id: string }>;
}

export default function BlockEditorPage({ params }: PageProps) {
  // params feloldása React.use() segítségével (Next.js 15+ ajánlás, itt Next 16 van)
  const { id } = use(params);
  const blockId = Number(id);

  const router = useRouter();

  const [block, setBlock] = useState<WorkoutBlock | null>(null);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state a blokk alapadatokhoz
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  // Helyi state a gyakorlatok kezeléséhez (mielőtt mentenénk)
  // Ezeket a BlockExercise struktúrában tároljuk
  const [exercises, setExercises] = useState<BlockExercise[]>([]);

  // Új gyakorlat hozzáadása panel
  const [selectedExerciseId, setSelectedExerciseId] = useState<number | "">("");

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.push("/login");
      return;
    }

    async function loadData() {
      try {
        setLoading(true);
        // Párhuzamosan betöltjük a blokkot és az összes elérhető gyakorlatot
        const [blockData, exercisesData] = await Promise.all([
           // Kliens oldalon szűrök a listából, mivel nincs GET /blocks/{id} endpoint
           apiFetch<WorkoutBlock[]>("/blocks", { auth: true }).then(blocks => blocks.find(b => b.id === blockId)),
           apiFetch<Exercise[]>("/exercises", { auth: true }),
        ]);

        if (!blockData) {
          setError("A blokk nem található.");
          return;
        }

        setBlock(blockData);
        setName(blockData.name);
        setDescription(blockData.description || "");
        setExercises(blockData.exercises || []); // Ha lazy loading miatt undefined, akkor üres tömb
        setAllExercises(exercisesData);

      } catch (err) {
        console.error(err);
        setError("Hiba az adatok betöltésekor.");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [blockId, router]);

  // Mentés
  async function handleSave() {
    try {
      setSaving(true);
      setError(null);

      // Backendnek küldendő formátum
      // WorkoutBlockCreate: { name, description, exercises: [...] }
      const payload: WorkoutBlockCreate = {
        name,
        description: description || null,
        exercises: exercises.map((ex, index) => ({
          exercise_id: ex.exercise_id,
          order_index: index + 1, // Újrasorszámozás a tömb sorrendje alapján
          target_sets: ex.target_sets,
          target_reps: ex.target_reps,
        })),
      };

      const updated = await apiFetch<WorkoutBlock>(`/blocks/${blockId}`, {
        method: "PUT",
        auth: true,
        body: payload,
      });

      setBlock(updated);
      setExercises(updated.exercises || []);
      alert("Sikeres mentés!");
    } catch (err) {
      console.error(err);
      setError("Nem sikerült menteni a változtatásokat.");
    } finally {
      setSaving(false);
    }
  }

  // Gyakorlat hozzáadása a listához
  function addExercise() {
    if (selectedExerciseId === "") return;

    const exId = Number(selectedExerciseId);
    const exerciseInfo = allExercises.find(e => e.id === exId);
    if (!exerciseInfo) return;

    // Ideiglenes ID generálás a UI-nak (negatív, hogy ne ütközzön valós ID-val)
    // De valójában a map key-hez kell csak.
    const newBlockExercise: BlockExercise = {
      id: Date.now(), // kliens oldali temp ID
      exercise_id: exId,
      order_index: exercises.length + 1,
      target_sets: 3, // alapértelmezett
      target_reps: 10, // alapértelmezett
      exercise: exerciseInfo
    };

    setExercises([...exercises, newBlockExercise]);
    setSelectedExerciseId("");
  }

  // Gyakorlat törlése a listából
  function removeExercise(indexToRemove: number) {
    setExercises(exercises.filter((_, idx) => idx !== indexToRemove));
  }

  // Gyakorlat mozgatása (opcionális, egyszerű fel-le)
  function moveExercise(index: number, direction: -1 | 1) {
    if (index + direction < 0 || index + direction >= exercises.length) return;

    const newExercises = [...exercises];
    const temp = newExercises[index];
    newExercises[index] = newExercises[index + direction];
    newExercises[index + direction] = temp;

    setExercises(newExercises);
  }

  // Célok módosítása
  function updateTarget(index: number, field: "target_sets" | "target_reps", value: string) {
    const val = value === "" ? null : Number(value);
    const newExercises = [...exercises];
    newExercises[index] = { ...newExercises[index], [field]: val };
    setExercises(newExercises);
  }

  if (loading) return <div className="p-6 text-white">Betöltés...</div>;
  if (!block) return <div className="p-6 text-white">Nincs adat vagy hiba történt.</div>;

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      <header className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold">Blokk Szerkesztése</h1>
          <button
            onClick={() => router.push("/blocks")}
            className="text-sm text-slate-300 hover:text-white hover:underline"
          >
            ← Vissza a listához
          </button>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-6 py-2 rounded-lg bg-emerald-500 text-slate-900 font-bold hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed shadow-lg shadow-emerald-900/20"
        >
          {saving ? "Mentés..." : "Mentés"}
        </button>
      </header>

      {error && (
        <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Bal oldal: Alapadatok + Gyakorlat választó */}
        <div className="space-y-6">
          <section className="bg-slate-900 rounded-2xl border border-slate-800 p-4">
            <h2 className="text-lg font-semibold mb-3">Adatok</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Név</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Leírás</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  rows={4}
                />
              </div>
            </div>
          </section>

          <section className="bg-slate-900 rounded-2xl border border-slate-800 p-4">
            <h2 className="text-lg font-semibold mb-3">Gyakorlat Hozzáadása</h2>
            <div className="flex gap-2">
              <select
                value={selectedExerciseId}
                onChange={(e) => setSelectedExerciseId(e.target.value === "" ? "" : Number(e.target.value))}
                className="flex-1 rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
              >
                <option value="">Válassz...</option>
                {allExercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
              <button
                onClick={addExercise}
                disabled={selectedExerciseId === ""}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500"
              >
                +
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-2">
              A hozzáadás után a jobb oldali listában állíthatod be a célokat.
            </p>
          </section>
        </div>

        {/* Jobb oldal: Gyakorlat lista */}
        <section className="lg:col-span-2 bg-slate-900 rounded-2xl border border-slate-800 p-4">
          <h2 className="text-lg font-semibold mb-4 flex items-center justify-between">
            <span>Gyakorlatok a blokkban</span>
            <span className="text-sm font-normal text-slate-400">{exercises.length} db</span>
          </h2>

          {exercises.length === 0 ? (
            <p className="text-slate-500 italic">Még nincs gyakorlat hozzáadva ehhez a blokkhoz.</p>
          ) : (
            <ul className="space-y-3">
              {exercises.map((ex, idx) => (
                <li
                  key={idx} // Itt az indexet használjuk key-nek, mert új hozzáadásnál az ID lehet ütköző vagy temp
                  className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row gap-3 sm:items-center"
                >
                  <div className="flex items-center gap-3 flex-1">
                    <div className="flex flex-col gap-1">
                      <button
                        onClick={() => moveExercise(idx, -1)}
                        disabled={idx === 0}
                        className="text-xs text-slate-500 hover:text-white disabled:opacity-30"
                      >
                        ▲
                      </button>
                      <button
                         onClick={() => moveExercise(idx, 1)}
                         disabled={idx === exercises.length - 1}
                         className="text-xs text-slate-500 hover:text-white disabled:opacity-30"
                      >
                        ▼
                      </button>
                    </div>
                    <div className="font-semibold text-emerald-400 w-8 text-center">#{idx + 1}</div>
                    <div className="flex-1">
                        {/* Ha a blokk betöltésekor jött az exercise objektum, vagy kliens oldalon adtuk hozzá és kikerestük a nevet */}
                        <p className="font-medium">
                            {ex.exercise?.name || allExercises.find(e => e.id === ex.exercise_id)?.name || `Exercise #${ex.exercise_id}`}
                        </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-sm">
                    <div className="flex items-center gap-1">
                        <label className="text-xs text-slate-500">Sets</label>
                        <input
                            type="number"
                            className="w-14 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-center"
                            value={ex.target_sets ?? ""}
                            onChange={(e) => updateTarget(idx, "target_sets", e.target.value)}
                        />
                    </div>
                    <div className="flex items-center gap-1">
                        <label className="text-xs text-slate-500">Reps</label>
                        <input
                            type="number"
                            className="w-14 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-center"
                            value={ex.target_reps ?? ""}
                            onChange={(e) => updateTarget(idx, "target_reps", e.target.value)}
                        />
                    </div>
                    <button
                        onClick={() => removeExercise(idx)}
                        className="ml-2 text-red-500 hover:text-red-400 p-2"
                        title="Eltávolítás"
                    >
                        ✕
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
