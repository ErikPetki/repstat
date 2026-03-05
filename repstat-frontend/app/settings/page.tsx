"use client";

import { AppShell } from "@/components/layout/AppShell";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export default function SettingsPage() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Csak a kliens oldalon rendereljük a UI-t a hidratációs hibák elkerülése végett
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  return (
    <AppShell title="Beállítások">
      <div className="space-y-8 max-w-2xl">
        
        {/* Fiók beállítások */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-[var(--foreground)] border-b border-[var(--border)] pb-2">
            Fiók
          </h2>
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3">
              <div>
                <h3 className="font-medium text-[var(--foreground)]">Jelszó módosítása</h3>
                <p className="text-sm app-muted">A jelszavad rendszeres cseréje növeli a biztonságot.</p>
              </div>
              <button className="px-4 py-2 text-sm font-medium app-btn-secondary whitespace-nowrap">
                Módosítás
              </button>
            </div>
          </div>
        </section>

        {/* Alkalmazás beállítások */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-[var(--foreground)] border-b border-[var(--border)] pb-2">
            Alkalmazás
          </h2>
          <div className="space-y-4 animate-in fade-in duration-500">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3">
              <div>
                <h3 className="font-medium text-[var(--foreground)]">Megjelenés</h3>
                <p className="text-sm app-muted">Válassz a világos és sötét téma közül.</p>
              </div>
              
              <div className="flex p-1 rounded-lg border border-[var(--border)]">
                {mounted && (
                  <>
                    <button
                      onClick={() => setTheme("light")}
                      className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${theme === 'light' ? 'bg-[var(--bg-elev)] text-[var(--foreground)] shadow-sm' : 'app-muted hover:text-[var(--foreground)]'}`}
                    >
                      ☀️ Világos
                    </button>
                    <button
                      onClick={() => setTheme("dark")}
                      className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${theme === 'dark' ? 'bg-[var(--bg-elev)] text-[var(--foreground)] shadow-sm' : 'app-muted hover:text-[var(--foreground)]'}`}
                    >
                      🌙 Sötét
                    </button>
                    <button
                      onClick={() => setTheme("system")}
                      className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${theme === 'system' ? 'bg-[var(--bg-elev)] text-[var(--foreground)] shadow-sm' : 'app-muted hover:text-[var(--foreground)]'}`}
                      title={theme === "system" ? `Rendszer (${resolvedTheme === "dark" ? "sötét" : "világos"})` : "Rendszer"}
                    >
                      💻 Rendszer
                    </button>
                  </>
                )}
                {!mounted && (
                  <div
                    className="h-8 w-28 rounded-md bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse"
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>
          </div>
        </section>

      </div>
    </AppShell>
  );
}
