"use client";

import { useState, useEffect, use, useMemo } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";
import { NumpadDrawer } from "@/components/ui/NumpadDrawer";

// --- Típusok ---

interface WorkoutSet {
  id: number;
  session_id?: number;
  exercise_id: number;
  exercise_name?: string;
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
  const [history, setHistory] = useState<Record<number, WorkoutSet[]>>({}); // exercise_id -> sets
  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(0); // Fókusz módhoz
  const [loading, setLoading] = useState(true);
  const [addingSet, setAddingSet] = useState(false);

  // Numpad state
  const [numpadOpen, setNumpadOpen] = useState(false);
  const [activeSetId, setActiveSetId] = useState<number | null>(null);
  const [activeField, setActiveField] = useState<"weight" | "reps" | "rir" | null>(null);
  const [numpadInitialValue, setNumpadInitialValue] = useState<string | number | null>(null);
  const [numpadTitle, setNumpadTitle] = useState("");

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
        groups.set(set.exercise_id, { name: set.exercise_name || "Gyakorlat", sets: [] });
      }
      groups.get(set.exercise_id)!.sets.push(set);
    });

    // Map konvertálása tömbbé, a szettek sorrendjét megtartva (id alapján)
    return Array.from(groups.values()).map(group => ({
        ...group,
        sets: group.sets.sort((a, b) => a.id - b.id)
    }));
  }, [detail]);

  // History betöltése a gyakorlatokhoz
  useEffect(() => {
    if (!detail) return;

    // Kigyűjtjük az egyedi gyakorlat ID-kat
    const exerciseIds = Array.from(new Set(detail.sets.map(s => s.exercise_id)));

    async function loadHistory() {
      const historyData: Record<number, WorkoutSet[]> = {};
      
      await Promise.all(exerciseIds.map(async (exId) => {
        try {
          // Csak akkor kérjük le, ha még nincs betöltve
          if (!history[exId]) {
             const sets = await apiFetch<WorkoutSet[]>(`/workouts/history/${exId}`, { auth: true });
             // Szűrjük ki a mostani session szettjeit (ha véletlenül visszajönne)
             const previousSets = sets.filter(s => s.session_id !== sessionId); 
             if (previousSets.length > 0) {
                historyData[exId] = previousSets;
             }
          }
        } catch (e) { 
            // Csendben nyeljük el a hibát, ha nincs history (pl. 404)
        }
      }));

      setHistory(prev => ({ ...prev, ...historyData }));
    }

    if (exerciseIds.length > 0) {
        loadHistory();
    }
  }, [detail?.sets.length, sessionId]); // Ha változik a szettek száma (pl új gyakorlat), újratöltjük

  // Ha új gyakorlatot adunk hozzá, ugorjunk rá
  useEffect(() => {
    if (groupedSets.length > 0 && currentExerciseIndex >= groupedSets.length) {
      setCurrentExerciseIndex(groupedSets.length - 1);
    }
  }, [groupedSets.length]);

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

  // Numpad megnyitása
  function openNumpad(set: WorkoutSet, field: "weight" | "reps" | "rir") {
    setActiveSetId(set.id);
    setActiveField(field);
    setNumpadInitialValue(set[field]);
    setNumpadTitle(field === "weight" ? "Súly (kg)" : field === "reps" ? "Ismétlés" : "RIR");
    setNumpadOpen(true);
  }

  // Numpad mentés
  function handleNumpadSave(value: string) {
    if (activeSetId !== null && activeField) {
        // Megkeressük a szettet a state-ben
        const set = detail?.sets.find(s => s.id === activeSetId);
        if (set) {
            handleUpdateSetLocal(set, activeField, value);
        }
    }
  }

  // Következő mező keresése (Tab funkció)
  function handleNumpadNext() {
    if (activeSetId === null || !activeField || !detail) return;

    const currentGroup = groupedSets[currentExerciseIndex];
    const currentSetIndex = currentGroup.sets.findIndex(s => s.id === activeSetId);
    if (currentSetIndex === -1) return;

    // Logika: Weight -> Reps -> RIR -> Következő sor Weight
    if (activeField === "weight") {
        openNumpad(currentGroup.sets[currentSetIndex], "reps");
    } else if (activeField === "reps") {
        openNumpad(currentGroup.sets[currentSetIndex], "rir");
    } else if (activeField === "rir") {
        // Ha van következő szett, ugrás annak a súlyára
        if (currentSetIndex < currentGroup.sets.length - 1) {
            openNumpad(currentGroup.sets[currentSetIndex + 1], "weight");
        } else {
            // Ha nincs több szett, bezárjuk és mentünk
            setNumpadOpen(false);
            // Opcionális: automatikusan új szett hozzáadása?
            // handleAddSet(currentGroup.sets[0].exercise_id);
        }
    }
  }

  // Csak a helyi state-et frissíti, nem küld kérést
  function handleUpdateSetLocal(set: WorkoutSet, field: keyof WorkoutSet, value: string | number) {
    const updatedSet = { ...set, [field]: value === "" ? null : Number(value) };
    
    setDetail((prev) => {
        if (!prev) return null;
        return {
            ...prev,
            sets: prev.sets.map((s) => (s.id === set.id ? updatedSet : s)),
        };
    });
  }

  // Ez menti el az aktuális gyakorlat összes szettjét a szerverre
  async function saveCurrentExerciseSets() {
    if (!detail) return;
    const currentGroup = groupedSets[currentExerciseIndex];
    if (!currentGroup) return;

    // Párhuzamosan mentjük a szetteket
    const promises = currentGroup.sets.map(set => 
        apiFetch(`/workouts/sessions/${sessionId}/sets/${set.id}`, {
            method: "PUT",
            auth: true,
            body: {
                exercise_id: set.exercise_id,
                set_index: set.set_index,
                weight: set.weight,
                reps: set.reps,
                rir: set.rir,
                notes: set.notes
            }
        }).catch(err => console.error(`Hiba a ${set.id} szett mentésekor`, err))
    );

    await Promise.all(promises);
  }

  async function handleAddNewExercise() {
    if (!selectedNewExerciseId) return;
    await saveCurrentExerciseSets(); // Mentsük a jelenlegit, mielőtt újat adunk hozzá
    await handleAddSet(Number(selectedNewExerciseId));
    setSelectedNewExerciseId("");
    // A useEffect majd átugrik az újra
  }

  async function finishWorkout() {
    if (confirm("Befejezed az edzést?")) {
        await saveCurrentExerciseSets(); // Utolsó mentés
        router.push("/dashboard");
    }
  }

  // Navigáció a gyakorlatok között
  async function nextExercise() {
    if (currentExerciseIndex < groupedSets.length - 1) {
      await saveCurrentExerciseSets(); // Automatikus mentés lapozáskor
      setCurrentExerciseIndex(prev => prev + 1);
    }
  }

  async function prevExercise() {
    if (currentExerciseIndex > 0) {
      await saveCurrentExerciseSets(); // Automatikus mentés lapozáskor
      setCurrentExerciseIndex(prev => prev - 1);
    }
  }

  if (loading) return <div className="p-8 text-center text-slate-400">Edzés betöltése...</div>;

  const currentGroup = groupedSets[currentExerciseIndex];

  return (
    <AppShell title="Aktív Edzés">
      <div className="flex flex-col h-[calc(100vh-140px)] max-w-lg mx-auto relative">
        
        {/* Progress Bar & Info */}
        <div className="flex items-center justify-between mb-4 px-1">
          <div className="text-xs text-slate-400 font-mono">
            {groupedSets.length > 0 ? `${currentExerciseIndex + 1} / ${groupedSets.length} gyakorlat` : "Nincs gyakorlat"}
          </div>
          <div className="text-xs text-emerald-500 font-bold">
            {new Date(detail?.session.session_date || "").toLocaleDateString()}
          </div>
        </div>

        {/* Fókuszált Gyakorlat Kártya */}
        {!currentGroup ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 space-y-4">
                <p>Még nincsenek gyakorlatok ebben az edzésben.</p>
                <p className="text-sm">Válassz egyet alul a listából!</p>
            </div>
        ) : (
            <div className="flex-1 flex flex-col gap-4 overflow-y-auto pb-20">
                
                {/* Gyakorlat Fejléc */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
                    <h2 className="text-2xl font-bold text-white mb-2">{currentGroup.name}</h2>
                    
                    {/* History */}
                    {history[currentGroup.sets[0].exercise_id] ? (
                        <div className="text-sm text-slate-400 bg-slate-950/50 p-3 rounded-lg border border-slate-800/50">
                            <span className="text-emerald-500 font-semibold mr-2">Legutóbb:</span>
                            {history[currentGroup.sets[0].exercise_id].map((hSet, i) => (
                                <span key={i} className="mr-2">
                                    {hSet.weight}kg × {hSet.reps}
                                </span>
                            ))}
                        </div>
                    ) : (
                        <p className="text-xs text-slate-600 italic">Nincs előző adat.</p>
                    )}
                </div>

                {/* Szettek Listája */}
                <div className="space-y-3">
                    {currentGroup.sets.map((set, sIdx) => (
                        <div 
                            key={set.id} 
                            className={`flex items-center gap-3 bg-slate-900 border border-slate-800 p-3 rounded-xl transition-all duration-300 ${
                                numpadOpen && activeSetId === set.id 
                                    ? "relative z-50 ring-2 ring-emerald-500/50 scale-[1.02] bg-slate-800" 
                                    : ""
                            }`}
                        >
                            <div className="w-8 text-center font-mono text-slate-500 text-sm">#{sIdx + 1}</div>
                            
                            <div className="flex-1 grid grid-cols-3 gap-3">
                                <div className="flex flex-col">
                                    <label className="text-[10px] text-slate-500 uppercase text-center mb-1">Súly</label>
                                    <button 
                                        onClick={() => openNumpad(set, "weight")}
                                        className={`bg-slate-950 border border-slate-700 rounded-lg p-3 text-center text-lg font-bold focus:outline-none active:border-emerald-500 transition-colors ${set.weight === null ? "text-slate-600" : "text-white"}`}
                                    >
                                        {set.weight ?? "-"}
                                    </button>
                                </div>
                                <div className="flex flex-col">
                                    <label className="text-[10px] text-slate-500 uppercase text-center mb-1">Ism.</label>
                                    <button 
                                        onClick={() => openNumpad(set, "reps")}
                                        className={`bg-slate-950 border border-slate-700 rounded-lg p-3 text-center text-lg font-bold focus:outline-none active:border-emerald-500 transition-colors ${set.reps === null ? "text-slate-600" : "text-white"}`}
                                    >
                                        {set.reps ?? "-"}
                                    </button>
                                </div>
                                <div className="flex flex-col">
                                    <label className="text-[10px] text-slate-500 uppercase text-center mb-1">RIR</label>
                                    <button 
                                        onClick={() => openNumpad(set, "rir")}
                                        className={`bg-slate-950 border border-slate-700 rounded-lg p-3 text-center text-lg font-bold focus:outline-none active:border-emerald-500 transition-colors ${set.rir === null ? "text-slate-600" : "text-white"}`}
                                    >
                                        {set.rir ?? "-"}
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}

                    <button 
                        onClick={() => handleAddSet(currentGroup.sets[0].exercise_id)}
                        disabled={addingSet}
                        className="w-full py-4 rounded-xl border-2 border-dashed border-slate-800 text-slate-400 hover:text-emerald-400 hover:border-emerald-500/50 transition-colors font-semibold"
                    >
                        + Szett Hozzáadása
                    </button>
                </div>
            </div>
        )}

        {/* Alsó Navigációs Sáv (Sticky) */}
        <div className="fixed bottom-0 left-0 right-0 bg-slate-950 border-t border-slate-800 p-4 pb-6 z-10">
            <div className="max-w-lg mx-auto space-y-3">
                
                {/* Navigációs Gombok */}
                <div className="flex gap-3">
                    <button 
                        onClick={prevExercise}
                        disabled={currentExerciseIndex === 0}
                        className="flex-1 py-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 font-semibold disabled:opacity-30 disabled:cursor-not-allowed active:scale-95 transition-transform"
                    >
                        ← Előző
                    </button>
                    
                    {currentExerciseIndex < groupedSets.length - 1 ? (
                        <button 
                            onClick={nextExercise}
                            className="flex-[2] py-3 rounded-xl bg-emerald-600 text-white font-bold shadow-lg shadow-emerald-900/20 active:scale-95 transition-transform"
                        >
                            Következő Gyakorlat →
                        </button>
                    ) : (
                        <button 
                            onClick={finishWorkout}
                            className="flex-[2] py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold shadow-lg shadow-emerald-900/20 active:scale-95 transition-transform"
                        >
                            Edzés Befejezése ✅
                        </button>
                    )}
                </div>

                {/* Új gyakorlat hozzáadása (Kicsiben) */}
                <div className="flex gap-2">
                    <select 
                        className="flex-1 bg-slate-900 border border-slate-800 text-slate-400 rounded-lg px-3 py-2 text-xs outline-none"
                        value={selectedNewExerciseId}
                        onChange={(e) => setSelectedNewExerciseId(e.target.value === "" ? "" : Number(e.target.value))}
                    >
                        <option value="">+ Új gyakorlat felvétele...</option>
                        {allExercises.map(ex => (
                            <option key={ex.id} value={ex.id}>{ex.name}</option>
                        ))}
                    </select>
                    <button 
                        onClick={handleAddNewExercise}
                        disabled={!selectedNewExerciseId || addingSet}
                        className="bg-slate-800 text-slate-300 px-3 rounded-lg text-xs font-bold disabled:opacity-50"
                    >
                        OK
                    </button>
                </div>
            </div>
        </div>

        {/* Sötétítő háttér (Spotlight effekt) */}
        {numpadOpen && (
            <div className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-40 transition-opacity duration-300" onClick={() => setNumpadOpen(false)} />
        )}

        <NumpadDrawer 
            isOpen={numpadOpen} 
            onClose={() => setNumpadOpen(false)} 
            onSave={handleNumpadSave}
            onNext={handleNumpadNext}
            initialValue={numpadInitialValue}
            title={numpadTitle}
        />

      </div>
    </AppShell>
  );
}
