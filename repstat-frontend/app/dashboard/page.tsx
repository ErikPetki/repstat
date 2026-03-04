"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";

interface WorkoutSessionRead {
  id: number;
  session_date: string;
  notes: string | null;
  plan_name?: string | null;
  day_name?: string | null;
}

export default function DashboardPage() {
  const router = useRouter();
  const [lastSession, setLastSession] = useState<WorkoutSessionRead | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    async function loadLastSession() {
      try {
        const data = await apiFetch<WorkoutSessionRead[]>("/workouts/sessions", {
          auth: true,
          cache: "no-store",
        });
        
        if (data && data.length > 0) {
           const sorted = data.sort((a, b) => new Date(b.session_date).getTime() - new Date(a.session_date).getTime());
           setLastSession(sorted[0]);
        }
      } catch (err) {
        console.error("Failed to load last session", err);
      } finally {
        setLoadingHistory(false);
      }
    }
    loadLastSession();
  }, []);

  function getRelativeTime(dateStr: string) {
    const date = new Date(dateStr);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const diffTime = today.getTime() - target.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Ma";
    if (diffDays === 1) return "Tegnap";
    return date.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' });
  }

  return (
    <AppShell title="Dashboard">
      <div className="space-y-6">
        {/* Üdvözlés */}
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Szia! 👋</h1>
          <p className="text-slate-500 dark:text-slate-400">Jó edzést a mai napra!</p>
        </div>

        {/* --- Sávos lista --- */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800">

          {/* 1. Sáv: Következő edzés */}
          <div className="py-6 space-y-6">
              {/* Header info */}
              <div className="space-y-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-500 dark:border-emerald-500/20">
                  KÖVETKEZŐ EDZÉS
                </span>
                
                <h2 className="text-4xl font-black text-slate-900 dark:text-white tracking-tight">Push A</h2>
                
                <div className="flex items-center gap-4 text-sm text-slate-500 dark:text-slate-400 pt-1">
                  <div className="flex items-center gap-1.5">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 17.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
                    </svg>
                    <span>5 gyakorlat</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                    </svg>
                    <span>~75 perc</span>
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <button
                onClick={() => router.push("/workout")}
                className="w-full py-4 rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-emerald-500 dark:text-slate-900 dark:hover:bg-emerald-400 font-bold text-lg shadow-lg shadow-emerald-900/20 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                  <path fillRule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z" clipRule="evenodd" />
                </svg>
                Edzés Indítása
              </button>
          </div>

          {/* 2. Sáv: Legutóbbi edzés */}
          <div className="py-6">
            <h3 className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-3">Legutóbbi edzés</h3>
            
            {loadingHistory ? (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse">
                  <div className="h-5 w-1/3 bg-slate-200 dark:bg-slate-800 rounded mb-2"></div>
                  <div className="h-4 w-1/2 bg-slate-200 dark:bg-slate-800 rounded"></div>
              </div>
            ) : lastSession ? (
              <div 
                  onClick={() => router.push(`/history/${lastSession.id}`)}
                  className="group flex items-center justify-between -mx-3 -my-2 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer"
              >
                <div className="space-y-1">
                <div className="flex items-center gap-2">
                    <h4 className="font-bold text-slate-900 dark:text-white">
                        {lastSession.plan_name 
                            ? (lastSession.day_name ? `${lastSession.day_name}` : lastSession.plan_name)
                            : "Szabad edzés"}
                    </h4>
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-emerald-500"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" /></svg>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-500">
                    {lastSession.plan_name ? lastSession.plan_name : "Egyéni"} &bull; {getRelativeTime(lastSession.session_date)}
                </p>
                </div>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 text-slate-400 group-hover:text-slate-600 dark:text-slate-600 dark:group-hover:text-slate-400 transition-colors">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                </svg>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 text-sm">
                  Még nincs rögzített edzésed.
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
