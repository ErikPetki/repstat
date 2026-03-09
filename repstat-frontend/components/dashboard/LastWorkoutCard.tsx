"use client";

import Link from "next/link";

export interface LastWorkoutSummary {
  id: number;
  session_date: string;
  plan_name?: string | null;
  day_name?: string | null;
  volume: number;
  pr_count: number;
  exercise_count: number;
  next_plan_id?: number | null;
  next_day_id?: number | null;
  next_day_name?: string | null;
}

function getRelativeTime(dateStr: string) {
  const date = new Date(dateStr);
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - date.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Ma";
  if (diffDays === 1) return "Tegnap";
  if (diffDays < 7) return `${diffDays} napja`;
  return date.toLocaleDateString("hu-HU", { month: "short", day: "numeric" });
}

interface LastWorkoutCardProps {
  summary: LastWorkoutSummary | null;
  isLoading: boolean;
}
export function LastWorkoutCard({ summary, isLoading }: LastWorkoutCardProps) {
  if (isLoading) {
    return (
      <div className="space-y-3 animate-pulse">
         <div className="flex justify-between">
             <div className="space-y-2">
                 <div className="h-3 w-20 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]" />
                 <div className="h-5 w-40 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]" />
             </div>
             <div className="h-8 w-20 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]" />
         </div>
         <div className="flex gap-8 pt-1">
            <div className="space-y-1">
                <div className="h-2 w-12 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]" />
                <div className="h-4 w-16 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]" />
            </div>
            <div className="space-y-1">
                <div className="h-2 w-12 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]" />
                <div className="h-4 w-10 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]" />
            </div>
         </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="text-sm app-muted py-2">
        <p className="mb-2">Még nincs rögzített edzésed.</p>
        <Link href="/planner" className="text-[var(--accent)] hover:underline font-medium">
          Első edzés indítása
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-gradient-to-br from-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] to-transparent p-4 relative overflow-hidden">
      <div className="flex justify-between items-start mb-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)] mb-0.5">
            {getRelativeTime(summary.session_date)}
          </p>
          <h3 className="text-base font-bold text-[var(--foreground)]">
            {summary.plan_name ? `${summary.plan_name} ${summary.day_name ? `- ${summary.day_name}` : ""}` : "Szabad edzés"}
          </h3>
        </div>
        
        <Link
            href={`/history/${summary.id}?from=dashboard`}
            className="text-xs font-semibold text-[var(--foreground)] border border-[var(--border)] px-3 py-1.5 rounded-lg hover:bg-[var(--surface)] transition-colors"
        >
            Részletek
        </Link>
      </div>

      <div className="flex items-center gap-6">
        <div>
          <p className="text-[10px] app-muted uppercase tracking-wider font-semibold block mb-0.5">Volumen</p>
          <p className="text-sm font-bold text-[var(--foreground)]">{Math.round(summary.volume).toLocaleString("hu-HU")} kg</p>
        </div>
        <div>
          <p className="text-[10px] app-muted uppercase tracking-wider font-semibold block mb-0.5">Gyakorlatok</p>
          <p className="text-sm font-bold text-[var(--foreground)]">{summary.exercise_count} db</p>
        </div>
        {summary.pr_count > 0 && (
            <div>
                <p className="text-[10px] app-muted uppercase tracking-wider font-semibold block mb-0.5">Rekordok</p>
                <p className="text-sm font-bold text-amber-500">{summary.pr_count} PR</p>
            </div>
        )}
      </div>
    </div>
  );
}
