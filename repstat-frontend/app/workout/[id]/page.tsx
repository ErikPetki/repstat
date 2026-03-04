"use client";

import { useState, useEffect, useMemo, TouchEvent } from "react";
import { useRouter, useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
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
  superset_group_id: number | null;
  notes: string | null;
}

interface WorkoutSessionDetail {
  session: {
    id: number;
    session_date: string;
    notes: string | null;
    plan_name?: string | null;
    day_name?: string | null;
  };
  sets: WorkoutSet[];
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
}

// --- Komponens ---

export default function ActiveWorkoutPage() {
  const params = useParams<{ id: string }>();
  const sessionId = Number(params.id);
  const router = useRouter();

  const [detail, setDetail] = useState<WorkoutSessionDetail | null>(null);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [history, setHistory] = useState<Record<number, WorkoutSet[]>>({}); // exercise_id -> sets
  const [currentExerciseIndex, setCurrentExerciseIndex] = useState(0); // Fókusz módhoz
  const [loading, setLoading] = useState(true);
  const [addingSet, setAddingSet] = useState(false);
  const [showOverview, setShowOverview] = useState(false); // Áttekintő nézet állapota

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
      if (isNaN(sessionId)) return;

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

  // Validáció: Pipa gomb engedélyezése
  const isConfirmDisabled = useMemo(() => {
    if (activeSetId === null || !detail) return false;
    const currentGroup = groupedSets[currentExerciseIndex];
    if (!currentGroup) return false;

    const currentSetIndex = currentGroup.sets.findIndex(s => s.id === activeSetId);
    if (currentSetIndex === -1) return false;

    // Ellenőrizzük a kitöltöttséget minden esetben (nem csak az utolsó szettnél)
    const set = currentGroup.sets[currentSetIndex];
    return set.weight === null || set.reps === null || set.rir === null;
  }, [activeSetId, detail, groupedSets, currentExerciseIndex]);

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
      nextExercise();
    }
    if (isRightSwipe) {
      prevExercise();
    }
  };

  // --- Műveletek ---

  async function handleAddSet(exerciseId: number): Promise<WorkoutSet | undefined> {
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
          weight: null,
          reps: null,
          rir: null,
        },
      });

      // Ha nincs előző szett (új gyakorlat), keressük meg a nevét a listából
      let exerciseName = lastSet?.exercise_name;
      if (!exerciseName) {
        const exercise = allExercises.find(e => e.id === exerciseId);
        exerciseName = exercise?.name || "Gyakorlat";
      }

      // UI frissítése
      setDetail((prev) => prev ? { ...prev, sets: [...prev.sets, { ...newSet, exercise_name: exerciseName }] } : null);
      
      return newSet; // Visszaadjuk az új szettet a láncoláshoz
    } catch (err) {
      console.error(err);
      alert("Nem sikerült hozzáadni a szettet.");
      return undefined;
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

  // Numpad Confirm: Mező váltás (Weight -> Reps -> RIR -> Close)
  async function handleNumpadConfirm() {
    if (activeSetId === null || !activeField || !detail) return;

    if (activeField === "weight") {
      setActiveField("reps");
      return;
    }
    if (activeField === "reps") {
      setActiveField("rir");
      return;
    }

    // Ha RIR-nél vagyunk, bezárjuk és mentünk
    setNumpadOpen(false);
    await saveCurrentExerciseSets();
  }

  // Sor végi Pipa gomb: Mentés és ugrás a következőre
  async function handleRowCheck(set: WorkoutSet) {
    await saveCurrentExerciseSets();

    const currentGroup = groupedSets[currentExerciseIndex];
    const idx = currentGroup.sets.findIndex(s => s.id === set.id);

    // Ha van következő szett, ugorjunk rá
    if (idx < currentGroup.sets.length - 1) {
      const nextSet = currentGroup.sets[idx + 1];
      openNumpad(nextSet, "weight");
    } else {
      // Ha nincs, adjunk hozzá újat
      const newSet = await handleAddSet(currentGroup.sets[0].exercise_id);
      if (newSet) {
        openNumpad(newSet, "weight");
      }
    }
  }

  // Csak a helyi state-et frissíti, nem küld kérést
  function handleUpdateSetLocal(set: WorkoutSet, field: keyof WorkoutSet, value: string | number) {
    // Biztosítjuk, hogy a vesszőt pontként kezeljük a számkonverziónál
    const normalizedValue = typeof value === "string" ? value.replace(",", ".") : value;
    const numValue = normalizedValue === "" ? null : Number(normalizedValue);

    const updatedSet = { ...set, [field]: numValue };
    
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
        router.push("/history");
    }
  }

  // Navigáció a gyakorlatok között
  async function nextExercise() {
    if (currentExerciseIndex < groupedSets.length - 1) {
      await saveCurrentExerciseSets(); // Automatikus mentés lapozáskor
      setSlideDirection("right");
      setCurrentExerciseIndex(prev => prev + 1);
      setActiveSetId(null); // Reseteljük a fókuszt
    }
  }

  async function prevExercise() {
    if (currentExerciseIndex > 0) {
      await saveCurrentExerciseSets(); // Automatikus mentés lapozáskor
      setSlideDirection("left");
      setCurrentExerciseIndex(prev => prev - 1);
      setActiveSetId(null); // Reseteljük a fókuszt
    }
  }

  if (loading) return <div className="p-8 text-center text-slate-400">Edzés betöltése...</div>;

  const currentGroup = groupedSets[currentExerciseIndex];

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white h-dvh flex flex-col">
      <div className="flex flex-col flex-1 max-w-full mx-auto w-full relative">
        
        {/* --- TOP BAR (Műszerfal) --- */}
        <div className="flex items-center justify-between px-4 py-3 bg-white/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 backdrop-blur-md sticky top-0 z-20 pt-[calc(env(safe-area-inset-top)+12px)]">
            {/* Balra: Lista */}
            <button 
                onClick={() => setShowOverview(!showOverview)}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                </svg>
            </button>

            {/* Középen: Progress */}
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-wide flex flex-col items-center leading-tight">
                <span className="text-emerald-500 uppercase text-[10px]">
                  {detail?.session.plan_name
                    ? `${detail.session.plan_name}${detail.session.day_name ? ` - ${detail.session.day_name}` : ""}`
                    : "Szabad edzés"}
                </span>
                <span className="font-mono">
                  {groupedSets.length > 0 ? `${currentExerciseIndex + 1} / ${groupedSets.length}` : ""}
                </span>
            </span>

            {/* Jobbra: Befejezés */}
            <button 
                onClick={finishWorkout}
                className="text-emerald-600 dark:text-emerald-500 hover:text-emerald-500 dark:hover:text-emerald-400 transition-colors"
            >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-7 h-7">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
            </button>
        </div>

        {/* --- TARTALOM --- */}
        {showOverview ? (
            // ÁTTEKINTŐ NÉZET
            <div className="flex-1 overflow-y-auto p-4 space-y-4 animate-in fade-in slide-in-from-left-4 duration-200">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Edzés áttekintése</h3>
                <div className="space-y-2">
                    {groupedSets.map((group, idx) => (
                        <button 
                            key={idx} 
                            onClick={() => { 
                                setCurrentExerciseIndex(idx); 
                                setShowOverview(false); 
                            }}
                            className={`w-full text-left p-4 rounded-xl border transition-all ${idx === currentExerciseIndex ? "bg-emerald-100 dark:bg-emerald-900/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-400" : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
                        >
                            <div className="flex justify-between items-center">
                                <span className="font-semibold">{group.name}</span>
                                <span className="text-xs text-slate-500">{group.sets.length} szett</span>
                            </div>
                        </button>
                    ))}
                </div>

                {/* Új gyakorlat hozzáadása az áttekintőben */}
                <div className="pt-6 border-t border-slate-200 dark:border-slate-800 mt-4">
                    <label className="text-xs text-slate-500 uppercase font-bold mb-2 block">Új gyakorlat hozzáadása</label>
                    <div className="flex gap-2">
                        <select 
                            className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-300 rounded-lg px-3 py-3 text-sm outline-none focus:border-emerald-500 transition-colors"
                            value={selectedNewExerciseId}
                            onChange={(e) => setSelectedNewExerciseId(e.target.value === "" ? "" : Number(e.target.value))}
                        >
                            <option value="">Válassz gyakorlatot...</option>
                            {allExercises.map(ex => (
                                <option key={ex.id} value={ex.id}>{ex.name}</option>
                            ))}
                        </select>
                        <button 
                            onClick={() => { handleAddNewExercise(); setShowOverview(false); }}
                            disabled={!selectedNewExerciseId || addingSet}
                            className="bg-emerald-600 text-white px-4 rounded-lg font-bold disabled:opacity-50 hover:bg-emerald-500"
                        >
                            +
                        </button>
                    </div>
                </div>
            </div>
        ) : (
            // LOGBOOK NÉZET (Listás)
            !currentGroup ? (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-500 space-y-4">
                    <p>Még nincsenek gyakorlatok ebben az edzésben.</p>
                    <button onClick={() => setShowOverview(true)} className="text-emerald-500 underline">Gyakorlat hozzáadása</button>
                </div>
            ) : (
                <div 
                    className="flex-1 flex flex-col overflow-y-auto pb-20"
                    onTouchStart={onTouchStart}
                    onTouchMove={onTouchMove}
                    onTouchEnd={onTouchEnd}
                >
                    
                    {/* --- GYAKORLAT NAVIGÁTOR --- */}
                    <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 sticky top-0 z-10 backdrop-blur-sm">
                        <button 
                            onClick={prevExercise} 
                            disabled={currentExerciseIndex === 0}
                            className="p-2 rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 transition-colors"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-6 h-6">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                            </svg>
                        </button>

                        <h2 className="text-xl font-bold text-slate-900 dark:text-white text-center leading-tight px-2">
                            {currentGroup.name}
                        </h2>

                        <button 
                            onClick={nextExercise} 
                            disabled={currentExerciseIndex >= groupedSets.length - 1}
                            className="p-2 rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 transition-colors"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-6 h-6">
                              <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                            </svg>
                        </button>
                    </div>

                    {/* --- SZETTEK LISTÁJA --- */}
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                        {/* Fejléc sor */}
                        <div className="grid grid-cols-[3rem_1fr_1fr_1fr_3rem] gap-2 px-4 py-2 text-[10px] uppercase font-bold text-slate-500 tracking-wider text-center">
                            <div>Szett</div>
                            <div>Súly</div>
                            <div>Ism.</div>
                            <div>RIR</div>
                            <div>Kész</div>
                        </div>

                        {currentGroup.sets.map((set, idx) => {
                            const isCompleted = set.weight !== null && set.reps !== null;
                            const isActive = activeSetId === set.id;
                            const prevSet = history[set.exercise_id]?.[idx];
                            
                            return (
                                <div 
                                    key={set.id} 
                                    className={`grid grid-cols-[3rem_1fr_1fr_1fr_3rem] gap-2 px-4 py-3 items-center transition-colors ${isActive ? 'bg-slate-100 dark:bg-slate-900' : ''}`}
                                >
                                    {/* Sorszám + History */}
                                    <div className="flex flex-col items-center justify-center">
                                        <span className={`text-lg font-bold font-mono ${isCompleted ? 'text-emerald-600 dark:text-emerald-500' : 'text-slate-400'}`}>
                                            {idx + 1}
                                        </span>
                                        {prevSet && (
                                            <span className="text-[10px] text-slate-600 whitespace-nowrap">
                                                {prevSet.weight}x{prevSet.reps}
                                            </span>
                                        )}
                                    </div>

                                    {/* Súly */}
                                    <button
                                        onClick={() => openNumpad(set, "weight")}
                                        className={`h-12 rounded-lg font-bold text-xl flex items-center justify-center transition-all ${
                                            set.weight !== null ? 'text-slate-900 dark:text-white bg-slate-200 dark:bg-slate-800' : 'text-slate-400 dark:text-slate-600 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
                                        } ${isActive && activeField === 'weight' ? 'ring-2 ring-emerald-500 bg-slate-200 dark:bg-slate-800' : ''}`}
                                    >
                                        {set.weight !== null ? set.weight : '-'}
                                    </button>

                                    {/* Ismétlés */}
                                    <button
                                        onClick={() => openNumpad(set, "reps")}
                                        className={`h-12 rounded-lg font-bold text-xl flex items-center justify-center transition-all ${
                                            set.reps !== null ? 'text-slate-900 dark:text-white bg-slate-200 dark:bg-slate-800' : 'text-slate-400 dark:text-slate-600 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
                                        } ${isActive && activeField === 'reps' ? 'ring-2 ring-emerald-500 bg-slate-200 dark:bg-slate-800' : ''}`}
                                    >
                                        {set.reps !== null ? set.reps : '-'}
                                    </button>

                                    {/* RIR */}
                                    <button
                                        onClick={() => openNumpad(set, "rir")}
                                        className={`h-12 rounded-lg font-bold text-xl flex items-center justify-center transition-all ${
                                            set.rir !== null ? 'text-slate-900 dark:text-white bg-slate-200 dark:bg-slate-800' : 'text-slate-400 dark:text-slate-600 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
                                        } ${isActive && activeField === 'rir' ? 'ring-2 ring-emerald-500 bg-slate-200 dark:bg-slate-800' : ''}`}
                                    >
                                        {set.rir !== null ? set.rir : '-'}
                                    </button>

                                    {/* Pipa / Kész */}
                                    <div className="flex justify-center">
                                        <button 
                                            onClick={() => handleRowCheck(set)}
                                            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all active:scale-90 ${isCompleted ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-900 shadow-lg shadow-emerald-900/20' : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 hover:bg-slate-300 dark:hover:bg-slate-700'}`}
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-5 h-5">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                                            </svg>
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Új szett gomb */}
                    <div className="p-4">
                        <button 
                            onClick={() => handleAddSet(currentGroup.sets[0].exercise_id)}
                            className="w-full py-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-500 hover:border-emerald-500/50 hover:bg-slate-50 dark:hover:bg-slate-900 transition-all flex items-center justify-center gap-2 text-sm font-semibold"
                        >
                            + Szett hozzáadása
                        </button>
                    </div>

                    <div className="h-64"></div> {/* Spacer */}
                </div>
            )
        )}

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
            onConfirm={handleNumpadConfirm}
            confirmDisabled={isConfirmDisabled}
        />

      </div>
    </div>
  );
}
