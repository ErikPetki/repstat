"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter, useParams } from "next/navigation";
import { apiFetch, getToken, clearToken } from "@/lib/api";

interface SessionInfo {
    id: number;
    session_date: string;
    notes: string | null;
    plan_id: number | null;
    day_id: number | null;
}

interface SessionSet {
    id: number;
    session_id: number;
    exercise_id: number;
    exercise_name: string;
    set_index: number;
    weight: number;
    reps: number;
    rir: number | null;
    notes: string | null;
}

interface SessionDetailResponse {
    session: SessionInfo;
    sets: SessionSet[];
}

interface Exercise {
    id: number;
    name: string;
    muscle_group_id: number;
}

export default function SessionDetailPage() {
    const router = useRouter();
    const params = useParams();

    const [data, setData] = useState<SessionDetailResponse | null>(null);
    const [exercises, setExercises] = useState<Exercise[]>([]);

    const [loading, setLoading] = useState(true);
    const [loadingExercises, setLoadingExercises] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Új szett form állapotok
    const [selectedExerciseId, setSelectedExerciseId] = useState<number | "">("");
    const [weight, setWeight] = useState<string>("");
    const [reps, setReps] = useState<string>("");
    const [rir, setRir] = useState<string>("");
    const [notes, setNotes] = useState<string>("");
    const [savingSet, setSavingSet] = useState(false);
    const [editingSetId, setEditingSetId] = useState<number | null>(null);
    const [deletingSetId, setDeletingSetId] = useState<number | null>(null);


    const id = params?.id as string | undefined;

    // Session + sets betöltés
    useEffect(() => {
        const token = getToken();
        if (!token) {
            router.push("/login");
            return;
        }

        if (!id) {
            setError("Hiányzó session ID");
            setLoading(false);
            return;
        }

        async function loadDetail() {
            try {
                setError(null);
                const detail = await apiFetch<SessionDetailResponse>(
                    `/workouts/sessions/${id}/detail`,
                    { auth: true }
                );
                setData(detail);
            } catch (err: any) {
                console.error(err);
                setError("Nem sikerült betölteni az edzés részleteit.");
                clearToken();
                router.push("/login");
            } finally {
                setLoading(false);
            }
        }

        loadDetail();
    }, [id, router]);

    // Gyakorlatok betöltése
    useEffect(() => {
        const token = getToken();
        if (!token) return;

        async function loadExercises() {
            try {
                setLoadingExercises(true);
                const ex = await apiFetch<Exercise[]>("/exercises", { auth: true });
                setExercises(ex);
            } catch (err) {
                console.error(err);
                // itt most nem dobjuk ki loginra, csak nincs dropdown
            } finally {
                setLoadingExercises(false);
            }
        }

        loadExercises();
    }, []);

    async function handleSaveSet(e: FormEvent) {
        e.preventDefault();
        if (!id) return;
        if (selectedExerciseId === "" || !weight || !reps) return;

        try {
            setSavingSet(true);
            setError(null);

            const body: any = {
                exercise_id: selectedExerciseId,
                weight: Number(weight),
                reps: Number(reps),
            };

            if (rir !== "") {
                body.rir = Number(rir);
            } else {
                body.rir = null;
            }

            body.notes = notes.trim() !== "" ? notes.trim() : null;

            let saved: SessionSet;

            if (editingSetId === null) {
                // Új szett (POST)
                saved = await apiFetch<SessionSet>(
                    `/workouts/sessions/${id}/sets`,
                    {
                        method: "POST",
                        auth: true,
                        body,
                    }
                );

                // új szett hozzáfűzése
                setData((prev) =>
                    prev
                        ? {
                            ...prev,
                            sets: [...prev.sets, saved],
                        }
                        : prev
                );
            } else {
                // Meglévő szett frissítése (PUT)
                saved = await apiFetch<SessionSet>(
                    `/workouts/sessions/${id}/sets/${editingSetId}`,
                    {
                        method: "PUT",
                        auth: true,
                        body,
                    }
                );

                // listában frissítjük
                setData((prev) =>
                    prev
                        ? {
                            ...prev,
                            sets: prev.sets.map((s) => (s.id === saved.id ? saved : s)),
                        }
                        : prev
                );
            }

            // form reset
            setSelectedExerciseId("");
            setWeight("");
            setReps("");
            setRir("");
            setNotes("");
            setEditingSetId(null);
        } catch (err) {
            console.error(err);
            setError("Nem sikerült menteni a szettet.");
        } finally {
            setSavingSet(false);
        }
    }

    async function handleDeleteSet(setId: number) {
  if (!id) return;
  if (!confirm("Biztosan törlöd ezt a szettet?")) return;

  try {
    setError(null);
    setDeletingSetId(setId);
    await apiFetch<void>(
      `/workouts/sessions/${id}/sets/${setId}`,
      {
        method: "DELETE",
        auth: true,
      }
    );

    setData((prev) =>
      prev
        ? {
            ...prev,
            sets: prev.sets.filter((s) => s.id !== setId),
          }
        : prev
    );

    // ha épp ezt szerkesztetted, töröljük a form állapotot
    if (editingSetId === setId) {
      setEditingSetId(null);
      setSelectedExerciseId("");
      setWeight("");
      setReps("");
      setRir("");
      setNotes("");
    }
  } catch (err) {
    console.error(err);
    setError("Nem sikerült törölni a szettet.");
  } finally {
    setDeletingSetId(null);
  }
}


    if (loading) {
        return (
            <div className="min-h-screen bg-slate-950 text-white p-6">
                <p>Betöltés...</p>
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="min-h-screen bg-slate-950 text-white p-6">
                <button
                    onClick={() => router.push("/dashboard")}
                    className="mb-4 text-sm text-slate-300 hover:underline"
                >
                    ← Vissza a dashboardra
                </button>
                <p className="text-red-400">{error ?? "Ismeretlen hiba történt."}</p>
            </div>
        );
    }

    const { session, sets } = data;

    return (
        <div className="min-h-screen bg-slate-950 text-white p-6">
            <button
                onClick={() => router.push("/dashboard")}
                className="mb-4 text-sm text-slate-300 hover:underline"
            >
                ← Vissza a dashboardra
            </button>

            <h1 className="text-2xl font-bold mb-2">Edzés #{session.id}</h1>
            <p className="text-slate-400 mb-1">
                {new Date(session.session_date).toLocaleString()}
            </p>
            {session.notes && (
                <p className="text-slate-200 mb-4">Megjegyzés: {session.notes}</p>
            )}

            {/* Új szett form */}
            <section className="mb-6 bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <h2 className="text-lg font-semibold mb-3">Új szett hozzáadása</h2>

                {loadingExercises ? (
                    <p className="text-sm text-slate-400">Gyakorlatok betöltése...</p>
                ) : exercises.length === 0 ? (
                    <p className="text-sm text-slate-400">
                        Még nincs egy gyakorlatod sem. Először hozz létre párat az
                        „Exercises” oldalon.
                    </p>
                ) : (
                    <form onSubmit={handleSaveSet} className="grid gap-3 md:grid-cols-2">
                        <div className="md:col-span-2">
                            <label className="block text-sm mb-1 text-slate-300">
                                Gyakorlat
                            </label>
                            <select
                                value={selectedExerciseId}
                                onChange={(e) =>
                                    setSelectedExerciseId(
                                        e.target.value === "" ? "" : Number(e.target.value)
                                    )
                                }
                                className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                            >
                                <option value="">Válassz gyakorlatot...</option>
                                {exercises.map((ex) => (
                                    <option key={ex.id} value={ex.id}>
                                        {ex.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm mb-1 text-slate-300">Súly (kg)</label>
                            <input
                                type="number"
                                value={weight}
                                onChange={(e) => setWeight(e.target.value)}
                                className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                        </div>

                        <div>
                            <label className="block text-sm mb-1 text-slate-300">
                                Ismétlésszám
                            </label>
                            <input
                                type="number"
                                value={reps}
                                onChange={(e) => setReps(e.target.value)}
                                className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                        </div>

                        <div>
                            <label className="block text-sm mb-1 text-slate-300">RIR</label>
                            <input
                                type="number"
                                value={rir}
                                onChange={(e) => setRir(e.target.value)}
                                className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                        </div>

                        <div>
                            <label className="block text-sm mb-1 text-slate-300">
                                Jegyzet (opcionális)
                            </label>
                            <input
                                type="text"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                className="w-full rounded-lg px-3 py-2 bg-slate-950 text-white border border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                        </div>

                        <div className="md:col-span-2">
                            <button
                                type="submit"
                                disabled={
                                    savingSet || selectedExerciseId === "" || !weight || !reps
                                }
                                className="w-full md:w-auto px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed"
                            >
                                {savingSet
                                    ? "Mentés..."
                                    : editingSetId === null
                                        ? "Szett hozzáadása"
                                        : "Szett módosítása"}
                            </button>
                        </div>
                    </form>
                )}
            </section>

            {/* Szettek listája */}
            <section>
                <h2 className="text-lg font-semibold mb-3">Szttek</h2>

                {sets.length === 0 ? (
                    <p className="text-slate-400">
                        Ehhez az edzéshez még nincs rögzített szett.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {sets.map((set) => (
                            <div
                                key={set.id}
                                className="border border-slate-800 rounded-xl p-3 bg-slate-900/70"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="font-semibold">{set.exercise_name}</p>
                                        <p className="text-sm text-slate-300">
                                            Sorozat #{set.set_index} – {set.weight} kg × {set.reps} ismétlés
                                        </p>
                                        {set.rir !== null && (
                                            <p className="text-xs text-slate-400 mt-1">RIR: {set.rir}</p>
                                        )}
                                        {set.notes && (
                                            <p className="text-xs text-slate-300 mt-1">
                                                Jegyzet: {set.notes}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditingSetId(set.id);
                                                setSelectedExerciseId(set.exercise_id);
                                                setWeight(String(set.weight));
                                                setReps(String(set.reps));
                                                setRir(set.rir !== null ? String(set.rir) : "");
                                                setNotes(set.notes ?? "");
                                            }}
                                            className="text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
                                        >
                                            Szerk.
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteSet(set.id)}
                                            className="text-xs px-2 py-1 rounded bg-red-600 hover:bg-red-500"
                                        >
                                            Törlés
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}

