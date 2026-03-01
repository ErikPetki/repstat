"use client";

import { useState, useEffect, use, useMemo } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";

// --- Típusok ---

interface WorkoutSet {
  id: number;
  exercise_id: number;
  exercise_name: string;
  set_index: number;
  weight: number | null;
  reps: number | null;
  rir: number | null;
  notes: string | null;
}

interface WorkoutSessionDetail {
  session: {
    id: number;
    session_date: string;
    notes: string | null;
  };
  sets: WorkoutSet[];
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
}

// --- Komponens ---

export default function ActiveWorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const sessionId = Number(id);
  const router = useRouter();

  const [detail, setDetail] = useState<WorkoutSessionDetail | null>(null);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingSet, setAddingSet] = useState(false);

  // Új gyakorlat hozzáadásához state
  const [selectedNewExerciseId, setSelectedNewExerciseId] = useState<number | "">("");

  // Adatok betöltése
  useEffect(() => {
    async function loadData() {
      try {
        const [sessionData, exercisesData] = await Promise.all([
          apiFetch<WorkoutSessionDetail>(`/workouts/sessions/${sessionId}/detail`, { auth: true }),
          apiFetch<Exercise[]>("/exercises", { auth: true }),
        ]);
        setDetail(sessionData);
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

  // Szettek csoportosítása gyakorlatok szerint (hogy szép kártyák legyenek)
  const groupedSets = useMemo(() => {
    if (!detail) return [];
    const groups = new Map<number, { name: string; sets: WorkoutSet[] }>();

    detail.sets.forEach((set) => {
      if (!groups.has(set.exercise_id)) {
        groups.set(set.exercise_id, { name: set.exercise_name, sets: [] });
      }
      groups.get(set.exercise_id)!.sets.push(set);
    });

    // Map konvertálása tömbbé, a szettek sorrendjét megtartva (id alapján)
    return Array.from(groups.values()).map(group => ({
        ...group,
        sets: group.sets.sort((a, b) => a.id - b.id)
    }));
  }, [detail]);

  // --- Műveletek ---

  async function handleAddSet(exerciseId: number) {
    try {
      setAddingSet(true);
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
          weight: lastSet?.weight || null,
          reps: lastSet?.reps || null,
          rir: null,
        },
      });

      // UI frissítése
      setDetail((prev) => prev ? { ...prev, sets: [...prev.sets, { ...newSet, exercise_name: lastSet?.exercise_name || "Gyakorlat" }] } : null);
    } catch (err) {
      console.error(err);
      alert("Nem sikerült hozzáadni a szettet.");
    } finally {
      setAddingSet(false);
    }
  }

  async function handleUpdateSet(set: WorkoutSet, field: keyof WorkoutSet, value: string | number) {
    // Optimista UI frissítés (hogy gyorsnak érezd)
    const updatedSet = { ...set, [field]: value === "" ? null : Number(value) };
    
    setDetail((prev) => {
        if (!prev) return null;
        return {
            ...prev,
            sets: prev.sets.map((s) => (s.id === set.id ? updatedSet : s)),
        };
    });

    // Mentés a háttérben (debounce nélkül most, egyszerűség kedvéért)
    try {
        await apiFetch(`/workouts/sessions/${sessionId}/sets/${set.id}`, {
            method: "PUT",
            auth: true,
            body: {
                exercise_id: set.exercise_id,
                set_index: set.set_index,
                weight: updatedSet.weight,
                reps: updatedSet.reps,
                rir: updatedSet.rir,
                notes: updatedSet.notes
            }
        });
    } catch (err) {
        console.error("Mentési hiba", err);
        // Itt lehetne visszavonni a változtatást, de most egyszerűsítünk
    }
  }

  async function handleAddNewExercise() {
    if (!selectedNewExerciseId) return;
    await handleAddSet(Number(selectedNewExerciseId));
    setSelectedNewExerciseId("");
    // Görgetés az aljára?
  }

  async function finishWorkout() {
    if (confirm("Befejezed az edzést?")) {
        router.push("/dashboard");
    }
  }

  if (loading) return <div className="p-8 text-center text-slate-400">Edzés betöltése...</div>;

  return (
    <AppShell title="Aktív Edzés">
      <div className="pb-24 space-y-6 max-w-lg mx-auto">
        
        {/* Fejléc infó */}
        <div className="flex items-center justify-between bg-slate-900/50 p-4 rounded-xl border border-slate-800">
            <div>
                <p className="text-xs text-slate-400">Dátum</p>
                <p className="font-mono text-emerald-400">
                    {new Date(detail?.session.session_date || "").toLocaleDateString()}
                </p>
            </div>
            <button 
                onClick={finishWorkout}
                className="bg-emerald-500 text-slate-950 px-4 py-2 rounded-lg font-bold text-sm hover:bg-emerald-400"
            >
                Befejezés
            </button>
        </div>

        {/* Gyakorlatok listája */}
        {groupedSets.length === 0 ? (
            <div className="text-center py-10 text-slate-500">
                Még nincsenek gyakorlatok. Adj hozzá egyet alul!
            </div>
        ) : (
            groupedSets.map((group, gIdx) => (
                <div key={gIdx} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                    <div className="bg-slate-800/50 px-4 py-3 border-b border-slate-800 flex justify-between items-center">
                        <h3 className="font-bold text-slate-100">{group.name}</h3>
                    </div>
                    
                    <div className="p-2 space-y-1">
                        {/* Fejléc a szettekhez */}
                        <div className="grid grid-cols-10 gap-2 text-xs text-slate-500 text-center px-2 mb-1">
                            <div className="col-span-1">#</div>
                            <div className="col-span-3">Súly (kg)</div>
                            <div className="col-span-3">Ism.</div>
                            <div className="col-span-3">RIR</div>
                        </div>

                        {group.sets.map((set, sIdx) => (
                            <div key={set.id} className="grid grid-cols-10 gap-2 items-center bg-slate-950/50 p-2 rounded-lg">
                                <div className="col-span-1 text-center text-slate-500 font-mono text-sm">
                                    {sIdx + 1}
                                </div>
                                <div className="col-span-3">
                                    <input 
                                        type="number" 
                                        placeholder="-"
                                        className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-center text-white focus:border-emerald-500 focus:outline-none"
                                        value={set.weight ?? ""}
                                        onChange={(e) => handleUpdateSet(set, "weight", e.target.value)}
                                    />
                                </div>
                                <div className="col-span-3">
                                    <input 
                                        type="number" 
                                        placeholder="-"
                                        className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-center text-white focus:border-emerald-500 focus:outline-none"
                                        value={set.reps ?? ""}
                                        onChange={(e) => handleUpdateSet(set, "reps", e.target.value)}
                                    />
                                </div>
                                <div className="col-span-3">
                                    <input 
                                        type="number" 
                                        placeholder="-"
                                        className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-center text-white focus:border-emerald-500 focus:outline-none"
                                        value={set.rir ?? ""}
                                        onChange={(e) => handleUpdateSet(set, "rir", e.target.value)}
                                    />
                                </div>
                            </div>
                        ))}

                        <button 
                            onClick={() => handleAddSet(group.sets[0].exercise_id)}
                            disabled={addingSet}
                            className="w-full py-3 mt-2 text-sm text-emerald-400 hover:bg-emerald-950/30 rounded-lg transition-colors flex items-center justify-center gap-2"
                        >
                            <span>+</span> Szett hozzáadása
                        </button>
                    </div>
                </div>
            ))
        )}

        {/* Új gyakorlat hozzáadása (Sticky Bottom) */}
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-slate-950/90 backdrop-blur border-t border-slate-800">
            <div className="max-w-lg mx-auto flex gap-2">
                <select 
                    className="flex-1 bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                    value={selectedNewExerciseId}
                    onChange={(e) => setSelectedNewExerciseId(e.target.value === "" ? "" : Number(e.target.value))}
                >
                    <option value="">+ Új gyakorlat hozzáadása...</option>
                    {allExercises.map(ex => (
                        <option key={ex.id} value={ex.id}>{ex.name}</option>
                    ))}
                </select>
                <button 
                    onClick={handleAddNewExercise}
                    disabled={!selectedNewExerciseId || addingSet}
                    className="bg-emerald-600 text-white px-4 rounded-lg font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    Hozzáad
                </button>
            </div>
        </div>

      </div>
    </AppShell>
  );
}