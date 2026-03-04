"use client";

import { AppShell } from "@/components/layout/AppShell";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Csak a kliens oldalon rendereljük a UI-t a hidratációs hibák elkerülése végett
  useEffect(() => setMounted(true), []);

  return (
    <AppShell title="Beállítások">
      <div className="space-y-8 max-w-2xl">
        
        {/* Fiók beállítások */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
            Fiók
          </h2>
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
              <div>
                <h3 className="font-medium text-slate-900 dark:text-slate-200">Jelszó módosítása</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">A jelszavad rendszeres cseréje növeli a biztonságot.</p>
              </div>
              <button className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap">
                Módosítás
              </button>
            </div>
          </div>
        </section>

        {/* Alkalmazás beállítások */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
            Alkalmazás
          </h2>
          <div className="space-y-4 animate-in fade-in duration-500">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
              <div>
                <h3 className="font-medium text-slate-900 dark:text-slate-200">Megjelenés</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">Válassz a világos és sötét téma közül.</p>
              </div>
              
              <div className="flex p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                {mounted && (
                  <>
                    <button
                      onClick={() => setTheme("light")}
                      className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}`}
                    >
                      ☀️ Világos
                    </button>
                    <button
                      onClick={() => setTheme("dark")}
                      className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${theme === 'dark' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}`}
                    >
                      🌙 Sötét
                    </button>
                    <button
                      onClick={() => setTheme("system")}
                      className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${theme === 'system' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}`}
                    >
                      💻 Rendszer
                    </button>
                  </>
                )}
                {!mounted && <div className="px-3 py-1.5 text-sm text-slate-500">Betöltés...</div>}
              </div>
            </div>
          </div>
        </section>

      </div>
    </AppShell>
  );
}
