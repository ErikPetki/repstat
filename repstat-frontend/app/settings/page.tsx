"use client";

import { AppShell } from "@/components/layout/AppShell";

export default function SettingsPage() {
  return (
    <AppShell title="Beállítások">
      <div className="space-y-8 max-w-2xl">
        
        {/* Fiók beállítások */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-white border-b border-slate-800 pb-2">
            Fiók
          </h2>
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border border-slate-800 bg-slate-900/50">
              <div>
                <h3 className="font-medium text-slate-200">Jelszó módosítása</h3>
                <p className="text-sm text-slate-500">A jelszavad rendszeres cseréje növeli a biztonságot.</p>
              </div>
              <button className="px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap">
                Módosítás
              </button>
            </div>
          </div>
        </section>

        {/* Alkalmazás beállítások */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-white border-b border-slate-800 pb-2">
            Alkalmazás
          </h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-lg border border-slate-800 bg-slate-900/50">
              <div>
                <h3 className="font-medium text-slate-200">Sötét mód</h3>
                <p className="text-sm text-slate-500">Az alkalmazás mindig sötét módban fut.</p>
              </div>
              <div className="px-3 py-1 text-xs font-bold text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
                BEKAPCSOLVA
              </div>
            </div>
          </div>
        </section>

      </div>
    </AppShell>
  );
}
