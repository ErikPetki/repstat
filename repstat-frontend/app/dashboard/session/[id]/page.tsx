"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";

interface WorkoutSession {
  id: number;
  session_date: string;
  notes: string | null;
  plan_name?: string | null;
  day_name?: string | null;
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
  const [isEditing, setIsEditing] = useState(false);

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
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-900 text-slate-200"
          >
            ← Vissza
          </button>
          <button
            type="button"
            onClick={() => setIsEditing(!isEditing)}
            className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${isEditing ? "bg-emerald-600 border-emerald-500 text-white" : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"}`}
          >
            {isEditing ? "Kész" : "Szerkesztés"}
          </button>
        </div>

        {error && (
          <p className="text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {loading || !session ? (
          <p className="text-slate-400 text-sm">Betöltés...</p>
        ) : (
          <>
            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-1 shadow-lg">
              <h1 className="text-xl font-bold text-white">
                {session.plan_name ? `${session.plan_name} ${session.day_name ? `- ${session.day_name}` : ""}` : "Szabad edzés"}
              </h1>
              <p className="text-sm text-slate-400">
                {new Date(session.session_date).toLocaleDateString()} &bull; {new Date(session.session_date).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
              </p>
              {session.notes && (
                <div className="text-sm text-slate-200 bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2">
                  {session.notes}
                </div>
              )}
            </section>

            {sets.length === 0 ? (
              <div className="text-center py-8 text-slate-500 bg-slate-900/50 rounded-2xl border border-slate-800 border-dashed">
                Még nincs rögzített szett ebben az edzésben.
              </div>
            ) : (
              <div className="space-y-4">
                {setsByExercise.map(([exerciseKey, groupSets]) => (
                  <div
                    key={exerciseKey}
                    className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm"
                  >
                    <div className="bg-slate-800/50 px-4 py-3 flex justify-between items-center border-b border-slate-800">
                      <h3 className="font-bold text-slate-100">
                        {exerciseNameById.get(exerciseKey) ?? `Gyakorlat #${exerciseKey}`}
                      </h3>
                      <span className="text-xs font-mono text-slate-500 bg-slate-900 px-2 py-1 rounded">
                        {groupSets.length} szett
                      </span>
                    </div>
                    
                    <div className="p-2">
                      {groupSets.map((setItem, idx) => (
                        <div
                          key={setItem.id}
                          className={`flex items-center justify-between p-2 rounded-lg ${idx % 2 === 0 ? 'bg-transparent' : 'bg-slate-950/30'}`}
                        >
                          <div className="flex items-center gap-3 text-sm">
                            <span className="font-mono text-slate-500 w-4 text-right">{idx + 1}.</span>
                            <div className="flex items-baseline gap-2">
                              <span className="font-bold text-white text-base">{setItem.weight} <span className="text-xs font-normal text-slate-500">kg</span></span>
                              <span className="text-slate-600">×</span>
                              <span className="font-bold text-white text-base">{setItem.reps} <span className="text-xs font-normal text-slate-500">ism.</span></span>
                              
                              {setItem.rir !== null && (
                                <span className="ml-2 text-xs text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">@{setItem.rir}</span>
                              )}
                            </div>
                            {setItem.notes && <span className="text-xs text-slate-500 italic ml-2">- {setItem.notes}</span>}
                          </div>

                          {isEditing && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSet(setItem.id)}
                              disabled={deletingSetId === setItem.id}
                              className="text-red-500 hover:text-red-400 p-2 transition-colors"
                              title="Törlés"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                              </svg>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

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
          </>
        )}
      </div>

    </AppShell>
  );
}
