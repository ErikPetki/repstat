"use client";

import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";

export default function DashboardPage() {
  const router = useRouter();

  return (
    <AppShell title="Dashboard">
      <div className="space-y-4">
        {/* Felső sor: quick actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-400">Üdv a RepStat-ben!</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => router.push("/workout")}
              className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 font-semibold text-sm hover:bg-emerald-400 shadow-lg shadow-emerald-900/20"
            >
              Edzés Indítása ⚡️
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
