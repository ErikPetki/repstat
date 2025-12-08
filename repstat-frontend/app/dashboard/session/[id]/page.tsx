"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, getToken, clearToken } from "@/lib/api";

interface WorkoutSession {
  id: number;
  session_date: string;
  notes: string | null;
  energy_level?: string | null;
  sleep_quality?: string | null;
}

interface WorkoutSet {
  id: number;
  exercise_id: number;
  exercise_name?: string;
  weight: number | null;
  reps: number | null;
  rir: number | null;
  notes: string | null;
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
  is_favorite: boolean;
}

export default function SessionDetailPage() {
  const params = useParams();
  const router = useRouter();

  const sessionId = Number(params?.id);

  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [sets, setSets] = useState<WorkoutSet[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);

  const [loading, setLoading] = useState(true);
  const [savingSet, setSavingSet] = useState(false);
  const [deletingSetId, setDeletingSetId] = useState<number | null>(null);
  const [savingSessionMeta, setSavingSessionMeta] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [exerciseFilter, setExerciseFilter] = useState("");
  const [selectedExerciseId, setSelectedExerciseId] = useState<number | "">(
    ""
  );
  const [weight, setWeight] = useState<string>("");
  const [reps, setReps] = useState<string>("");
  const [rir, setRir] = useState<string>("");
  const [setNotes, setSetNotes] = useState("");

  const [sessionNotes, setSessionNotes] = useState("");
  const [energyLevel, setEnergyLevel] = useState<string>("");
  const [sleepQuality, setSleepQuality] = useState<string>("");

  const [lastDeletedSet, setLastDeletedSet] = useState<WorkoutSet | null>(
    null
  );

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.push("/login");
      return;
    }

    if (!sessionId || Number.isNaN(sessionId)) {
      setError("Érvénytelen session ID.");
      return;
    }

    async function loadData() {
      try {
        setError(null);
        setLoading(true);

        const [exerciseData, sessionDetail] = await Promise.all([
          apiFetch<Exercise[]>("/exercises", { auth: true }),
          apiFetch<{ session: WorkoutSession; sets: WorkoutSet[] }>(
            `/workouts/sessions/${sessionId}/detail`,
            { auth: true }
          ),
        ]);

        setExercises(exerciseData);
        setSession(sessionDetail.session);
        setSets(sessionDetail.sets);
        setSessionNotes(sessionDetail.session.notes ?? "");
        setEnergyLevel(sessionDetail.session.energy_level ?? "");
        setSleepQuality(sessionDetail.session.sleep_quality ?? "");
      } catch (err) {
        console.error(err);
        setError("Nem sikerült betölteni az edzés adatait.");
        clearToken();
        router.push("/login");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [router, sessionId]);

  const exerciseNameMap = useMemo(
    () => new Map(exercises.map((ex) => [ex.id, ex.name])),
    [exercises]
  );

  const decoratedSets = useMemo(
    () =>
      sets.map((s) => ({
        ...s,
        exercise_name:
          s.exercise_name || exerciseNameMap.get(s.exercise_id) ||
          "Ismeretlen gyakorlat",
      })),
    [exerciseNameMap, sets]
  );

  const setsByExercise = useMemo(() => {
    const map = new Map<string, WorkoutSet[]>();
    for (const s of decoratedSets) {
      const key = s.exercise_name || "Ismeretlen gyakorlat";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return Array.from(map.entries());
  }, [decoratedSets]);

  const sessionSummary = useMemo(() => {
    const totalSets = decoratedSets.length;
    const totalReps = decoratedSets.reduce(
      (acc, cur) => acc + (cur.reps ?? 0),
      0
    );
    const totalTonnage = decoratedSets.reduce(
      (acc, cur) => acc + (cur.weight ?? 0) * (cur.reps ?? 0),
      0
    );

    return { totalSets, totalReps, totalTonnage };
  }, [decoratedSets]);

  const filteredExercises = useMemo(() => {
    const term = exerciseFilter.toLowerCase();
    return [...exercises]
      .sort((a, b) => Number(b.is_favorite) - Number(a.is_favorite))
      .filter((ex) => ex.name.toLowerCase().includes(term));
  }, [exerciseFilter, exercises]);

  async function handleAddSet(e: FormEvent) {
    e.preventDefault();
    if (selectedExerciseId === "") return;

    try {
      setSavingSet(true);
      setError(null);

      const payload = {
        exercise_id: Number(selectedExerciseId),
        weight: weight ? Number(weight) : null,
        reps: reps ? Number(reps) : null,
        rir: rir ? Number(rir) : null,
        notes: setNotes.trim() || null,
      };

      const created = await apiFetch<WorkoutSet>(
        `/workouts/sessions/${sessionId}/sets`,
        {
          method: "POST",
          auth: true,
          body: payload,
        }
      );

      setSets((prev) => [
        ...prev,
        {
          ...created,
          exercise_name:
            exerciseNameMap.get(created.exercise_id) || "Ismeretlen gyakorlat",
        },
      ]);

      setSelectedExerciseId("");
      setWeight("");
      setReps("");
      setRir("");
      setSetNotes("");
    } catch (err) {
      console.error(err);
      setError("Nem sikerült hozzáadni a szettet.");
    } finally {
      setSavingSet(false);
    }
  }

  async function handleDeleteSet(id: number) {
    if (!confirm("Biztosan törlöd ezt a szettet?")) return;

    const setToDelete = sets.find((s) => s.id === id) || null;

    try {
      setDeletingSetId(id);
      setError(null);

      await apiFetch<void>(`/workouts/sessions/${sessionId}/sets/${id}`, {
        method: "DELETE",
        auth: true,
      });

      setSets((prev) => prev.filter((s) => s.id !== id));
      setLastDeletedSet(setToDelete);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a szettet.");
    } finally {
      setDeletingSetId(null);
    }
  }

  async function handleUndoDelete() {
    if (!lastDeletedSet) return;

    try {
      setSavingSet(true);
      setError(null);

      const recreated = await apiFetch<WorkoutSet>(
        `/workouts/sessions/${sessionId}/sets`,
        {
          method: "POST",
          auth: true,
          body: {
            exercise_id: lastDeletedSet.exercise_id,
            weight: lastDeletedSet.weight,
            reps: lastDeletedSet.reps,
            rir: lastDeletedSet.rir,
            notes: lastDeletedSet.notes,
          },
        }
      );

      setSets((prev) => [
        ...prev,
        {
          ...recreated,
          exercise_name:
            exerciseNameMap.get(recreated.exercise_id) ||
            lastDeletedSet.exercise_name ||
            "Ismeretlen gyakorlat",
        },
      ]);
      setLastDeletedSet(null);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült visszaállítani a törölt szettet.");
    } finally {
      setSavingSet(false);
    }
  }

  async function handleDuplicateSet(setToCopy: WorkoutSet) {
    try {
      setSavingSet(true);
      setError(null);

      const duplicated = await apiFetch<WorkoutSet>(
        `/workouts/sessions/${sessionId}/sets`,
        {
          method: "POST",
          auth: true,
          body: {
            exercise_id: setToCopy.exercise_id,
            weight: setToCopy.weight,
            reps: setToCopy.reps,
            rir: setToCopy.rir,
            notes: setToCopy.notes,
          },
        }
      );

      setSets((prev) => [
        ...prev,
        {
          ...duplicated,
          exercise_name:
            exerciseNameMap.get(duplicated.exercise_id) ||
            setToCopy.exercise_name,
        },
      ]);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült duplikálni a szettet.");
    } finally {
      setSavingSet(false);
    }
  }

  function handleCopyLastSetIntoForm() {
    const last = sets[sets.length - 1];
    if (!last) return;

    setSelectedExerciseId(last.exercise_id);
    setWeight(last.weight?.toString() ?? "");
    setReps(last.reps?.toString() ?? "");
    setRir(last.rir?.toString() ?? "");
    setSetNotes(last.notes ?? "");
  }

  async function handleSaveSessionMeta(e: FormEvent) {
    e.preventDefault();
    if (!session) return;

    try {
      setSavingSessionMeta(true);
      setError(null);

      const updated = await apiFetch<WorkoutSession>(
        `/workouts/sessions/${session.id}`,
        {
          method: "PUT",
          auth: true,
          body: {
            notes: sessionNotes.trim() || null,
            energy_level: energyLevel || null,
            sleep_quality: sleepQuality || null,
          },
        }
      );

      setSession(updated);
      setSessionNotes(updated.notes ?? "");
      setEnergyLevel(updated.energy_level ?? "");
      setSleepQuality(updated.sleep_quality ?? "");
    } catch (err) {
      console.error(err);
      setError("Nem sikerült menteni az edzés meta adatait.");
    } finally {
      setSavingSessionMeta(false);
    }
  }

  if (!sessionId || Number.isNaN(sessionId)) {
    return (
      <AppShell title="Edzés részletei">
        <p className="text-sm text-red-400">
          Érvénytelen session azonosító az URL-ben.
        </p>
      </AppShell>
    );
  }

  const title = session ? `Edzés #${session.id}` : `Edzés #${sessionId}`;

  return (
    <AppShell title={title}>
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="text-xs px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-900 text-slate-200"
        >
          ← Vissza a Dashboardra
        </button>

        {error && (
          <p className="text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {lastDeletedSet && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-slate-950 border border-amber-400/40 rounded-xl px-3 py-2 text-sm text-amber-100">
            <span>Törölt szett visszaállítható.</span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="text-xs px-3 py-1.5 rounded bg-amber-400 text-slate-900 font-semibold hover:bg-amber-300"
            >
              Visszavonás
            </button>
          </div>
        )}

        {loading || !session ? (
          <p className="text-slate-400 text-sm">Betöltés...</p>
        ) : (
          <>
            {/* Session meta adatok + wellness */}
            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-slate-100">
                    {new Date(session.session_date).toLocaleString()}
                  </h2>
                  <p className="text-xs text-slate-400">Edzés dátuma & időpontja</p>
                </div>
              </div>

              <form onSubmit={handleSaveSessionMeta} className="space-y-3">
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Energia</label>
                    <select
                      value={energyLevel}
                      onChange={(e) => setEnergyLevel(e.target.value)}
                      className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">Nincs megadva</option>
                      <option value="alacsony">Alacsony</option>
                      <option value="közepes">Közepes</option>
                      <option value="magas">Magas</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Alvás minőség</label>
                    <select
                      value={sleepQuality}
                      onChange={(e) => setSleepQuality(e.target.value)}
                      className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">Nincs megadva</option>
                      <option value="gyenge">Gyenge</option>
                      <option value="átlagos">Átlagos</option>
                      <option value="jó">Jó</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Jegyzet</label>
                    <input
                      type="text"
                      value={sessionNotes}
                      onChange={(e) => setSessionNotes(e.target.value)}
                      placeholder="Pl. technika fókusz"
                      className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingSessionMeta}
                  className="w-full sm:w-auto px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold text-sm hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed"
                >
                  {savingSessionMeta ? "Mentés..." : "Meta adatok mentése"}
                </button>
              </form>

              {session.notes && (
                <div className="mt-2 text-sm text-slate-200 bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2">
                  {session.notes}
                </div>
              )}
            </section>

            {/* Összegző sáv */}
            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 grid gap-3 sm:grid-cols-3">
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                <p className="text-xs text-slate-400">Szett</p>
                <p className="text-lg font-semibold text-emerald-400">
                  {sessionSummary.totalSets}
                </p>
              </div>
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                <p className="text-xs text-slate-400">Össz. ismétlés</p>
                <p className="text-lg font-semibold text-emerald-400">
                  {sessionSummary.totalReps}
                </p>
              </div>
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                <p className="text-xs text-slate-400">Tonnage (kg)</p>
                <p className="text-lg font-semibold text-emerald-400">
                  {sessionSummary.totalTonnage.toFixed(1)}
                </p>
              </div>
            </section>

            {/* Új set hozzáadása */}
            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <h3 className="text-base font-semibold">Új szett hozzáadása</h3>
                <button
                  type="button"
                  onClick={handleCopyLastSetIntoForm}
                  className="text-xs px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-900 text-slate-200"
                >
                  Utolsó szett bemásolása
                </button>
              </div>

              <form onSubmit={handleAddSet} className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Gyakorlat</label>
                    <input
                      type="text"
                      value={exerciseFilter}
                      onChange={(e) => setExerciseFilter(e.target.value)}
                      placeholder="Keresés..."
                      className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <select
                      value={selectedExerciseId}
                      onChange={(e) =>
                        setSelectedExerciseId(
                          e.target.value === "" ? "" : Number(e.target.value)
                        )
                      }
                      className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    >
                      <option value="">Válassz gyakorlatot</option>
                      {filteredExercises.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.is_favorite ? "★ " : ""}
                          {ex.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs text-slate-400">Súly (kg)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={weight}
                        onChange={(e) => setWeight(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-400">Ismétlés</label>
                      <input
                        type="number"
                        value={reps}
                        onChange={(e) => setReps(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-400">RIR</label>
                      <input
                        type="number"
                        value={rir}
                        onChange={(e) => setRir(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-400">
                    Megjegyzés (opcionális)
                  </label>
                  <textarea
                    value={setNotes}
                    onChange={(e) => setSetNotes(e.target.value)}
                    rows={2}
                    className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    placeholder="Pl. utolsó szett közel bukáshoz, stb."
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingSet || selectedExerciseId === ""}
                  className="w-full sm:w-auto px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold text-sm hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed"
                >
                  {savingSet ? "Mentés..." : "Szett hozzáadása"}
                </button>
              </form>
            </section>

            {/* Szettek listája – gyakorlat szerint csoportosítva */}
            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-base font-semibold">Rögzített szettek</h3>

              {decoratedSets.length === 0 ? (
                <p className="text-sm text-slate-400">
                  Még nincs egy szetted sem ebben az edzésben. Adj hozzá fent! 💪
                </p>
              ) : (
                <div className="space-y-4">
                  {setsByExercise.map(([exercise, groupSets]) => (
                    <div
                      key={exercise}
                      className="border border-slate-800 rounded-xl p-3 bg-slate-950/50"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-semibold text-sm text-emerald-400">
                          {exercise}
                        </h4>
                        <span className="text-xs text-slate-500">
                          {groupSets.length} szett
                        </span>
                      </div>

                      <ul className="space-y-1 text-sm text-slate-200">
                        {groupSets.map((s) => (
                          <li
                            key={s.id}
                            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-800/80 pb-2 last:border-b-0 last:pb-0"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                              {s.weight !== null && s.reps !== null ? (
                                <span className="font-medium">
                                  {s.weight} kg × {s.reps} ism.
                                </span>
                              ) : (
                                <span className="font-medium">
                                  Ismétlés / súly nincs megadva
                                </span>
                              )}

                              {s.rir !== null && (
                                <span className="text-slate-400">RIR: {s.rir}</span>
                              )}

                              {s.notes && (
                                <span className="text-slate-300">– {s.notes}</span>
                              )}
                            </div>

                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleDuplicateSet(s)}
                                className="self-start text-[11px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
                              >
                                + Ugyanilyen
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSet(s.id)}
                                disabled={deletingSetId === s.id}
                                className="self-start text-[11px] px-2 py-1 rounded bg-red-600 hover:bg-red-500 disabled:bg-red-900 disabled:cursor-not-allowed"
                              >
                                {deletingSetId === s.id ? "Törlés..." : "Törlés"}
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
