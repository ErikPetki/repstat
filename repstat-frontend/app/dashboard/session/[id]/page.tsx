"use client";

import { useEffect, useMemo, useState, FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, getToken, clearToken } from "@/lib/api";

interface WorkoutSession {
  id: number;
  session_date: string;
  notes: string | null;
  // ha nálad külön jön a sets endpointból, ezt nyugodtan kiveheted
  sets?: WorkoutSet[];
}

interface WorkoutSet {
  id: number;
  exercise_name: string; // ha exercise_id van, át tudod írni
  weight: number | null;
  reps: number | null;
  rir: number | null;
  notes: string | null;
}

export default function SessionDetailPage() {
  const params = useParams();
  const router = useRouter();

  const sessionId = Number(params?.id);

  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [sets, setSets] = useState<WorkoutSet[]>([]);

  const [loading, setLoading] = useState(true);
  const [savingSet, setSavingSet] = useState(false);
  const [deletingSetId, setDeletingSetId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // új set form state
  const [exerciseName, setExerciseName] = useState("");
  const [weight, setWeight] = useState<string>("");
  const [reps, setReps] = useState<string>("");
  const [rir, setRir] = useState<string>("");
  const [setNotes, setSetNotes] = useState("");

  // session + setek betöltése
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

    async function loadSession() {
      try {
        setError(null);
        setLoading(true);

        // ⚠️ Ha nálad más az endpoint, itt módosíts:
        const sessionData = await apiFetch<WorkoutSession>(
          `/workouts/sessions/${sessionId}`,
          { auth: true }
        );

        setSession(sessionData);

        if (Array.isArray(sessionData.sets)) {
          setSets(sessionData.sets);
        } else {
          // ha külön endpointod van a szettekre, itt hívd meg:
          // const setsData = await apiFetch<WorkoutSet[]>(`/workouts/sessions/${sessionId}/sets`, { auth: true });
          // setSets(setsData);
        }
      } catch (err) {
        console.error(err);
        setError("Nem sikerült betölteni az edzés adatait.");
        clearToken();
        router.push("/login");
      } finally {
        setLoading(false);
      }
    }

    loadSession();
  }, [router, sessionId]);

  // szettek csoportosítása gyakorlat szerint
  const setsByExercise = useMemo(() => {
    const map = new Map<string, WorkoutSet[]>();
    for (const s of sets) {
      const key = s.exercise_name || "Ismeretlen gyakorlat";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return Array.from(map.entries());
  }, [sets]);

  // új set mentése
  async function handleAddSet(e: FormEvent) {
    e.preventDefault();
    if (!exerciseName.trim()) return;

    try {
      setSavingSet(true);
      setError(null);

      // ⚠️ Endpoint & body-t igazítsd a backendhez
      const payload = {
        exercise_name: exerciseName.trim(),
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

      setSets((prev) => [...prev, created]);

      // form ürítése
      setExerciseName("");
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

  // set törlése
  async function handleDeleteSet(id: number) {
    if (!confirm("Biztosan törlöd ezt a szettet?")) return;

    try {
      setDeletingSetId(id);
      setError(null);

      // ⚠️ Endpointot igazítsd:
      await apiFetch<void>(`/workouts/sets/${id}`, {
        method: "DELETE",
        auth: true,
      });

      setSets((prev) => prev.filter((s) => s.id !== id));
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
        <p className="text-sm text-red-400">
          Érvénytelen session azonosító az URL-ben.
        </p>
      </AppShell>
    );
  }

  const title = session
    ? `Edzés #${session.id}`
    : `Edzés #${sessionId}`;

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
            {/* Session meta adatok */}
            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-slate-100">
                    {new Date(session.session_date).toLocaleString()}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Edzés dátuma & időpontja
                  </p>
                </div>
              </div>

              {session.notes && (
                <div className="mt-2 text-sm text-slate-200 bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2">
                  {session.notes}
                </div>
              )}
            </section>

            {/* Új set hozzáadása */}
            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-base font-semibold">Új szett hozzáadása</h3>
              <form
                onSubmit={handleAddSet}
                className="space-y-3"
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">
                      Gyakorlat neve
                    </label>
                    <input
                      type="text"
                      value={exerciseName}
                      onChange={(e) => setExerciseName(e.target.value)}
                      placeholder="Pl. Bench Press"
                      className="w-full rounded-lg px-3 py-2 bg-slate-950 border border-slate-700 text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    />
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
                  disabled={savingSet || !exerciseName.trim()}
                  className="w-full sm:w-auto px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold text-sm hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed"
                >
                  {savingSet ? "Mentés..." : "Szett hozzáadása"}
                </button>
              </form>
            </section>

            {/* Szettek listája – gyakorlat szerint csoportosítva */}
            <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-base font-semibold">Rögzített szettek</h3>

              {sets.length === 0 ? (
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
                            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 border-b border-slate-800/80 pb-1 last:border-b-0 last:pb-0"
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
                                <span className="text-slate-400">
                                  RIR: {s.rir}
                                </span>
                              )}

                              {s.notes && (
                                <span className="text-slate-300">
                                  – {s.notes}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteSet(s.id)}
                              disabled={deletingSetId === s.id}
                              className="self-start text-[11px] mt-1 sm:mt-0 px-2 py-1 rounded bg-red-600 hover:bg-red-500 disabled:bg-red-900 disabled:cursor-not-allowed"
                            >
                              {deletingSetId === s.id ? "Törlés..." : "Törlés"}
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



