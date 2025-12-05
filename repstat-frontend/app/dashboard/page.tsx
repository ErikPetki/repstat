"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, getToken, clearToken } from "@/lib/api";

interface WorkoutSession {
    id: number;
    session_date: string;
    notes: string | null;
}

export default function DashboardPage() {
    const router = useRouter();

    const [sessions, setSessions] = useState<WorkoutSession[]>([]);
    const [loading, setLoading] = useState(true);
    const [creating, setCreating] = useState(false);
    const [deletingSessionId, setDeletingSessionId] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Sessionök betöltése
    useEffect(() => {
        const token = getToken();
        if (!token) {
            router.push("/login");
            return;
        }

        async function loadSessions() {
            try {
                setError(null);
                setLoading(true);

                const data = await apiFetch<WorkoutSession[]>("/workouts/sessions", {
                    auth: true,
                });

                setSessions(data);
            } catch (err) {
                console.error(err);
                setError("Nem sikerült betölteni az edzéseket.");
                clearToken();
                router.push("/login");
            } finally {
                setLoading(false);
            }
        }

        loadSessions();
    }, [router]);

    // Új session létrehozása (üres edzésnap)
    async function handleCreateSession() {
        try {
            setCreating(true);
            setError(null);

            const created = await apiFetch<WorkoutSession>("/workouts/sessions", {
                method: "POST",
                auth: true,
                body: {
                    notes: null, // vagy később: "Auto-created from dashboard"
                },
            });

            setSessions((prev) => [created, ...prev]);
        } catch (err) {
            console.error(err);
            setError("Nem sikerült új edzést létrehozni.");
        } finally {
            setCreating(false);
        }
    }

    // Üres session törlése
    async function handleDeleteSession(id: number) {
        if (
            !confirm(
                "Biztosan törlöd ezt az edzést? Csak olyan session törölhető, amelyikben nincs szett."
            )
        ) {
            return;
        }

        try {
            setDeletingSessionId(id);
            setError(null);

            await apiFetch<void>(`/workouts/sessions/${id}`, {
                method: "DELETE",
                auth: true,
            });

            // Ha sikerült, vegyük ki a listából
            setSessions((prev) => prev.filter((s) => s.id !== id));
        } catch (err) {
            console.error(err);
            setError("Nem sikerült törölni az edzést. Lehet, hogy vannak benne szettek.");
        } finally {
            setDeletingSessionId(null);
        }
    }

    return (
        <div className="min-h-screen bg-slate-950 text-white p-6">
            <header className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold">RepStat Dashboard</h1>
                <div className="flex gap-3">
                    <button
                        onClick={() => router.push("/exercises")}
                        className="px-3 py-2 rounded-lg bg-slate-800 text-sm hover:bg-slate-700"
                    >
                        Gyakorlatok &amp; izomcsoportok
                    </button>
                    <button
                        onClick={handleCreateSession}
                        disabled={creating}
                        className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed"
                    >
                        {creating ? "Létrehozás..." : "Új edzés naplózása"}
                    </button>
                </div>
            </header>

            {error && (
                <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
                    {error}
                </p>
            )}

            {loading ? (
                <p>Betöltés...</p>
            ) : sessions.length === 0 ? (
                <p className="text-slate-400">
                    Még nincs egy edzésed sem. Hozz létre egyet fent! 💪
                </p>
            ) : (
                <ul className="space-y-3">
                    {sessions.map((s) => (
                        <li
                            key={s.id}
                            onClick={() => router.push(`/dashboard/session/${s.id}`)}
                            className="p-4 bg-slate-800 rounded-xl flex items-start justify-between gap-3 cursor-pointer hover:bg-slate-700 transition"
                        >
                            <div>
                                <p className="font-semibold">Session #{s.id}</p>
                                <p className="text-sm text-slate-400">
                                    {new Date(s.session_date).toLocaleString()}
                                </p>
                                {s.notes && (
                                    <p className="text-sm text-slate-200 mt-1">{s.notes}</p>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation(); // ne triggerelje a li onClick-jét
                                    handleDeleteSession(s.id);
                                }}
                                disabled={deletingSessionId === s.id}
                                className="text-xs px-3 py-1 rounded bg-red-600 hover:bg-red-500 disabled:bg-red-900 disabled:cursor-not-allowed"
                            >
                                {deletingSessionId === s.id ? "Törlés..." : "Törlés"}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}



