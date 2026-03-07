"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter, useParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";

interface WorkoutSet {
  id: number;
  exercise_id: number;
  exercise_name?: string;
  set_index: number;
  weight: number | null;
  reps: number | null;
  rir: number | null;
  notes: string | null;
}

interface WorkoutSessionDetail {
  session: {
    id: number;
    session_date: string;
    notes: string | null;
    plan_name?: string | null;
    day_name?: string | null;
  };
  sets: WorkoutSet[];
}

export default function HistoryDetailPage() {
  const params = useParams<{ id: string }>();
  const sessionId = Number(params.id);
  const router = useRouter();

  const [detail, setDetail] = useState<WorkoutSessionDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      if (isNaN(sessionId)) return;

      try {
        const data = await apiFetch<WorkoutSessionDetail>(
          `/workouts/sessions/${sessionId}/detail`,
          { auth: true }
        );
        setDetail(data);
      } catch (err) {
        console.error(err);
        router.push("/history");
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [sessionId, router]);

  const groupedSets = useMemo(() => {
    if (!detail) return [];
    const groups = new Map<number, { name: string; sets: WorkoutSet[] }>();

    detail.sets.forEach((set) => {
      if (!groups.has(set.exercise_id)) {
        groups.set(set.exercise_id, { name: set.exercise_name || "Gyakorlat", sets: [] });
      }
      groups.get(set.exercise_id)!.sets.push(set);
    });

    return Array.from(groups.values());
  }, [detail]);

  if (loading) {
    return (
      <AppShell title="Edzés részletei">
        <div className="h-5 w-24 rounded bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" aria-hidden="true" />
      </AppShell>
    );
  }

  if (!detail) {
    return (
      <AppShell title="Edzés részletei">
        <p className="text-slate-400 text-sm">Nem található az edzés.</p>
      </AppShell>
    );
  }

  return (
    <AppShell title="Edzés részletei">
      <div className="space-y-6">
        <div className="pb-4">
          <button
            onClick={() => router.push("/history")}
            className="w-full flex items-center gap-2 mb-2 text-left group"
          >
            <div className="app-muted group-hover:text-[var(--foreground)] transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
              </svg>
            </div>
            <div className="flex-1 flex justify-between items-center">
              <h2 className="text-lg font-semibold text-[var(--foreground)]">
                {detail.session.plan_name
                  ? `${detail.session.plan_name}${detail.session.day_name ? ` - ${detail.session.day_name}` : ""}`
                  : "Szabad edzés"}
              </h2>
              <p className="app-muted text-xs">
                {new Date(detail.session.session_date).toLocaleDateString("hu-HU", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </p>
            </div>
          </button>
        </div>

        <div className="space-y-4">
          {groupedSets.map((group, idx) => (
            <div key={idx} className="space-y-2">
              <h3 className="font-semibold text-[var(--foreground)]">{group.name}</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs app-muted uppercase bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)]">
                    <tr>
                      <th className="px-3 py-2 w-10">#</th>
                      <th className="px-3 py-2">Súly</th>
                      <th className="px-3 py-2">Ism.</th>
                      <th className="px-3 py-2 text-right">RIR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {group.sets.map((set, sIdx) => (
                      <tr key={set.id} className="hover:bg-[color:color-mix(in_oklab,var(--surface)_84%,transparent)]">
                        <td className="px-3 py-2 font-mono app-muted">{sIdx + 1}</td>
                        <td className="px-3 py-2 font-medium text-[var(--accent)]">
                          {set.weight !== null ? `${set.weight} kg` : "-"}
                        </td>
                        <td className="px-3 py-2 text-sky-500">
                          {set.reps !== null ? set.reps : "-"}
                        </td>
                        <td className="px-3 py-2 text-amber-500 text-right">
                          {set.rir !== null ? set.rir : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>

        {detail.session.notes && (
          <div className="pt-4 border-t border-[var(--border)]">
            <h3 className="text-sm font-semibold app-muted mb-2">Jegyzetek</h3>
            <div className="py-1 text-sm app-muted italic">
              {detail.session.notes}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
