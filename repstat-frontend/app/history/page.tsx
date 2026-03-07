"use client";

import { useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";
import { SwipeRevealRow } from "@/components/ui/SwipeRevealRow";
import { useDataContext } from "@/contexts/DataProvider";

export default function HistoryPage() {
  const { sessions, loadingSessions, refreshSessions } = useDataContext();
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [openSwipeId, setOpenSwipeId] = useState<number | null>(null);

  async function handleDeleteSession(sessionId: number) {
    if (!confirm("Biztosan törlöd ezt az edzést? Ezt nem lehet visszavonni."))
      return;

    try {
      await apiFetch(`/workouts/sessions/${sessionId}`, {
        method: "DELETE",
        auth: true,
      });
      refreshSessions();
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

      {loadingSessions ? (
        <div className="h-5 w-24 rounded bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" aria-hidden="true" />
      ) : (
        <div className="space-y-4">
          <input
            type="text"
            placeholder="Keresés..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="app-input text-sm"
          />

          {filteredSessions.length === 0 ? (
            <p className="app-muted text-center py-8">
              {searchTerm ? "Nincs találat." : "Nincsenek még rögzített edzéseid."}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {filteredSessions.map((session) => (
                <li
                  key={session.id}
                  className="overflow-hidden"
                >
                  <SwipeRevealRow
                    rowId={session.id}
                    openRowId={openSwipeId}
                    setOpenRowId={setOpenSwipeId}
                    onDelete={() => handleDeleteSession(session.id)}
                  >
                    <Link
                      href={`/history/${session.id}`}
                      className="flex items-center justify-between w-full px-3 py-4 text-sm hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)] transition-colors"
                    >
                      <span className="font-semibold text-[var(--foreground)]">
                        {session.plan_name
                          ? `${session.plan_name}${
                              session.day_name ? ` - ${session.day_name}` : ""
                            }`
                          : "Szabad edzés"}
                      </span>
                      <span className="text-xs app-muted">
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
                  </SwipeRevealRow>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </AppShell>
  );
}
