"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, getToken, clearToken } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";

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
  const [deletingSessionId, setDeletingSessionId] = useState<number | null>(
    null
  );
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
          notes: null,
        },
      });

      // új session bekerül a lista elejére
      setSessions((prev) => [created, ...prev]);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült új edzést létrehozni.");
    } finally {
      setCreating(false);
    }
  }

  // Session törlése
  async function handleDeleteSession(id: number) {
    if (
      !confirm(
        "Biztosan törlöd ezt az edzést? A benne lévő szettek is törlődni fognak."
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

      setSessions((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      console.error(err);
      setError("Nem sikerült törölni az edzést.");
    } finally {
      setDeletingSessionId(null);
    }
  }

  return (
    <AppShell title="Dashboard">
      <div className="space-y-4">
        {/* Felső sor: quick actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-400">
              Utolsó edzéseid, gyors akciók.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => router.push("/exercises")}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-slate-200 hover:bg-slate-800"
            >
              Gyakorlatok &amp; izomcsoportok
            </button>
            <button
              onClick={() => router.push("/blocks")}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-slate-200 hover:bg-slate-800"
            >
              Edzés blokkok
            </button>
            <button
              onClick={handleCreateSession}
              disabled={creating}
              className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold text-sm hover:bg-emerald-400 disabled:bg-emerald-800 disabled:cursor-not-allowed"
            >
              {creating ? "Létrehozás..." : "Új edzés naplózása"}
            </button>
          </div>
        </div>

        {/* Hibaüzenet */}
        {error && (
          <p className="text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {/* Sessions lista */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <h2 className="text-lg font-semibold mb-3">Legutóbbi edzések</h2>

          {loading ? (
            <p className="text-slate-400">Betöltés...</p>
          ) : sessions.length === 0 ? (
            <p className="text-slate-400">
              Még nincs egy edzésed sem. Hozz létre egyet fent! 💪
            </p>
          ) : (
            <ul className="space-y-3">
              {sessions.map((s) => (
                <li
                  key={s.id}
                  onClick={() =>
                    router.push(`/dashboard/session/${s.id}`)
                  }
                  className="p-4 bg-slate-950 border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 cursor-pointer hover:border-emerald-500/50 hover:bg-slate-900 transition"
                >
                  <div>
                    <p className="font-semibold text-slate-100">
                      Session #{s.id}
                    </p>
                    <p className="text-sm text-slate-400">
                      {new Date(s.session_date).toLocaleString()}
                    </p>
                    {s.notes && (
                      <p className="text-sm text-slate-200 mt-1">
                        {s.notes}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSession(s.id);
                    }}
                    disabled={deletingSessionId === s.id}
                    className="self-start text-xs px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 disabled:bg-red-900 disabled:cursor-not-allowed"
                  >
                    {deletingSessionId === s.id ? "Törlés..." : "Törlés"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}





