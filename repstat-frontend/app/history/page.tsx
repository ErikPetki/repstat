"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";

interface WorkoutSessionRead {
  id: number;
  session_date: string;
  notes: string | null;
  plan_name?: string | null;
  day_name?: string | null;
}

export default function HistoryPage() {
  const [sessions, setSessions] = useState<WorkoutSessionRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  async function loadHistory() {
    try {
      setLoading(true);
      const data = await apiFetch<WorkoutSessionRead[]>("/workouts/sessions", {
        auth: true,
        cache: "no-store",
      });
      setSessions(data);
    } catch (err) {
      console.error("Nem sikerült betölteni az edzéstörténetet", err);
      setError("Hiba történt az edzéstörténet betöltése közben.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function handleDeleteSession(sessionId: number) {
    if (!confirm("Biztosan törlöd ezt az edzést? Ezt nem lehet visszavonni."))
      return;

    try {
      await apiFetch(`/workouts/sessions/${sessionId}`, {
        method: "DELETE",
        auth: true,
      });
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (err) {
      console.error("Nem sikerült törölni az edzést.", err);
      setError("Hiba történt az edzés törlése közben.");
    }
  }

  const filteredSessions = sessions.filter((session) => {
    const term = searchTerm.toLowerCase();
    const name = (
      session.plan_name
        ? `${session.plan_name}${session.day_name ? ` - ${session.day_name}` : ""}`
        : "Szabad edzés"
    ).toLowerCase();
    const date = new Date(session.session_date).toLocaleDateString("hu-HU").toLowerCase();
    return name.includes(term) || date.includes(term);
  });

  return (
    <AppShell title="Edzéstörténet">
      {error && (
        <p className="mb-4 text-sm text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-slate-400 text-sm">Betöltés...</p>
      ) : (
        <div className="space-y-4">
          <input
            type="text"
            placeholder="Keresés..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-lg px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
          />

          {filteredSessions.length === 0 ? (
            <p className="text-slate-500 text-center py-8">
              {searchTerm ? "Nincs találat." : "Nincsenek még rögzített edzéseid."}
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredSessions.map((session) => (
                <li
                  key={session.id}
                  className="group flex items-center justify-between px-3 py-3 text-sm hover:bg-slate-100 dark:hover:bg-slate-900/50 transition-colors"
                >
                  <Link
                    href={`/history/${session.id}`}
                    className="flex-1 flex items-center justify-between mr-3"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {session.plan_name
                        ? `${session.plan_name}${
                            session.day_name ? ` - ${session.day_name}` : ""
                          }`
                        : "Szabad edzés"}
                    </span>
                    <span className="text-xs text-slate-500">
                      {new Date(session.session_date).toLocaleDateString(
                        "hu-HU",
                        {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        }
                      )}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      handleDeleteSession(session.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity p-1 -mr-1 rounded-full hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400"
                    title="Edzés törlése"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                      className="w-4 h-4"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.134-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.067-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"
                      />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </AppShell>
  );
}
