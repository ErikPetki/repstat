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

      setSessions((prev) => [created, ...prev]);
    } catch (err) {
      console.error(err);
      setError("Nem sikerült új edzést létrehozni.");
    } finally {
      setCreating(false);
    }
  }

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

  const upcoming = sessions[0];
  const totalLogged = sessions.length;

  return (
    <AppShell title="Dashboard">
      <div className="space-y-6">
        <section className="grid gap-4 lg:grid-cols-3">
          <article className="lg:col-span-2 rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-950 p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-wide text-emerald-400">
                  Edzéstervező
                </p>
                <h2 className="text-2xl font-semibold text-white">
                  Következő edzés gyorsindító
                </h2>
                <p className="text-sm text-slate-400 max-w-xl">
                  Indíts egy új napot vagy folytasd a legutóbbit. Gyors linkek a gyakorlattárhoz és a blokk-szerkesztőhöz, hogy ne kelljen keresgélni.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleCreateSession}
                    disabled={creating}
                    className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-emerald-400 disabled:bg-emerald-800 disabled:text-emerald-200 disabled:cursor-not-allowed"
                  >
                    {creating ? "Létrehozás..." : "Új edzés naplózása"}
                  </button>
                  <button
                    onClick={() => router.push("/blocks")}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-emerald-400 hover:text-white"
                  >
                    Blokkok szerkesztése
                  </button>
                  <button
                    onClick={() => router.push("/exercises")}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-emerald-400 hover:text-white"
                  >
                    Gyakorlattár megnyitása
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 shadow-inner">
                <p className="text-xs uppercase tracking-wide text-slate-400">
                  Utolsó edzés
                </p>
                {loading ? (
                  <p className="text-sm text-slate-500">Betöltés...</p>
                ) : upcoming ? (
                  <div className="mt-2 space-y-1">
                    <p className="text-lg font-semibold text-white">
                      Session #{upcoming.id}
                    </p>
                    <p className="text-sm text-slate-400">
                      {new Date(upcoming.session_date).toLocaleString()}
                    </p>
                    {upcoming.notes && (
                      <p className="text-sm text-slate-300">{upcoming.notes}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">Még nincs naplózott edzésed.</p>
                )}
              </div>
            </div>
          </article>

          <div className="grid grid-cols-1 gap-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">
                Napi fókusz
              </p>
              <h3 className="mt-1 text-lg font-semibold text-white">Váll + hát</h3>
              <p className="text-sm text-slate-400">
                3 blokk javaslat, 45-60 perc, tartalmazza a bemelegítést is.
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-emerald-300">
                <span className="rounded-full bg-emerald-500/10 px-3 py-1 border border-emerald-500/30">
                  Húzódzkodás variáció
                </span>
                <span className="rounded-full bg-emerald-500/10 px-3 py-1 border border-emerald-500/30">
                  Oldalemelés szuperszett
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">Haladás</p>
              <div className="mt-2 text-2xl font-semibold text-white">
                {totalLogged} naplózott edzés
              </div>
              <p className="text-sm text-slate-400">
                Naprakész marad, és exportáld a statokat későbbre.
              </p>
              <button
                onClick={() => router.push("/dashboard/session")}
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-emerald-400"
              >
                Edzésnapok megnyitása
              </button>
            </div>
          </div>
        </section>

        <section className="grid gap-3 md:grid-cols-3">
          <article className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
            <h3 className="text-sm font-semibold text-white">Gyors műveletek</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-300">
              <li className="flex items-center justify-between">
                <span>Új blokk sablon</span>
                <button
                  className="rounded border border-slate-700 px-2 py-1 text-xs hover:border-emerald-400"
                  onClick={() => router.push("/blocks")}
                >
                  Megnyitás
                </button>
              </li>
              <li className="flex items-center justify-between">
                <span>Gyakorlat szerkesztése</span>
                <button
                  className="rounded border border-slate-700 px-2 py-1 text-xs hover:border-emerald-400"
                  onClick={() => router.push("/exercises")}
                >
                  Gyakorlatok
                </button>
              </li>
              <li className="flex items-center justify-between">
                <span>Export .csv</span>
                <button
                  className="rounded border border-slate-700 px-2 py-1 text-xs hover:border-emerald-400"
                  onClick={() => router.push("/dashboard/session")}
                >
                  Statisztika
                </button>
              </li>
            </ul>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
            <h3 className="text-sm font-semibold text-white">Edzésnapló tippek</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-300 list-disc list-inside">
              <li>Jegyzeteld a pihenőidőket és variációkat a session megnyitásakor.</li>
              <li>Használj blokkokat ismétlődő supersettekhez.</li>
              <li>Jelöld meg kedvenc gyakorlataid címkékkel (pl. eszköz, nehézség).</li>
            </ul>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4">
            <h3 className="text-sm font-semibold text-white">Következő lépések</h3>
            <p className="mt-2 text-sm text-slate-400">
              Használd a blokk és gyakorlattárat az edzésnapok gyorsabb feltöltéséhez, majd naplózd a sorozatokat valós időben.
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-emerald-500/10 px-3 py-1 border border-emerald-500/30 text-emerald-200">
                Drag & drop rendezés
              </span>
              <span className="rounded-full bg-emerald-500/10 px-3 py-1 border border-emerald-500/30 text-emerald-200">
                Progressz statisztika
              </span>
            </div>
          </article>
        </section>

        {error && (
          <p className="text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <h2 className="text-lg font-semibold mb-3">Legutóbbi edzések</h2>

          {loading ? (
            <p className="text-slate-400">Betöltés...</p>
          ) : sessions.length === 0 ? (
            <p className="text-slate-400">
              Még nincs egy edzésed sem. Hozz létre egyet fent! 💪
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {sessions.map((s) => (
                <li
                  key={s.id}
                  onClick={() => router.push(`/dashboard/session/${s.id}`)}
                  className="p-4 bg-slate-950 border border-slate-800 rounded-xl flex flex-col gap-3 cursor-pointer hover:border-emerald-500/50 hover:bg-slate-900 transition"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-100">
                        Session #{s.id}
                      </p>
                      <p className="text-sm text-slate-400">
                        {new Date(s.session_date).toLocaleString()}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-200 border border-emerald-500/30">
                      Naplózva
                    </span>
                  </div>

                  {s.notes && (
                    <p className="text-sm text-slate-200">{s.notes}</p>
                  )}

                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Részletek megnyitása</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSession(s.id);
                      }}
                      disabled={deletingSessionId === s.id}
                      className="rounded border border-red-500/40 px-3 py-1 text-red-200 hover:border-red-300 disabled:border-red-900 disabled:text-red-700"
                    >
                      {deletingSessionId === s.id ? "Törlés..." : "Törlés"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
