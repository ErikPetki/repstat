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
  const [isEditing, setIsEditing] = useState(false);
  const [expandedDayIds, setExpandedDayIds] = useState<number[]>([]);
  const [addingExerciseDayId, setAddingExerciseDayId] = useState<number | null>(null);
  const [selectedPlanExerciseIds, setSelectedPlanExerciseIds] = useState<number[]>([]);

  const muscleGroupsById = useMemo(
    () => new Map(muscleGroups.map((mg) => [mg.id, mg.name])),
    [muscleGroups]
  );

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
      } catch (loadError) {
        console.error(loadError);
        setError("Nem sikerült betölteni a kiválasztott terv részleteit.");
      }
    }

    loadPlanDetail();
    setExpandedDayIds([]); // Reset expanded days when plan changes
  }, [selectedPlanId]);

  // Clear selection when exiting edit mode
  useEffect(() => {
    if (!isEditing) {
      setSelectedPlanExerciseIds([]);
    }
  }, [isEditing]);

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

      setPlans((prev) => prev.filter((plan) => plan.id !== planId));
      if (selectedPlanId === planId) {
        setSelectedPlanId(null);
        setSelectedPlanDetail(null);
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
      setNewDayName("");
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
        setSelectedPlanDetail(refreshed);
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

    const dayDetail = selectedPlanDetail?.days.find((day) => day.id === dayId);
    const orderIndex = (dayDetail?.exercises.length ?? 0) + 1;

    try {
      setSaving(true);
      setError(null);
      await apiFetch<PlanExercise>(`/planner/days/${dayId}/exercises`, {
        method: "POST",
        auth: true,
        body: {
          exercise_id: Number(selectedExercise),
          order_index: orderIndex,
          target_sets: null,
          target_reps: null,
          notes: null,
        },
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
    if (!confirm("Biztosan törlöd ezt a gyakorlatot a tervnapból?")) return;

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
    } catch (deleteError) {
      console.error(deleteError);
      setError("Nem sikerült törölni a tervgyakorlatot.");
    } finally {
      setSaving(false);
    }
  }

  const handleToggleExerciseSelection = (id: number) => {
    setSelectedPlanExerciseIds((prev) =>
      prev.includes(id) ? prev.filter((exId) => exId !== id) : [...prev, id]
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

  const toggleDay = (dayId: number) => {
    setExpandedDayIds((prev) =>
      prev.includes(dayId) ? prev.filter((id) => id !== dayId) : [...prev, dayId]
    );
  };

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
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="bg-slate-900 rounded-2xl border border-slate-800 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Tervek</h2>
              <button
                onClick={() => setIsEditing(!isEditing)}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                  isEditing
                    ? "bg-emerald-600 border-emerald-500 text-white"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                }`}
              >
                {isEditing ? "Kész" : "Szerkesztés"}
              </button>
            </div>

            {isEditing && (
              <form onSubmit={handleCreatePlan} className="space-y-2">
                <input
                  type="text"
                  value={newPlanName}
                  onChange={(event) => setNewPlanName(event.target.value)}
                  placeholder="Új terv neve"
                  className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 text-sm"
                  required
                />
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
              </form>
            )}

            <ul className="space-y-2">
              {plans.map((plan) => (
                <li key={plan.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={[
                      "flex-1 text-left rounded-lg px-3 py-2 text-sm border",
                      selectedPlanId === plan.id
                        ? "bg-emerald-500 text-slate-900 border-emerald-400"
                        : "bg-slate-950 text-slate-200 border-slate-700",
                    ].join(" ")}
                  >
                    {plan.name}
                  </button>
                  {isEditing && (
                    <button
                      type="button"
                      onClick={() => handleDeletePlan(plan.id)}
                      className="px-2 py-2 rounded bg-red-600 hover:bg-red-500 text-xs"
                    >
                      Törlés
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {isEditing && selectedPlanExerciseIds.length > 0 && (
            <div className="fixed bottom-0 left-0 right-0 bg-slate-800/95 backdrop-blur-sm border-t border-slate-700 p-3 shadow-lg z-50 animate-in slide-in-from-bottom-5 duration-200">
              <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
                <span className="text-sm font-medium text-slate-300">
                  {selectedPlanExerciseIds.length} kijelölve
                </span>
                <div className="flex items-center gap-2">
                  {selectedPlanExerciseIds.length >= 2 && !unlinkableGroupId && (
                    <button
                      onClick={handleLinkSelected}
                      disabled={saving}
                      className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Szuperszettbe
                    </button>
                  )}
                  {unlinkableGroupId && (
                    <button
                      onClick={handleUnlinkSelected}
                      disabled={saving}
                      className="px-3 py-1.5 rounded-md bg-slate-700 text-white text-xs font-semibold hover:bg-slate-600 disabled:opacity-50"
                    >
                      Szétválasztás
                    </button>
                  )}
                  <button onClick={handleDeleteSelected} disabled={saving} className="px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-500 disabled:opacity-50">
                    Törlés
                  </button>
                </div>
              </div>
            </div>
          )}

          <section className="lg:col-span-2 bg-slate-900 rounded-2xl border border-slate-800 p-4 space-y-4">
            {!selectedPlanDetail ? (
              <p className="text-sm text-slate-400">Válassz tervet a részletekhez.</p>
            ) : (
              <>
                <div>
                  <h2 className="text-lg font-semibold">{selectedPlanDetail.name}</h2>
                  {selectedPlanDetail.description && (
                    <p className="text-sm text-slate-400 mt-1">{selectedPlanDetail.description}</p>
                  )}
                </div>

                {isEditing && (
                  <form onSubmit={handleCreateDay} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newDayName}
                      onChange={(event) => setNewDayName(event.target.value)}
                      placeholder="Új nap neve (pl. Push)"
                      className="flex-1 rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 text-sm"
                      required
                    />
                    <button
                      type="submit"
                      disabled={saving || !newDayName.trim()}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-semibold disabled:bg-blue-900"
                    >
                      Nap hozzáadása
                    </button>
                  </form>
                )}

                <div className="space-y-3">
                  {selectedPlanDetail.days.length === 0 ? (
                    <p className="text-sm text-slate-400">Még nincs nap ebben a tervben.</p>
                  ) : (
                    selectedPlanDetail.days
                      .slice()
                      .sort((a, b) => a.order_index - b.order_index)
                      .map((day) => (
                        <div
                          key={day.id}
                          className="rounded-xl border border-slate-800 bg-slate-950/60"
                        >
                          <div
                            className="flex items-center justify-between p-3 cursor-pointer hover:bg-slate-900/50 transition-colors"
                            onClick={() => toggleDay(day.id)}
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-slate-500 text-xs transition-transform duration-200 transform" style={{ rotate: expandedDayIds.includes(day.id) ? '90deg' : '0deg' }}>
                                ▶
                              </span>
                              <h3 className="font-semibold text-emerald-400">
                                {day.name}
                              </h3>
                            </div>
                            {isEditing && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteDay(day.id);
                                }}
                                className="text-xs px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-white"
                              >
                                Törlés
                              </button>
                            )}
                          </div>

                          {expandedDayIds.includes(day.id) && (
                            <div className="p-3 pt-0 space-y-3">
                              {isEditing && addingExerciseDayId === day.id ? (
                                <div className="flex gap-2 animate-in fade-in slide-in-from-top-2">
                                  <select
                                    value={newExerciseByDay[day.id] ?? ""}
                                    onChange={(event) =>
                                      setNewExerciseByDay((prev) => ({
                                        ...prev,
                                        [day.id]:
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
                                    onClick={() => handleAddExerciseToDay(day.id)}
                                    disabled={saving || !newExerciseByDay[day.id]}
                                    className="px-3 py-2 rounded-lg bg-emerald-500 text-slate-900 text-sm font-semibold disabled:bg-emerald-800"
                                  >
                                    OK
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAddingExerciseDayId(null)}
                                    className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 text-sm hover:bg-slate-700"
                                  >
                                    Mégse
                                  </button>
                                </div>
                              ) : isEditing ? (
                              <button
                                type="button"
                                  onClick={() => setAddingExerciseDayId(day.id)}
                                  className="w-full py-2 border border-dashed border-slate-700 rounded-lg text-slate-500 text-xs hover:text-emerald-400 hover:border-emerald-500/50 transition-colors"
                              >
                                  + Gyakorlat hozzáadása
                              </button>
                              ) : null}
                              
                              <div className="space-y-2">
                                {(() => {
                                  const sortedExercises = day.exercises.slice().sort((a, b) => a.order_index - b.order_index);
                                  if (sortedExercises.length === 0) {
                                    return <p className="text-slate-500 italic text-xs">Nincs gyakorlat ehhez a naphoz.</p>;
                                  }

                                  // A renderelő függvényt a cikluson KÍVÜLRE helyezzük, hogy elkerüljük a closure hibát.
                                  // Paraméterként kapja meg a szükséges adatokat.
                                  const renderExercise = (ex: PlanExercise, isGrouped: boolean = false) => {
                                    const exerciseInfo = allExercises.find((e) => e.id === ex.exercise_id);
                                    const muscleGroup = muscleGroupsById.get(
                                      exerciseInfo?.muscle_group_id || 0
                                    );
                                    const isSelected = selectedPlanExerciseIds.includes(ex.id);

                                    return (
                                      <div
                                        key={ex.id}
                                        className={`flex items-center justify-between py-2 px-2 rounded-lg transition-colors ${isEditing ? 'cursor-pointer' : ''} ${isSelected ? "bg-emerald-900/50" : isEditing ? "hover:bg-slate-800/50" : ""}`}
                                        onClick={() => isEditing && handleToggleExerciseSelection(ex.id)}
                                      >
                                        <div className="flex items-center gap-3">
                                          {isEditing ? (
                                            <input
                                              type="checkbox"
                                              checked={isSelected}
                                              onChange={() => handleToggleExerciseSelection(ex.id)}
                                              className="form-checkbox h-4 w-4 rounded bg-slate-800 border-slate-600 text-emerald-500 focus:ring-emerald-500 focus:ring-offset-0"
                                              onClick={(e) => e.stopPropagation()}
                                            />
                                          ) : (
                                            <span className={`text-slate-500 font-mono text-xs w-4 text-center ${isGrouped ? '-ml-2' : ''}`}>{ex.order_index}.</span>
                                          )}
                                          <span className="text-slate-200 font-medium text-sm">
                                            {exerciseInfo?.name ?? `Gyakorlat #${ex.exercise_id}`}
                                          </span>
                                          {muscleGroup && (
                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                                              {muscleGroup}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  };

                                  const elements: React.ReactNode[] = [];
                                  const processedSupersetGroups = new Set<number>();

                                  sortedExercises.forEach((exercise) => {
                                    if (exercise.superset_group_id) {
                                      if (processedSupersetGroups.has(exercise.superset_group_id)) return;

                                      const group = sortedExercises.filter(e => e.superset_group_id === exercise.superset_group_id);
                                      processedSupersetGroups.add(exercise.superset_group_id);

                                      elements.push(
                                        <div key={`superset-group-${exercise.superset_group_id}`} className="relative pl-3 my-1 border border-slate-800/50 rounded-lg">
                                          <div className="absolute left-0 top-2 bottom-2 w-0.5 bg-emerald-500/30 rounded-full"></div>
                                          <div className="space-y-0">{group.map(ex => renderExercise(ex, true))}</div>
                                        </div>
                                      );
                                    }
                                    else {
                                      elements.push(renderExercise(exercise));
                                    }
                                  });

                                  return elements;
                                })()}
                              </div>
                            </div>
                          )}
                        </div>
                      ))
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
