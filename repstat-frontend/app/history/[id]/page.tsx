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
          { auth: true, cache: "no-store" }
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
        <p className="text-slate-400 text-sm">Betöltés...</p>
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
          <div className="flex items-center gap-2 mb-2">
            <button
              onClick={() => router.push("/history")}
              className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
              </svg>
            </button>
            <div className="flex-1 flex justify-between items-center">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {detail.session.plan_name
                  ? `${detail.session.plan_name}${detail.session.day_name ? ` - ${detail.session.day_name}` : ""}`
                  : "Szabad edzés"}
              </h2>
              <p className="text-slate-400 text-xs">
                {new Date(detail.session.session_date).toLocaleDateString("hu-HU", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {groupedSets.map((group, idx) => (
            <div key={idx} className="space-y-2">
              <h3 className="font-semibold text-slate-700 dark:text-slate-200">{group.name}</h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-slate-500 uppercase bg-slate-50 dark:bg-slate-900/50">
                    <tr>
                      <th className="px-3 py-2 w-10">#</th>
                      <th className="px-3 py-2">Súly</th>
                      <th className="px-3 py-2">Ism.</th>
                      <th className="px-3 py-2 text-right">RIR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {group.sets.map((set, sIdx) => (
                      <tr key={set.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="px-3 py-2 font-mono text-slate-500">{sIdx + 1}</td>
                        <td className="px-3 py-2 font-medium text-emerald-700 dark:text-emerald-300">
                          {set.weight !== null ? `${set.weight} kg` : "-"}
                        </td>
                        <td className="px-3 py-2 text-blue-700 dark:text-blue-300">
                          {set.reps !== null ? set.reps : "-"}
                        </td>
                        <td className="px-3 py-2 text-yellow-700 dark:text-yellow-300 text-right">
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
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-400 mb-2">Jegyzetek</h3>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-300 italic">
              {detail.session.notes}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
