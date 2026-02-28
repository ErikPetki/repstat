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

export default function PlannerPage() {
  const router = useRouter();

  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [selectedPlanDetail, setSelectedPlanDetail] =
    useState<WorkoutPlanDetail | null>(null);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);

  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanDescription, setNewPlanDescription] = useState("");
  const [newDayName, setNewDayName] = useState("");
  const [newExerciseByDay, setNewExerciseByDay] = useState<Record<number, number | "">>({});
  const [newSetsByDay, setNewSetsByDay] = useState<Record<number, string>>({});
  const [newRepsByDay, setNewRepsByDay] = useState<Record<number, string>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exercisesById = useMemo(
    () => new Map(allExercises.map((exercise) => [exercise.id, exercise.name])),
    [allExercises]
  );

  useEffect(() => {
    async function loadBaseData() {
      try {
        setLoading(true);
        setError(null);

        const [plansData, exercisesData] = await Promise.all([
          apiFetch<WorkoutPlan[]>("/planner/plans", { auth: true }),
          apiFetch<Exercise[]>("/exercises", { auth: true }),
        ]);

        setPlans(plansData);
        setAllExercises(exercisesData);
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
  }, [selectedPlanId]);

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
    if (!selectedExercise || selectedExercise === "") return;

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
          target_sets: newSetsByDay[dayId] ? Number(newSetsByDay[dayId]) : null,
          target_reps: newRepsByDay[dayId] ? Number(newRepsByDay[dayId]) : null,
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
      setNewSetsByDay((prev) => ({ ...prev, [dayId]: "" }));
      setNewRepsByDay((prev) => ({ ...prev, [dayId]: "" }));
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
            <h2 className="text-lg font-semibold">Tervek</h2>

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
                  <button
                    type="button"
                    onClick={() => handleDeletePlan(plan.id)}
                    className="px-2 py-2 rounded bg-red-600 hover:bg-red-500 text-xs"
                  >
                    Törlés
                  </button>
                </li>
              ))}
            </ul>
          </section>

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
                          className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <h3 className="font-semibold text-emerald-400">
                              #{day.order_index} - {day.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() => handleDeleteDay(day.id)}
                              className="text-xs px-2 py-1 rounded bg-red-600 hover:bg-red-500"
                            >
                              Nap törlése
                            </button>
                          </div>

                          <div className="grid gap-2 sm:grid-cols-4">
                            <select
                              value={newExerciseByDay[day.id] ?? ""}
                              onChange={(event) =>
                                setNewExerciseByDay((prev) => ({
                                  ...prev,
                                  [day.id]:
                                    event.target.value === "" ? "" : Number(event.target.value),
                                }))
                              }
                              className="sm:col-span-2 rounded-lg px-3 py-2 bg-slate-900 text-white border border-slate-700 text-sm"
                            >
                              <option value="">Gyakorlat választás</option>
                              {allExercises.map((exercise) => (
                                <option key={exercise.id} value={exercise.id}>
                                  {exercise.name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min="1"
                              value={newSetsByDay[day.id] ?? ""}
                              onChange={(event) =>
                                setNewSetsByDay((prev) => ({ ...prev, [day.id]: event.target.value }))
                              }
                              placeholder="Set"
                              className="rounded-lg px-3 py-2 bg-slate-900 text-white border border-slate-700 text-sm"
                            />
                            <div className="flex gap-2">
                              <input
                                type="number"
                                min="1"
                                value={newRepsByDay[day.id] ?? ""}
                                onChange={(event) =>
                                  setNewRepsByDay((prev) => ({
                                    ...prev,
                                    [day.id]: event.target.value,
                                  }))
                                }
                                placeholder="Reps"
                                className="w-full rounded-lg px-3 py-2 bg-slate-900 text-white border border-slate-700 text-sm"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddExerciseToDay(day.id)}
                                disabled={saving || !newExerciseByDay[day.id]}
                                className="px-3 py-2 rounded-lg bg-emerald-500 text-slate-900 text-sm font-semibold disabled:bg-emerald-800"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <ul className="space-y-1 text-sm">
                            {day.exercises.length === 0 ? (
                              <li className="text-slate-400">Nincs gyakorlat ehhez a naphoz.</li>
                            ) : (
                              day.exercises
                                .slice()
                                .sort((a, b) => a.order_index - b.order_index)
                                .map((item) => (
                                  <li
                                    key={item.id}
                                    className="flex items-center justify-between border-b border-slate-800 py-1"
                                  >
                                    <span>
                                      #{item.order_index}{" "}
                                      {exercisesById.get(item.exercise_id) ??
                                        `Gyakorlat #${item.exercise_id}`}
                                      {" - "}
                                      {item.target_sets ?? "-"} x {item.target_reps ?? "-"}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePlanExercise(item.id)}
                                      className="text-xs px-2 py-1 rounded bg-red-600 hover:bg-red-500"
                                    >
                                      Törlés
                                    </button>
                                  </li>
                                ))
                            )}
                          </ul>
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
