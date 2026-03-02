"use client";

import { useState, useEffect, use, useMemo, TouchEvent } from "react";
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
  const [viewSetIndex, setViewSetIndex] = useState(0); // Melyik szett látható éppen
  const [loading, setLoading] = useState(true);
  const [addingSet, setAddingSet] = useState(false);

  // Numpad state
  const [numpadOpen, setNumpadOpen] = useState(false);
  const [activeSetId, setActiveSetId] = useState<number | null>(null);
  const [activeField, setActiveField] = useState<"weight" | "reps" | "rir" | null>(null);

  // Swipe state
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const [slideDirection, setSlideDirection] = useState<"left" | "right">("right");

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
             const sets = await apiFetch<WorkoutSet[]>(`/workouts/history/`, { auth: true });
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
      setViewSetIndex(0);
    }
  }, [groupedSets.length]);

  // Ha a Numpad aktív szettje változik, a nézet kövesse
  useEffect(() => {
    if (activeSetId !== null && detail) {
      const currentGroup = groupedSets[currentExerciseIndex];
      if (currentGroup) {
        const idx = currentGroup.sets.findIndex(s => s.id === activeSetId);
        if (idx !== -1) {
            if (idx > viewSetIndex) setSlideDirection("right");
            else if (idx < viewSetIndex) setSlideDirection("left");
            setViewSetIndex(idx);
        }
      }
    }
  }, [activeSetId, currentExerciseIndex, groupedSets, detail]);

  // --- Swipe Handlers ---
  const minSwipeDistance = 50;

  const onTouchStart = (e: TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;
    const currentGroup = groupedSets[currentExerciseIndex];

    if (isLeftSwipe) {
      // Swipe Left -> Next Set
      if (currentGroup && viewSetIndex < currentGroup.sets.length - 1) {
         const nextIndex = viewSetIndex + 1;
         setSlideDirection("right");
         setViewSetIndex(nextIndex);
         if (numpadOpen && activeField) {
             openNumpad(currentGroup.sets[nextIndex], activeField);
         }
      }
    }
    if (isRightSwipe) {
      // Swipe Right -> Prev Set
      if (viewSetIndex > 0 && currentGroup) {
         const prevIndex = viewSetIndex - 1;
         setSlideDirection("left");
         setViewSetIndex(prevIndex);
         if (numpadOpen && activeField) {
             openNumpad(currentGroup.sets[prevIndex], activeField);
         }
      }
    }
  };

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
      
      return newSet; // Visszaadjuk az új szettet a láncoláshoz
    } catch (err) {
      console.error(err);
      alert("Nem sikerült hozzáadni a szettet.");
      return null;
    } finally {
      setAddingSet(false);
    }
  }

  // Numpad megnyitása
  function openNumpad(set: WorkoutSet, field: "weight" | "reps" | "rir") {
    setActiveSetId(set.id);
    setActiveField(field);
    setNumpadOpen(true);
  }

  // Következő mező keresése (Tab funkció)
  async function handleNumpadNext() {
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
            // Ha nincs több szett, automatikusan hozzáadunk egy újat
            await saveCurrentExerciseSets(); 
            const newSet = await handleAddSet(currentGroup.sets[0].exercise_id);
            // A useEffect (activeSetId változás) majd kezeli a viewSetIndex frissítését
            if (newSet) {
                // Azonnal megnyitjuk az új szettet
                setActiveSetId(newSet.id);
                setActiveField("weight");
                // Numpad marad nyitva
            }
        }
    }
  }

  // Előző mező keresése (Vissza funkció)
  function handleNumpadPrev() {
    if (activeSetId === null || !activeField || !detail) return;

    const currentGroup = groupedSets[currentExerciseIndex];
    const currentSetIndex = currentGroup.sets.findIndex(s => s.id === activeSetId);
    if (currentSetIndex === -1) return;

    // Logika visszafelé: Weight <- Reps <- RIR <- Előző sor RIR
    if (activeField === "rir") {
        openNumpad(currentGroup.sets[currentSetIndex], "reps");
    } else if (activeField === "reps") {
        openNumpad(currentGroup.sets[currentSetIndex], "weight");
    } else if (activeField === "weight") {
        // Ha van előző szett, ugrás annak a RIR-jére
        if (currentSetIndex > 0) {
            openNumpad(currentGroup.sets[currentSetIndex - 1], "rir");
        } else {
            // Ha nincs előző szett, bezárjuk (vagy maradunk itt)
            setNumpadOpen(false);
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
      setSlideDirection("right");
      setCurrentExerciseIndex(prev => prev + 1);
      setViewSetIndex(0); // Új gyakorlatnál az első szettre ugrunk
      setActiveSetId(null); // Reseteljük a fókuszt
    }
  }

  async function prevExercise() {
    if (currentExerciseIndex > 0) {
      await saveCurrentExerciseSets(); // Automatikus mentés lapozáskor
      setSlideDirection("left");
      setCurrentExerciseIndex(prev => prev - 1);
      setViewSetIndex(0);
      setActiveSetId(null); // Reseteljük a fókuszt
    }
  }

  if (loading) return <div className="p-8 text-center text-slate-400">Edzés betöltése...</div>;

  const currentGroup = groupedSets[currentExerciseIndex];
  const currentSet = currentGroup?.sets[viewSetIndex];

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

                {/* Pöttyös Haladási Sáv (Progress Dots) */}
                <div className="flex justify-center gap-3 py-2 flex-wrap">
                    {currentGroup.sets.map((set, idx) => {
                        const isCompleted = set.weight !== null && set.reps !== null;
                        const isCurrent = idx === viewSetIndex;
                        
                        return (
                            <button
                                key={set.id}
                                onClick={() => {
                                    if (idx > viewSetIndex) setSlideDirection("right");
                                    else if (idx < viewSetIndex) setSlideDirection("left");
                                    setViewSetIndex(idx);
                                    // Ha kattintunk, nyissuk meg a súlyt
                                    openNumpad(set, "weight");
                                }}
                                className={`w-4 h-4 rounded-full transition-all duration-300 ${
                                    isCurrent 
                                        ? "bg-emerald-500 scale-125 ring-4 ring-emerald-500/20" 
                                        : isCompleted 
                                            ? "bg-emerald-900/80" 
                                            : "bg-slate-800 border border-slate-700"
                                }`}
                            />
                        );
                    })}
                    {/* + Gomb a végére, ha manuálisan akarnánk hozzáadni */}
                    <button
                        onClick={() => handleAddSet(currentGroup.sets[0].exercise_id)}
                        className="w-4 h-4 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400 hover:bg-slate-700 text-[10px]"
                    >
                        +
                    </button>
                </div>

                {/* Egyetlen Aktív Szett Kártya */}
                {currentSet && (
                    <div 
                        key={currentSet.id}
                        className={`flex flex-col gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl touch-pan-y animate-in fade-in duration-300 ${slideDirection === "right" ? "slide-in-from-right-8" : "slide-in-from-left-8"}`}
                        onTouchStart={onTouchStart}
                        onTouchMove={onTouchMove}
                        onTouchEnd={onTouchEnd}
                    >
                        <div className="text-center">
                            <span className="text-4xl font-black text-emerald-500 font-mono">#{viewSetIndex + 1}</span>
                            <span className="text-sm text-slate-500 uppercase tracking-widest ml-2">Szett</span>
                        </div>
                        
                        <div className="grid grid-cols-3 gap-4">
                            <div className="flex flex-col gap-2">
                                <label className="text-xs text-slate-400 uppercase text-center font-bold">Súly</label>
                                <button 
                                    onClick={() => openNumpad(currentSet, "weight")}
                                    className={`h-20 bg-slate-950 border-2 rounded-xl text-2xl font-bold transition-all ${activeSetId === currentSet.id && activeField === "weight" ? "border-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.3)]" : "border-slate-800 text-slate-300"}`}
                                >
                                    {currentSet.weight ?? <span className="text-slate-700">-</span>}
                                </button>
                            </div>
                            <div className="flex flex-col gap-2">
                                <label className="text-xs text-slate-400 uppercase text-center font-bold">Ism.</label>
                                <button 
                                    onClick={() => openNumpad(currentSet, "reps")}
                                    className={`h-20 bg-slate-950 border-2 rounded-xl text-2xl font-bold transition-all ${activeSetId === currentSet.id && activeField === "reps" ? "border-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.3)]" : "border-slate-800 text-slate-300"}`}
                                >
                                    {currentSet.reps ?? <span className="text-slate-700">-</span>}
                                </button>
                            </div>
                            <div className="flex flex-col gap-2">
                                <label className="text-xs text-slate-400 uppercase text-center font-bold">RIR</label>
                                <button 
                                    onClick={() => openNumpad(currentSet, "rir")}
                                    className={`h-20 bg-slate-950 border-2 rounded-xl text-2xl font-bold transition-all ${activeSetId === currentSet.id && activeField === "rir" ? "border-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.3)]" : "border-slate-800 text-slate-300"}`}
                                >
                                    {currentSet.rir ?? <span className="text-slate-700">-</span>}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Spacer a numpad miatt */}
                <div className="h-64"></div>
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

        <NumpadDrawer 
            isOpen={numpadOpen} 
            onClose={() => setNumpadOpen(false)} 
            value={
                activeSetId !== null && activeField && detail
                  ? detail.sets.find(s => s.id === activeSetId)?.[activeField] ?? ""
                  : ""
            }
            onChange={(val) => {
                if (activeSetId !== null && activeField && detail) {
                    const set = detail.sets.find(s => s.id === activeSetId);
                    if (set) handleUpdateSetLocal(set, activeField, val);
                }
            }}
            onNext={handleNumpadNext}
            onPrev={handleNumpadPrev}
        />

      </div>
    </AppShell>
  );
}
