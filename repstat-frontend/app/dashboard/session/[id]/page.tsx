"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";

interface WorkoutSession {
  id: number;
  session_date: string;
  notes: string | null;
}

interface WorkoutSet {
  id: number;
  session_id: number;
  exercise_id: number;
  set_index: number;
  weight: number;
  reps: number;
  rir: number | null;
  notes: string | null;
}

interface Exercise {
  id: number;
  name: string;
  muscle_group_id: number;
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
  const [error, setError] = useState<string | null>(null);

  const [exerciseId, setExerciseId] = useState<number | "">("");
  const [weight, setWeight] = useState<string>("");
  const [reps, setReps] = useState<string>("");
  const [rir, setRir] = useState<string>("");
  const [setNotes, setSetNotes] = useState("");

  useEffect(() => {
    if (!sessionId || Number.isNaN(sessionId)) {
      setError("Érvénytelen session ID.");
      return;
    }

    async function loadSession() {
      try {
        setError(null);
        setLoading(true);

        const [sessionData, setsData, exercisesData] = await Promise.all([
          apiFetch<WorkoutSession>(`/workouts/sessions/${sessionId}`, { auth: true }),
          apiFetch<WorkoutSet[]>(`/workouts/sessions/${sessionId}/sets`, { auth: true }),
          apiFetch<Exercise[]>("/exercises", { auth: true }),
        ]);

        setSession(sessionData);
        setSets(setsData);
        setExercises(exercisesData);
      } catch (err) {
        console.error(err);
        setError("Nem sikerült betölteni az edzés adatait.");
        router.push("/login");
      } finally {
        setLoading(false);
      }
    }

    loadSession();
  }, [router, sessionId]);

  const exerciseNameById = useMemo(() => {
    return new Map(exercises.map((item) => [item.id, item.name]));
  }, [exercises]);

  const setsByExercise = useMemo(() => {
    const map = new Map<number, WorkoutSet[]>();
    for (const setItem of sets) {
      const key = setItem.exercise_id;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(setItem);
    }
    return Array.from(map.entries());
  }, [sets]);

  async function handleAddSet(event: FormEvent) {
    event.preventDefault();
    if (exerciseId === "") return;

    try {
      setSavingSet(true);
      setError(null);

      const payload = {
        exercise_id: Number(exerciseId),
        weight: weight ? Number(weight) : 0,
        reps: reps ? Number(reps) : 0,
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

      setSets((prev) => [...prev, created]);
      setExerciseId("");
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

  async function handleDeleteSet(setId: number) {
    if (!confirm("Biztosan törlöd ezt a szettet?")) return;

    try {
      setDeletingSetId(setId);
      setError(null);

      await apiFetch<void>(`/workouts/sessions/${sessionId}/sets/${setId}`, {
        method: "DELETE",
        auth: true,
      });

      setSets((prev) => prev.filter((item) => item.id !== setId));
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni a szettet.");
    } finally {
      setDeletingSetId(null);
    }
  }

  if (!sessionId || Number.isNaN(sessionId)) {
    return (
      <AppShell title="Edzés részletei">
        <p className="text-sm text-red-400">Érvénytelen session azonosító az URL-ben.</p>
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

        {loading || !session ? (
          <p className="text-slate-400 text-sm">Betöltés...</p>
        ) : (
          <>
            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
              <h2 className="text-lg font-semibold text-slate-100">
                {new Date(session.session_date).toLocaleString()}
              </h2>
              {session.notes && (
                <div className="text-sm text-slate-200 bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2">
                  {session.notes}
                </div>
              )}
            </section>

            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-base font-semibold">Új szett hozzáadása</h3>
              <form onSubmit={handleAddSet} className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">Gyakorlat</label>
                    <select
                      value={exerciseId}
                      onChange={(event) =>
                        setExerciseId(event.target.value === "" ? "" : Number(event.target.value))
                      }
                      className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50"
                      required
                    >
                      <option value="">Válassz gyakorlatot...</option>
                      {exercises.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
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
                        min="0"
                        value={weight}
                        onChange={(event) => setWeight(event.target.value)}
                        className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-400">Ismétlés</label>
                      <input
                        type="number"
                        min="1"
                        value={reps}
                        onChange={(event) => setReps(event.target.value)}
                        className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-400">RIR</label>
                      <input
                        type="number"
                        min="0"
                        value={rir}
                        onChange={(event) => setRir(event.target.value)}
                        className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-400">Megjegyzés (opcionális)</label>
                  <textarea
                    value={setNotes}
                    onChange={(event) => setSetNotes(event.target.value)}
                    rows={2}
                    className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingSet || exerciseId === ""}
                  className="w-full sm:w-auto px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold text-sm hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed"
                >
                  {savingSet ? "Mentés..." : "Szett hozzáadása"}
                </button>
              </form>
            </section>

            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-base font-semibold">Rögzített szettek</h3>

              {sets.length === 0 ? (
                <p className="text-sm text-slate-400">Még nincs szett ebben az edzésben.</p>
              ) : (
                <div className="space-y-4">
                  {setsByExercise.map(([exerciseKey, groupSets]) => (
                    <div
                      key={exerciseKey}
                      className="border border-slate-800 rounded-xl p-3 bg-slate-950/50"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-semibold text-sm text-emerald-400">
                          {exerciseNameById.get(exerciseKey) ?? `Gyakorlat #${exerciseKey}`}
                        </h4>
                        <span className="text-xs text-slate-500">{groupSets.length} szett</span>
                      </div>

                      <ul className="space-y-1 text-sm text-slate-200">
                        {groupSets.map((setItem) => (
                          <li
                            key={setItem.id}
                            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 border-b border-slate-800/80 pb-1 last:border-b-0 last:pb-0"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                              <span className="font-medium">
                                {setItem.weight} kg × {setItem.reps} ism.
                              </span>
                              {setItem.rir !== null && (
                                <span className="text-slate-400">RIR: {setItem.rir}</span>
                              )}
                              {setItem.notes && <span className="text-slate-300">- {setItem.notes}</span>}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteSet(setItem.id)}
                              disabled={deletingSetId === setItem.id}
                              className="self-start text-[11px] mt-1 sm:mt-0 px-2 py-1 rounded bg-red-600 hover:bg-red-500 disabled:bg-red-900 disabled:cursor-not-allowed"
                            >
                              {deletingSetId === setItem.id ? "Törlés..." : "Törlés"}
                            </button>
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
