"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";

interface WorkoutPlan {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
}

interface PlanDay {
  id: number;
  plan_id: number;
  name: string;
  order_index: number;
}

interface PlanExercise {
  id: number;
  day_id: number;
  exercise_id: number;
  order_index: number;
  target_sets: number | null;
  target_reps: number | null;
  notes: string | null;
  superset_group_id: number | null;
}

interface PlanDayWithExercises extends PlanDay {
  exercises: PlanExercise[];
}

interface WorkoutPlanDetail extends WorkoutPlan {
  days: PlanDayWithExercises[];
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
}

interface MuscleGroup {
  id: number;
  name: string;
}

export default function PlannerPage() {
  const router = useRouter();

  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [selectedPlanDetail, setSelectedPlanDetail] =
    useState<WorkoutPlanDetail | null>(null);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);

  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanDescription, setNewPlanDescription] = useState("");
  const [newDayName, setNewDayName] = useState("");
  const [newExerciseByDay, setNewExerciseByDay] = useState<Record<number, number | "">>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeDayId, setActiveDayId] = useState<number | null>(null);
  const [addingExerciseDayId, setAddingExerciseDayId] = useState<number | null>(null);
  const [isAddingDay, setIsAddingDay] = useState(false);
  const [selectedPlanExerciseIds, setSelectedPlanExerciseIds] = useState<number[]>([]);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);

  const muscleGroupsById = useMemo(
    () => new Map(muscleGroups.map((mg) => [mg.id, mg.name])),
    [muscleGroups]
  );

  useEffect(() => {
    if (selectedPlanExerciseIds.length > 0 && menuAnchor) {
      const rect = menuAnchor.getBoundingClientRect();
      setMenuPosition({
        top: rect.top - 55, // Position above the element
        left: rect.left + rect.width / 2,
      });
    } else {
      setMenuPosition(null);
    }
  }, [selectedPlanExerciseIds, menuAnchor]);

  useEffect(() => {
    async function loadBaseData() {
      try {
        setLoading(true);
        setError(null);

        const [plansData, exercisesData, muscleGroupsData] = await Promise.all([
          apiFetch<WorkoutPlan[]>("/planner/plans", { auth: true }),
          apiFetch<Exercise[]>("/exercises", { auth: true }),
          apiFetch<MuscleGroup[]>("/exercises/muscle-groups", { auth: true }),
        ]);

        setPlans(plansData);
        setAllExercises(exercisesData);
        setMuscleGroups(muscleGroupsData);
        if (plansData.length > 0) {
          setSelectedPlanId(plansData[0].id);
        }
      } catch (loadError) {
        console.error(loadError);
        setError("Nem sikerült betölteni a planner adatokat.");
        router.push("/login");
      } finally {
        setLoading(false);
      }
    }

    loadBaseData();
  }, [router]);

  useEffect(() => {
    if (!selectedPlanId) {
      setSelectedPlanDetail(null);
      return;
    }

    async function loadPlanDetail() {
      try {
        setError(null);
        const detail = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanId}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(detail);
        // Ha van nap, az első legyen az aktív
        if (detail.days && detail.days.length > 0) {
          setActiveDayId(detail.days.sort((a,b) => a.order_index - b.order_index)[0].id);
        } else {
          setActiveDayId(null);
        }
      } catch (loadError) {
        console.error(loadError);
        setError("Nem sikerült betölteni a kiválasztott terv részleteit.");
      }
    }

    loadPlanDetail();
  }, [selectedPlanId]);

  const handleBackToPlans = () => {
    setSelectedPlanId(null);
    setSelectedPlanDetail(null);
    setSelectedPlanExerciseIds([]);
  };

  async function handleCreatePlan(event: FormEvent) {
    event.preventDefault();
    if (!newPlanName.trim()) return;

    try {
      setSaving(true);
      setError(null);

      const created = await apiFetch<WorkoutPlan>("/planner/plans", {
        method: "POST",
        auth: true,
        body: {
          name: newPlanName.trim(),
          description: newPlanDescription.trim() || null,
        },
      });

      setPlans((prev) => [created, ...prev]);
      setSelectedPlanId(created.id);
      setNewPlanName("");
      setNewPlanDescription("");
    } catch (saveError) {
      console.error(saveError);
      setError("Nem sikerült létrehozni a tervet.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePlan(planId: number) {
    if (!confirm("Biztosan törlöd ezt a tervet és minden napját?")) return;

    try {
      setSaving(true);
      setError(null);
      await apiFetch<void>(`/planner/plans/${planId}`, {
        method: "DELETE",
        auth: true,
      });

      const newPlans = plans.filter((plan) => plan.id !== planId);
      setPlans(newPlans);
      if (selectedPlanId === planId) {
        setSelectedPlanId(newPlans.length > 0 ? newPlans[0].id : null);
      }
    } catch (deleteError) {
      console.error(deleteError);
      setError("Nem sikerült törölni a tervet.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateDay(event: FormEvent) {
    event.preventDefault();
    if (!selectedPlanDetail || !newDayName.trim()) return;

    try {
      setSaving(true);
      setError(null);

      const orderIndex = selectedPlanDetail.days.length + 1;
      await apiFetch<PlanDay>(`/planner/plans/${selectedPlanDetail.id}/days`, {
        method: "POST",
        auth: true,
        body: { name: newDayName.trim(), order_index: orderIndex },
      });

      const refreshed = await apiFetch<WorkoutPlanDetail>(
        `/planner/plans/${selectedPlanDetail.id}/detail`,
        { auth: true }
      );
      setSelectedPlanDetail(refreshed);
      setActiveDayId(refreshed.days[refreshed.days.length - 1].id); // Az új nap legyen aktív
      setIsAddingDay(false);
    } catch (saveError) {
      console.error(saveError);
      setError("Nem sikerült napot hozzáadni a tervhez.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDay(dayId: number) {
    if (!confirm("Biztosan törlöd ezt a napot?")) return;

    try {
      setSaving(true);
      setError(null);
      await apiFetch<void>(`/planner/days/${dayId}`, {
        method: "DELETE",
        auth: true,
      });

      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        const remainingDays = refreshed.days.sort((a,b) => a.order_index - b.order_index);
        setSelectedPlanDetail(refreshed);
        if (activeDayId === dayId) {
          setActiveDayId(remainingDays.length > 0 ? remainingDays[0].id : null);
        }
      } else {
        setActiveDayId(null);
      }
    } catch (deleteError) {
      console.error(deleteError);
      setError("Nem sikerült törölni a napot.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddExerciseToDay(dayId: number) {
    const selectedExercise = newExerciseByDay[dayId];
    if (!selectedExercise) return;

    try {
      setSaving(true);
      setError(null);
      const dayDetail = selectedPlanDetail?.days.find((day) => day.id === dayId);
      const orderIndex = (dayDetail?.exercises.length ?? 0) + 1;

      await apiFetch<PlanExercise>(`/planner/days/${dayId}/exercises`, {
        method: "POST",
        auth: true,
        body: { exercise_id: Number(selectedExercise), order_index: orderIndex },
      });

      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }

      setNewExerciseByDay((prev) => ({ ...prev, [dayId]: "" }));
      setAddingExerciseDayId(null);
    } catch (saveError) {
      console.error(saveError);
      setError("Nem sikerült gyakorlatot hozzáadni a naphoz.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePlanExercise(planExerciseId: number) {
    if (!confirm("Biztosan törlöd ezt a gyakorlatot?")) return;
    try {
      setSaving(true);
      setError(null);
      await apiFetch<void>(`/planner/exercises/${planExerciseId}`, {
        method: "DELETE",
        auth: true,
      });
      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a gyakorlatot.");
    } finally {
      setSaving(false);
    }
  }

  const handleToggleExerciseSelection = (id: number, targetElement: HTMLElement | null) => {
    if (targetElement) setMenuAnchor(targetElement);
    setSelectedPlanExerciseIds((prev) =>
      prev.includes(id) ? prev.filter((exId) => exId !== id) : [...prev, id],
    );
  };

  async function handleLinkSelected() {
    if (selectedPlanExerciseIds.length < 2) return;
    try {
      setSaving(true);
      setError(null);
      await apiFetch("/planner/exercises/link", {
        method: "POST",
        auth: true,
        body: { exercise_ids: selectedPlanExerciseIds },
      });

      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
      setSelectedPlanExerciseIds([]);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült összekapcsolni a gyakorlatokat.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSelected() {
    if (selectedPlanExerciseIds.length === 0) return;
    if (!confirm(`${selectedPlanExerciseIds.length} gyakorlat törlésére készülsz. Biztos vagy benne?`)) return;

    try {
      setSaving(true);
      setError(null);
      await Promise.all(
        selectedPlanExerciseIds.map(id =>
          apiFetch<void>(`/planner/exercises/${id}`, {
            method: "DELETE",
            auth: true,
          })
        )
      );
      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
      setSelectedPlanExerciseIds([]);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a gyakorlatokat.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLinkExercises(exerciseId1: number, exerciseId2: number) {
    try {
      setError(null);
      setSaving(true);
      await apiFetch<PlanExercise[]>("/planner/exercises/link", {
        method: "POST",
        auth: true,
        body: { exercise_ids: [exerciseId1, exerciseId2] },
      });

      // Refetch the plan detail to update the UI
      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
    } catch (err) {
      console.error(err);
      setError("Nem sikerült összekapcsolni a gyakorlatokat.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUnlinkExercises(supersetGroupId: number) {
    try {
      setError(null);
      setSaving(true);
      await apiFetch<PlanExercise[]>("/planner/exercises/unlink", {
        method: "POST",
        auth: true,
        body: { superset_group_id: supersetGroupId },
      });

      // Refetch
      if (selectedPlanDetail) {
        const refreshed = await apiFetch<WorkoutPlanDetail>(
          `/planner/plans/${selectedPlanDetail.id}/detail`,
          { auth: true }
        );
        setSelectedPlanDetail(refreshed);
      }
    } catch (err) {
      console.error(err);
      setError("Nem sikerült szétválasztani a gyakorlatokat.");
    } finally {
      setSaving(false);
    }
  }

  const unlinkableGroupId = useMemo(() => {
    if (selectedPlanExerciseIds.length === 0 || !selectedPlanDetail) return null;

    const allExercisesInPlan = selectedPlanDetail.days.flatMap(d => d.exercises);
    const selectedExercises = selectedPlanExerciseIds.map(id => allExercisesInPlan.find(ex => ex.id === id));

    if (selectedExercises.some(ex => !ex)) return null;

    const firstGroupId = selectedExercises[0]!.superset_group_id;
    if (!firstGroupId) return null;

    const allInSameGroup = selectedExercises.every(ex => ex!.superset_group_id === firstGroupId);

    return allInSameGroup ? firstGroupId : null;
  }, [selectedPlanExerciseIds, selectedPlanDetail]);

  async function handleUnlinkSelected() {
    if (!unlinkableGroupId) return;
    await handleUnlinkExercises(unlinkableGroupId);
    setSelectedPlanExerciseIds([]);
  }

  return (
    <AppShell title="Edzésterv tervező">
      {error && (
        <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-slate-400 text-sm">Betöltés...</p>
      ) : (
        <div>
          {!selectedPlanDetail ? (
            <div className="space-y-4 animate-in fade-in duration-300">
            <h2 className="text-lg font-semibold">Tervek</h2>
            <ul className="space-y-2">
              {plans.map((plan) => (
                <li
                  key={plan.id}
                  className={[
                    "group flex items-center justify-between rounded-lg px-3 py-2 text-sm border",
                    selectedPlanId === plan.id
                      ? "bg-emerald-500 text-slate-900 border-emerald-400"
                      : "bg-slate-950 text-slate-200 border-slate-700",
                  ].join(" ")}
                >
                  <button type="button" onClick={() => setSelectedPlanId(plan.id)} className="flex-1 text-left font-semibold">
                    {plan.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePlan(plan.id)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity p-1 -mr-1 rounded-full hover:bg-black/10"
                    title="Terv törlése"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
                  </button>
                </li>
              ))}
            </ul>

            <form onSubmit={handleCreatePlan} className="pt-2">
              <input
                type="text"
                value={newPlanName}
                onChange={(event) => setNewPlanName(event.target.value)}
                placeholder="+ Új terv hozzáadása..."
                className="w-full rounded-lg px-3 py-2 bg-transparent text-slate-400 border border-transparent hover:border-slate-700 focus:bg-slate-950 focus:border-slate-700 transition-colors text-sm"
              />
              {newPlanName && (
                <div className="space-y-2 mt-2 animate-in fade-in duration-200">
                  <textarea
                    value={newPlanDescription}
                    onChange={(event) => setNewPlanDescription(event.target.value)}
                    placeholder="Leírás (opcionális)"
                    rows={2}
                    className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={saving || !newPlanName.trim()}
                    className="w-full px-3 py-2 rounded-lg bg-emerald-500 text-slate-900 text-sm font-semibold disabled:bg-emerald-800"
                  >
                    Terv létrehozása
                  </button>
                </div>
              )}
            </form>
            </div>
          ) : (
            <div className="animate-in fade-in duration-300">
              <section className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <button onClick={handleBackToPlans} className="text-slate-400 hover:text-white">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                        </svg>
                      </button>
                      <h2 className="text-lg font-semibold">{selectedPlanDetail.name}</h2>
                    </div>
                  </div>
                  {selectedPlanDetail.description && (
                    <p className="text-sm text-slate-400 mt-1">{selectedPlanDetail.description}</p>
                  )}
                </div>

                {/* Napok "Pityke" Navigációja */}
                <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                  {selectedPlanDetail.days.slice().sort((a,b) => a.order_index - b.order_index).map(day => (
                    <div key={day.id} className="group relative">
                      <button
                        onClick={() => setActiveDayId(day.id)}
                        className={`px-3 py-1.5 rounded-full text-sm font-semibold transition-colors ${activeDayId === day.id ? 'bg-emerald-500 text-slate-900' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
                      >
                        {day.name}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleDeleteDay(day.id); }}
                        className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center bg-slate-600 text-white rounded-full opacity-0 group-hover:opacity-100 hover:bg-red-500 transition-all"
                        title="Nap törlése"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
                      </button>
                    </div>
                  ))}
                  {isAddingDay ? (
                    <form onSubmit={handleCreateDay}>
                      <input
                        type="text"
                        value={newDayName}
                        onChange={(event) => setNewDayName(event.target.value)}
                        onBlur={() => setIsAddingDay(false)}
                        placeholder="Nap neve..."
                        className="w-32 px-3 py-1.5 rounded-full text-sm font-semibold bg-slate-800 text-slate-300 border border-slate-700 outline-none focus:ring-2 focus:ring-emerald-500"
                        autoFocus
                      />
                    </form>
                  ) : (
                    <button
                      onClick={() => setIsAddingDay(true)}
                      className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white transition-colors"
                      title="Új nap hozzáadása"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                      </svg>
                    </button>
                  )}
                </div>

                {/* Aktív nap tartalma */}
                <div className="pt-4">
                  {(() => {
                    const activeDay = selectedPlanDetail.days.find(d => d.id === activeDayId);
                    if (!activeDay) {
                      return <p className="text-sm text-slate-500">Válassz egy napot a szerkesztéshez, vagy adj hozzá újat.</p>;
                    }

                    const sortedExercises = activeDay.exercises.slice().sort((a, b) => a.order_index - b.order_index);

                    return (
                      <div className="space-y-3">
                        <div className="space-y-2">
                          {sortedExercises.length === 0 && addingExerciseDayId !== activeDay.id && (
                            <p className="text-slate-500 italic text-xs">Nincs gyakorlat ehhez a naphoz.</p>
                          )}
                          {sortedExercises.map(ex => {
                            const isGrouped = !!ex.superset_group_id;
                            const exerciseInfo = allExercises.find((e) => e.id === ex.exercise_id);
                            const muscleGroup = muscleGroupsById.get(exerciseInfo?.muscle_group_id || 0);
                            const isSelected = selectedPlanExerciseIds.includes(ex.id);

                            // A szuperszett logikát itt egyszerűsítjük, a teljes renderelést egy későbbi lépésben finomítjuk
                            return (
                              <div
                                key={ex.id}
                                className={`exercise-row group flex items-center justify-between py-2 px-2 rounded-lg transition-colors cursor-pointer ${isSelected ? "bg-emerald-900/50" : "hover:bg-slate-800/50"}`}
                                onClick={(e) => handleToggleExerciseSelection(ex.id, e.currentTarget)}
                              >
                                <div className="flex items-center gap-3">
                                  <span className={`text-slate-500 font-mono text-xs w-4 text-center ${isGrouped ? 'text-emerald-500' : ''}`}>{ex.order_index}.</span>
                                  <span className="text-slate-200 font-medium text-sm">{exerciseInfo?.name ?? `Gyakorlat #${ex.exercise_id}`}</span>
                                  {muscleGroup && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">{muscleGroup}</span>}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Gyakorlat hozzáadása */}
                        {addingExerciseDayId === activeDay.id ? (
                          <div className="flex gap-2 animate-in fade-in slide-in-from-top-2 mt-2">
                            <select
                              value={newExerciseByDay[activeDay.id] ?? ""}
                              onChange={(event) =>
                                setNewExerciseByDay((prev) => ({
                                  ...prev,
                                  [activeDay.id]:
                                    event.target.value === "" ? "" : Number(event.target.value),
                                }))
                              }
                              className="flex-1 rounded-lg px-3 py-2 bg-slate-900 text-white border border-slate-700 text-sm"
                              autoFocus
                            >
                              <option value="">Válassz gyakorlatot...</option>
                              {allExercises.map((exercise) => (
                                <option key={exercise.id} value={exercise.id}>
                                  {exercise.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleAddExerciseToDay(activeDay.id)}
                              disabled={saving || !newExerciseByDay[activeDay.id]}
                              className="px-3 py-2 rounded-lg bg-emerald-500 text-slate-900 text-sm font-semibold disabled:bg-emerald-800"
                            >
                              OK
                            </button>
                            <button type="button" onClick={() => setAddingExerciseDayId(null)} className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 text-sm hover:bg-slate-700">Mégse</button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setAddingExerciseDayId(activeDay.id)}
                            className="w-full py-2 mt-2 border border-dashed border-slate-700 rounded-lg text-slate-500 text-xs hover:text-emerald-400 hover:border-emerald-500/50 transition-colors"
                          >
                            + Gyakorlat hozzáadása
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
