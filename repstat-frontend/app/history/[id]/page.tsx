"use client";

import { useState, useEffect, useMemo, Fragment } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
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
  const searchParams = useSearchParams();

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

  const flatSets = useMemo(() => {
    if (!detail) return [];
    const counters = new Map<number, number>();
    
    // 1. lépés: Sorszámok és alap adatok
    const setsWithIndex = detail.sets.map((set) => {
      const count = (counters.get(set.exercise_id) || 0) + 1;
      counters.set(set.exercise_id, count);
      return { ...set, displayIndex: count };
    });

    // 2. lépés: rowSpan és groupIndex számítása
    const result: (typeof setsWithIndex[0] & { groupIndex: number; isGroupStart: boolean })[] = [];
    let currentExerciseId = -1;
    let groupIndex = -1;

    for (let i = 0; i < setsWithIndex.length; i++) {
      const set = setsWithIndex[i];
      let isGroupStart = false;
      if (set.exercise_id !== currentExerciseId) {
        currentExerciseId = set.exercise_id;
        groupIndex++;
        isGroupStart = true;
      }
      result.push({ ...set, groupIndex, isGroupStart });
    }

    return result;
  }, [detail]);

  const handleBack = () => {
    const from = searchParams.get("from");
    if (from === "dashboard") {
      router.push("/dashboard");
    } else {
      router.push("/history");
    }
  };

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
        <div className="pb-4 relative">
          <button
            onClick={handleBack}
            className="absolute left-0 top-1 p-2 -ml-2 app-muted hover:text-[var(--foreground)] transition-colors z-10"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
            </svg>
          </button>
          
          <button 
            onClick={handleBack}
            className="text-center w-full px-8 block hover:opacity-80 transition-opacity"
          >
            <h2 className="text-2xl font-bold text-[var(--foreground)] mb-1">
              {detail.session.day_name || (detail.session.plan_name ? detail.session.plan_name : "Szabad edzés")}
            </h2>
            <div className="flex items-center justify-center gap-3 text-[10px] font-bold uppercase tracking-wider app-muted">
              {detail.session.plan_name && detail.session.day_name && (
                <>
                  <span>{detail.session.plan_name}</span>
                  <div className="w-px h-3 bg-[var(--border)]" />
                </>
              )}
              <span>{new Date(detail.session.session_date).toLocaleDateString("hu-HU", {
                year: "numeric",
                month: "short",
                day: "numeric",
              })}</span>
            </div>
          </button>
        </div>

        <div className="space-y-6">
          <div className="overflow-hidden rounded-xl bg-gradient-to-br from-emerald-500/10 to-transparent p-4 border border-[var(--border)]/50 shadow-sm">
            <table className="w-full text-sm">
              <tbody>
                {flatSets.map((set, idx) => {
                  let dotColor = "bg-[var(--border)]";
                  
                  if (set.rir === 0) {
                    dotColor = "bg-red-500";
                  } else if (set.rir === 1 || set.rir === 2) {
                    dotColor = "bg-amber-500";
                  } else if (set.rir !== null && set.rir >= 3) {
                    dotColor = "bg-emerald-500";
                  }

                  return (
                    <Fragment key={set.id}>
                      {set.isGroupStart && (
                        <tr>
                          <td colSpan={4} className={`px-2 pb-2 text-left font-bold text-[var(--foreground)] text-base ${idx === 0 ? "pt-0" : "pt-6"}`}>
                            {set.exercise_name || "Gyakorlat"}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="px-2 py-1.5 text-left font-mono text-xs app-muted">
                        #{set.displayIndex}
                      </td>
                      <td className="px-2 py-1.5 text-left font-medium text-[var(--foreground)]">
                        {set.weight !== null ? `${set.weight} kg` : "-"}
                      </td>
                      <td className="px-2 py-1.5 text-center font-medium text-[var(--foreground)]">
                        {set.reps !== null ? `${set.reps} ism` : "-"}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <span className="font-medium text-[var(--foreground)]">
                            {set.rir !== null ? set.rir : "-"}
                          </span>
                          {set.rir !== null && (
                            <div className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                          )}
                        </div>
                      </td>
                    </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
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
