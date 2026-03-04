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
  const [viewSetIndex, setViewSetIndex] = useState(0); // Melyik szett látható éppen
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

  // Pipa gomb logikája (Kész / Új szett)
  async function handleNumpadConfirm() {
    if (activeSetId === null || !activeField || !detail) return;

    const currentGroup = groupedSets[currentExerciseIndex];
    const currentSetIndex = currentGroup.sets.findIndex(s => s.id === activeSetId);
    
    // Validáció: csak akkor engedjük tovább, ha minden mező ki van töltve
    const currentSet = currentGroup.sets[currentSetIndex];
    if (currentSet.weight === null || currentSet.reps === null || currentSet.rir === null) return;

    await saveCurrentExerciseSets();

    // --- SZUPERSZETT LOGIKA ---
    if (currentSet.superset_group_id) {
        // Megkeressük az összes gyakorlatot ebben a szuperszettben
        const supersetGroups = groupedSets.filter(g => 
            g.sets.some(s => s.superset_group_id === currentSet.superset_group_id)
        );
        
        // Megkeressük a jelenlegi gyakorlat indexét a szuperszetten belül
        const currentGroupInSupersetIndex = supersetGroups.findIndex(g => g.sets[0].exercise_id === currentSet.exercise_id);
        
        // Ha van következő gyakorlat a szuperszettben
        if (currentGroupInSupersetIndex < supersetGroups.length - 1) {
            const nextGroup = supersetGroups[currentGroupInSupersetIndex + 1];
            // Megnézzük, van-e már megfelelő sorszámú szettje (set_index)
            const targetSetIndex = currentSet.set_index;
            let nextSet = nextGroup.sets.find(s => s.set_index === targetSetIndex);

            if (!nextSet) {
                // Ha nincs, létrehozzuk
                nextSet = await handleAddSet(nextGroup.sets[0].exercise_id);
            }

            if (nextSet) {
                // Átugrunk a következő gyakorlatra
                const nextExerciseGlobalIndex = groupedSets.findIndex(g => g.sets[0].exercise_id === nextGroup.sets[0].exercise_id);
                setCurrentExerciseIndex(nextExerciseGlobalIndex);
                // A viewSetIndex-et beállítjuk az új szett indexére a csoporton belül
                const newSetIndexInGroup = nextGroup.sets.findIndex(s => s.id === nextSet!.id);
                // Ha újat hoztunk létre, az az utolsó lesz, ha már volt, akkor megkeressük
                setViewSetIndex(newSetIndexInGroup !== -1 ? newSetIndexInGroup : nextGroup.sets.length); 
                
                setActiveSetId(nextSet.id);
                setActiveField("weight");
                return;
            }
        } else {
            // Ha a szuperszett végére értünk, visszaugrunk az elejére, de a KÖVETKEZŐ szettre
            const firstGroup = supersetGroups[0];
            // Itt a logika ugyanaz, mint a normál "következő szett" hozzáadásnál, csak a szuperszett első tagjára
            // De mivel visszaugrunk, először oda kell navigálnunk
             const firstExerciseGlobalIndex = groupedSets.findIndex(g => g.sets[0].exercise_id === firstGroup.sets[0].exercise_id);
             setCurrentExerciseIndex(firstExerciseGlobalIndex);
             // És hagyjuk, hogy a lenti "normál" logika adjon hozzá új szettet az első gyakorlathoz
             // (vagy ugorjon a következőre, ha már van)
        }
    }

    // --- NORMÁL LOGIKA (vagy szuperszett új kör) ---
    // Ha van következő szett ebben a gyakorlatban, ugorjunk rá
    if (currentSetIndex < currentGroup.sets.length - 1) {
        setNumpadOpen(false); // Vagy ugorhatnánk a következőre: openNumpad(currentGroup.sets[currentSetIndex + 1], "weight");
    } else {
        // Ha nincs, adjunk hozzá újat
        const newSet = await handleAddSet(currentGroup.sets[0].exercise_id);
        if (newSet) {
            setActiveSetId(newSet.id);
            setActiveField("weight");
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
    <div className="bg-slate-950 text-white h-dvh flex flex-col">
      <div className="flex flex-col flex-1 max-w-lg mx-auto w-full relative">
        
        {/* --- TOP BAR (Műszerfal) --- */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900/90 border-b border-slate-800 backdrop-blur-md sticky top-0 z-20 pt-[calc(env(safe-area-inset-top)+12px)]">
            {/* Balra: Lista */}
            <button 
                onClick={() => setShowOverview(!showOverview)}
                className="text-slate-400 hover:text-white transition-colors"
            >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                </svg>
            </button>

            {/* Középen: Progress */}
            <span className="text-xs font-bold text-slate-400 tracking-wide flex flex-col items-center leading-tight">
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
                className="text-emerald-500 hover:text-emerald-400 transition-colors"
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
                <h3 className="text-lg font-bold text-white mb-4">Edzés áttekintése</h3>
                <div className="space-y-2">
                    {groupedSets.map((group, idx) => (
                        <button 
                            key={idx} 
                            onClick={() => { 
                                setCurrentExerciseIndex(idx); 
                                setViewSetIndex(0); 
                                setShowOverview(false); 
                            }}
                            className={`w-full text-left p-4 rounded-xl border transition-all ${idx === currentExerciseIndex ? "bg-emerald-900/20 border-emerald-500/50 text-emerald-400" : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"}`}
                        >
                            <div className="flex justify-between items-center">
                                <span className="font-semibold">{group.name}</span>
                                <span className="text-xs text-slate-500">{group.sets.length} szett</span>
                            </div>
                        </button>
                    ))}
                </div>

                {/* Új gyakorlat hozzáadása az áttekintőben */}
                <div className="pt-6 border-t border-slate-800 mt-4">
                    <label className="text-xs text-slate-500 uppercase font-bold mb-2 block">Új gyakorlat hozzáadása</label>
                    <div className="flex gap-2">
                        <select 
                            className="flex-1 bg-slate-900 border border-slate-800 text-slate-300 rounded-lg px-3 py-3 text-sm outline-none focus:border-emerald-500 transition-colors"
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
                            className="bg-emerald-600 text-white px-4 rounded-lg font-bold disabled:opacity-50"
                        >
                            +
                        </button>
                    </div>
                </div>
            </div>
        ) : (
            // FÓKUSZ NÉZET
            !currentGroup ? (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-500 space-y-4">
                    <p>Még nincsenek gyakorlatok ebben az edzésben.</p>
                    <button onClick={() => setShowOverview(true)} className="text-emerald-500 underline">Gyakorlat hozzáadása</button>
                </div>
            ) : (
                <div className="flex-1 flex flex-col gap-4 overflow-y-auto pb-20 px-1">
                    
                    {/* --- GYAKORLAT NAVIGÁTOR --- */}
                    <div className="flex items-center justify-between py-2 px-2">
                        <button 
                            onClick={prevExercise} 
                            disabled={currentExerciseIndex === 0}
                            className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center text-slate-200 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-6 h-6">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                            </svg>
                        </button>

                        <h2 className="text-xl sm:text-2xl font-black text-white text-center leading-tight px-2">
                            {currentGroup.name}
                        </h2>

                        <button 
                            onClick={nextExercise} 
                            disabled={currentExerciseIndex >= groupedSets.length - 1}
                            className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center text-slate-200 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-6 h-6">
                              <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                            </svg>
                        </button>
                    </div>

                    {/* History */}
                    <div className="text-center -mt-2">
                         {history[currentGroup.sets[0].exercise_id] ? (
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/50 border border-slate-800/50 text-xs text-slate-400">
                                <span className="text-emerald-500/80 font-bold uppercase text-[10px]">Last:</span>
                                {history[currentGroup.sets[0].exercise_id].map((hSet, i) => (
                                    <span key={i} className="font-mono text-slate-300">
                                        {hSet.weight}x{hSet.reps}
                                    </span>
                                ))}
                            </div>
                        ) : (
                            <span className="text-xs text-slate-600 italic">Első alkalom</span>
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
                                        openNumpad(set, "weight");
                                    }}
                                    className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold transition-all duration-300 ${
                                        isCurrent 
                                            ? "bg-emerald-500 text-slate-950 scale-110 ring-4 ring-emerald-500/20 z-10" 
                                            : isCompleted 
                                                ? "bg-slate-800 text-emerald-500 border border-emerald-500/30" 
                                                : "bg-slate-900 text-slate-600 border border-slate-800"
                                    }`}
                                >
                                    {idx + 1}
                                </button>
                            );
                        })}
                        {/* + Gomb a végére */}
                        
                    </div>

                    {/* Egyetlen Aktív Szett Kártya */}
                    {currentSet && (
                        <div 
                            key={currentSet.id}
                            className={`flex flex-col gap-6 bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-2xl touch-pan-y animate-in fade-in duration-300 ${slideDirection === "right" ? "slide-in-from-right-12" : "slide-in-from-left-12"}`}
                            onTouchStart={onTouchStart}
                            onTouchMove={onTouchMove}
                            onTouchEnd={onTouchEnd}
                        >
                            <div className="flex justify-between items-center border-b border-slate-800/50 pb-4">
                                <span className="text-sm font-bold text-slate-500 uppercase tracking-widest">Szett</span>
                                <span className="text-4xl font-black text-white font-mono tabular-nums">#{viewSetIndex + 1}</span>
                            </div>
                            
                            <div className="grid grid-cols-3 gap-4">
                                <div className="flex flex-col gap-2">
                                    <label className="text-[10px] text-slate-400 uppercase text-center font-bold tracking-wider">Súly</label>
                                    <button 
                                        onClick={() => openNumpad(currentSet, "weight")}
                                        className={`h-24 bg-slate-950 border-2 rounded-2xl text-3xl font-bold transition-all flex flex-col items-center justify-center ${activeSetId === currentSet.id && activeField === "weight" ? "border-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.2)]" : "border-slate-800 text-slate-300"}`}
                                    >
                                    <span>{currentSet.weight !== null ? currentSet.weight.toString().replace(".", ",") : <span className="text-slate-700">-</span>}</span>
                                        {currentSet.weight !== null && <span className="text-xs font-normal text-slate-500 mt-1">kg</span>}
                                    </button>
                                </div>
                                <div className="flex flex-col gap-2">
                                    <label className="text-[10px] text-slate-400 uppercase text-center font-bold tracking-wider">Ism.</label>
                                    <button 
                                        onClick={() => openNumpad(currentSet, "reps")}
                                        className={`h-24 bg-slate-950 border-2 rounded-2xl text-3xl font-bold transition-all ${activeSetId === currentSet.id && activeField === "reps" ? "border-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.2)]" : "border-slate-800 text-slate-300"}`}
                                    >
                                        {currentSet.reps ?? <span className="text-slate-700">-</span>}
                                    </button>
                                </div>
                                <div className="flex flex-col gap-2">
                                    <label className="text-[10px] text-slate-400 uppercase text-center font-bold tracking-wider">RIR</label>
                                    <button 
                                        onClick={() => openNumpad(currentSet, "rir")}
                                        className={`h-24 bg-slate-950 border-2 rounded-2xl text-3xl font-bold transition-all ${activeSetId === currentSet.id && activeField === "rir" ? "border-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.2)]" : "border-slate-800 text-slate-300"}`}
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
