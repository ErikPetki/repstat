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
  const [showQuickMenu, setShowQuickMenu] = useState(false);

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

  async function handleQuickNavigate(path: string) {
    const ok = confirm("Kilépsz az aktív edzésből? Előtte mentjük a jelenlegi gyakorlatot.");
    if (!ok) return;
    await saveCurrentExerciseSets();
    router.push(path);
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

  if (loading) return <div className="p-8 text-center app-muted">Edzés betöltése...</div>;

  const currentGroup = groupedSets[currentExerciseIndex];

  return (
    <div className="bg-[var(--background)] text-[var(--foreground)] h-dvh flex flex-col">
      <div className="flex flex-col flex-1 max-w-full mx-auto w-full relative min-h-0">
        
        {/* --- TOP BAR (Műszerfal) --- */}
        <div className="relative flex items-center justify-between px-4 py-3 border-b border-[var(--border)] bg-[var(--surface)]/88 backdrop-blur-md sticky top-0 z-20 pt-[calc(env(safe-area-inset-top)+12px)]">
            {/* Balra: Lista */}
            <div className="flex items-center gap-1.5">
              <button 
                  onClick={() => setShowOverview(!showOverview)}
                  className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-[var(--border)] app-muted hover:text-[var(--foreground)] hover:border-[var(--accent)]/50 transition-colors"
                  title="Gyakorlatok"
              >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                  </svg>
              </button>
              <button
                onClick={() => setShowQuickMenu((prev) => !prev)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-[var(--border)] app-muted hover:text-[var(--foreground)] hover:border-[var(--accent)]/50 transition-colors"
                title="App menü"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                  <path d="M12 7a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM12 13.5A1.5 1.5 0 1 0 12 10.5a1.5 1.5 0 0 0 0 3ZM12 20a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
                </svg>
              </button>
            </div>

            {/* Középen: Progress */}
            <span className="text-xs font-bold app-muted tracking-wide flex flex-col items-center leading-tight">
                <span className="text-[var(--accent)] uppercase text-[10px]">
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
                className="text-[var(--accent)] hover:text-[var(--accent-strong)] transition-colors"
            >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-7 h-7">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
            </button>

            {showQuickMenu && (
              <div className="absolute left-4 top-[calc(100%+8px)] z-30 w-48 rounded-lg border border-[var(--border)] bg-[var(--background)]/95 backdrop-blur p-1 shadow-lg shadow-black/10">
                <button onClick={() => { setShowQuickMenu(false); void handleQuickNavigate("/dashboard"); }} className="w-full text-left px-3 py-2 rounded-md text-sm text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]">Dashboard</button>
                <button onClick={() => { setShowQuickMenu(false); void handleQuickNavigate("/workout"); }} className="w-full text-left px-3 py-2 rounded-md text-sm text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]">Edzés választó</button>
                <button onClick={() => { setShowQuickMenu(false); void handleQuickNavigate("/planner"); }} className="w-full text-left px-3 py-2 rounded-md text-sm text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]">Tervező</button>
                <button onClick={() => { setShowQuickMenu(false); void handleQuickNavigate("/history"); }} className="w-full text-left px-3 py-2 rounded-md text-sm text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]">History</button>
              </div>
            )}
        </div>

        {groupedSets.length > 0 && (
          <div className="border-b border-[var(--border)] bg-[var(--background)]/88 backdrop-blur-sm px-3 py-2 overflow-x-auto">
            <div className="flex items-center gap-2 min-w-max">
              {groupedSets.map((group, idx) => (
                <button
                  key={`${group.name}-${idx}`}
                  onClick={() => setCurrentExerciseIndex(idx)}
                  className={`h-8 px-3 rounded-full border text-xs font-semibold transition-colors ${
                    idx === currentExerciseIndex
                      ? "border-[var(--accent)]/50 text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)]"
                      : "border-[var(--border)] text-[var(--foreground)] hover:border-[var(--accent)]/40 hover:text-[var(--accent)]"
                  }`}
                >
                  {idx + 1}. {group.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* --- TARTALOM --- */}
        {!currentGroup ? (
          <div className="flex-1 flex flex-col items-center justify-center app-muted space-y-4">
            <p>Még nincsenek gyakorlatok ebben az edzésben.</p>
            <button onClick={() => setShowOverview(true)} className="text-[var(--accent)] underline">Gyakorlat hozzáadása</button>
          </div>
        ) : (
            <div 
                className={`flex-1 flex flex-col overflow-y-auto pb-20 transition-[padding] duration-200 ${showOverview ? "md:pr-[22rem]" : ""}`}
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
            >
                    
                    {/* --- GYAKORLAT NAVIGÁTOR --- */}
                    <div className="flex items-center justify-between p-4 border-b border-[var(--border)] bg-[var(--surface)]/65 sticky top-0 z-10 backdrop-blur-sm">
                        <button 
                            onClick={prevExercise} 
                            disabled={currentExerciseIndex === 0}
                            className="p-2 rounded-full app-muted hover:text-[var(--foreground)] disabled:opacity-30 transition-colors"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-6 h-6">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                            </svg>
                        </button>

                        <h2 className="text-xl font-bold text-[var(--foreground)] text-center leading-tight px-2">
                            {currentGroup.name}
                        </h2>

                        <button 
                            onClick={nextExercise} 
                            disabled={currentExerciseIndex >= groupedSets.length - 1}
                            className="p-2 rounded-full app-muted hover:text-[var(--foreground)] disabled:opacity-30 transition-colors"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-6 h-6">
                              <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                            </svg>
                        </button>
                    </div>

                    {/* --- SZETTEK LISTÁJA --- */}
                    <div className="divide-y divide-[var(--border)]">
                        {/* Fejléc sor */}
                        <div className="grid grid-cols-[3rem_1fr_1fr_1fr_3rem] gap-2 px-4 py-2 text-[10px] uppercase font-bold app-muted tracking-wider text-center">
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
                                    className={`grid grid-cols-[3rem_1fr_1fr_1fr_3rem] gap-2 px-4 py-3 items-center transition-colors ${isActive ? 'bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]' : ''}`}
                                >
                                    {/* Sorszám + History */}
                                    <div className="flex flex-col items-center justify-center">
                                        <span className={`text-lg font-bold font-mono ${isCompleted ? 'text-[var(--accent)]' : 'app-muted'}`}>
                                            {idx + 1}
                                        </span>
                                        {prevSet && (
                                            <span className="text-[10px] app-muted whitespace-nowrap">
                                                {prevSet.weight}x{prevSet.reps}
                                            </span>
                                        )}
                                    </div>

                                    {/* Súly */}
                                    <button
                                        onClick={() => openNumpad(set, "weight")}
                                        className={`h-12 rounded-lg font-bold text-xl flex items-center justify-center transition-all border ${
                                            set.weight !== null ? 'text-[var(--foreground)] border-[var(--border)] bg-[color:color-mix(in_oklab,var(--surface)_90%,transparent)]' : 'app-muted border-[var(--border)] bg-transparent'
                                        } ${isActive && activeField === 'weight' ? 'ring-2 ring-[var(--accent)]' : ''}`}
                                    >
                                        {set.weight !== null ? set.weight : '-'}
                                    </button>

                                    {/* Ismétlés */}
                                    <button
                                        onClick={() => openNumpad(set, "reps")}
                                        className={`h-12 rounded-lg font-bold text-xl flex items-center justify-center transition-all border ${
                                            set.reps !== null ? 'text-[var(--foreground)] border-[var(--border)] bg-[color:color-mix(in_oklab,var(--surface)_90%,transparent)]' : 'app-muted border-[var(--border)] bg-transparent'
                                        } ${isActive && activeField === 'reps' ? 'ring-2 ring-[var(--accent)]' : ''}`}
                                    >
                                        {set.reps !== null ? set.reps : '-'}
                                    </button>

                                    {/* RIR */}
                                    <button
                                        onClick={() => openNumpad(set, "rir")}
                                        className={`h-12 rounded-lg font-bold text-xl flex items-center justify-center transition-all border ${
                                            set.rir !== null ? 'text-[var(--foreground)] border-[var(--border)] bg-[color:color-mix(in_oklab,var(--surface)_90%,transparent)]' : 'app-muted border-[var(--border)] bg-transparent'
                                        } ${isActive && activeField === 'rir' ? 'ring-2 ring-[var(--accent)]' : ''}`}
                                    >
                                        {set.rir !== null ? set.rir : '-'}
                                    </button>

                                    {/* Pipa / Kész */}
                                    <div className="flex justify-center">
                                        <button 
                                            onClick={() => handleRowCheck(set)}
                                            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all active:scale-90 border ${isCompleted ? 'border-[var(--accent)] text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)]' : 'border-[var(--border)] app-muted hover:text-[var(--foreground)]'}`}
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
                            className="w-full py-3 rounded-xl border border-dashed border-[var(--border)] app-muted hover:text-[var(--accent)] hover:border-[var(--accent)]/50 transition-all flex items-center justify-center gap-2 text-sm font-semibold"
                        >
                            + Szett hozzáadása
                        </button>
                    </div>

                    <div className="h-64"></div> {/* Spacer */}
            </div>
        )}

        {showOverview && (
          <div className="pointer-events-none absolute inset-0 z-30">
            <div className="pointer-events-auto absolute inset-x-0 bottom-0 max-h-[58dvh] overflow-y-auto rounded-t-2xl border-t border-[var(--border)] bg-[var(--background)]/96 backdrop-blur-xl p-4 space-y-4 animate-in slide-in-from-bottom duration-200 md:inset-y-0 md:right-0 md:left-auto md:w-[22rem] md:max-h-none md:rounded-none md:border-t-0 md:border-l">
              <div className="mx-auto h-1.5 w-14 rounded-full bg-[var(--border)] md:hidden" />
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[var(--foreground)]">Edzés áttekintése</h3>
                <button onClick={() => setShowOverview(false)} className="app-muted hover:text-[var(--foreground)] text-sm">Bezárás</button>
              </div>
              <div className="space-y-2">
                {groupedSets.map((group, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setCurrentExerciseIndex(idx);
                      setShowOverview(false);
                    }}
                    className={`w-full text-left p-4 rounded-xl border transition-all ${idx === currentExerciseIndex ? "border-[var(--accent)]/50 text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)]" : "border-[var(--border)] text-[var(--foreground)] hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)]"}`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-semibold">{group.name}</span>
                      <span className="text-xs app-muted">{group.sets.length} szett</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="pt-4 border-t border-[var(--border)]">
                <label className="text-xs app-muted uppercase font-bold mb-2 block">Új gyakorlat hozzáadása</label>
                <div className="flex gap-2">
                  <select
                    className="flex-1 app-input text-sm"
                    value={selectedNewExerciseId}
                    onChange={(e) => setSelectedNewExerciseId(e.target.value === "" ? "" : Number(e.target.value))}
                  >
                    <option value="">Válassz gyakorlatot...</option>
                    {allExercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>{ex.name}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => { void handleAddNewExercise(); setShowOverview(false); }}
                    disabled={!selectedNewExerciseId || addingSet}
                    className="app-btn-primary px-4 rounded-lg font-bold disabled:opacity-50"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>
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
