"use client";

import { AppShell } from "@/components/layout/AppShell";
import { API_URL, clearToken } from "@/lib/api";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type CurrentUser = {
  id: number;
  email: string;
};

export default function SettingsPage() {
  const router = useRouter();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadMe() {
      try {
        const res = await fetch(`${API_URL}/users/me`, {
          method: "GET",
          credentials: "include",
        });
        if (!res.ok) throw new Error("Nem sikerült lekérni a felhasználót.");
        const data = (await res.json()) as CurrentUser;
        if (!cancelled) setUser(data);
      } catch {
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoadingUser(false);
      }
    }

    loadMe();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch (error) {
      console.error(error);
    }

    clearToken();
    router.push("/login");
  }

  return (
    <AppShell
      title="Beállítások"
      mobileHeaderActions={
        <button
          type="button"
          onClick={handleLogout}
          className="p-2 -mr-2 app-muted hover:text-[var(--foreground)] transition-colors"
          aria-label="Kijelentkezés"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75" />
          </svg>
        </button>
      }
    >
      <div className="max-w-3xl space-y-10">
        <section className="space-y-4">
          <h2 className="text-lg sm:text-xl font-semibold text-[var(--foreground)]">Fiók</h2>
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--border)]">
              <div>
                <p className="text-xs uppercase tracking-[0.14em] app-muted">Bejelentkezett email</p>
                <p className="text-sm sm:text-base font-semibold text-[var(--foreground)] mt-1">
                  {loadingUser ? "Betöltés..." : user?.email ?? "Nem elérhető"}
                </p>
              </div>
              {user?.id !== undefined && (
                <div className="text-right">
                  <p className="text-xs uppercase tracking-[0.14em] app-muted">Fiók ID</p>
                  <p className="text-sm sm:text-base font-semibold text-[var(--foreground)] mt-1">#{user.id}</p>
                </div>
              )}
            </div>

            <p className="text-sm app-muted">
              Ez a környezet korlátozott hozzáférésű, csak engedélyezett email címmel lehet belépni.
            </p>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg sm:text-xl font-semibold text-[var(--foreground)]">Megjelenés</h2>
          <p className="text-sm app-muted">
            Válaszd ki a kívánt témát. A rendszer opció automatikusan az eszköz beállítását követi.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {mounted && (
              <>
                <button
                  onClick={() => setTheme("light")}
                  className={`px-4 py-3 text-sm sm:text-base font-semibold rounded-lg border transition-all ${
                    theme === "light"
                      ? "text-[var(--accent)] border-[var(--accent)]"
                      : "app-muted border-[var(--border)] hover:text-[var(--foreground)]"
                  }`}
                >
                  Világos
                </button>
                <button
                  onClick={() => setTheme("dark")}
                  className={`px-4 py-3 text-sm sm:text-base font-semibold rounded-lg border transition-all ${
                    theme === "dark"
                      ? "text-[var(--accent)] border-[var(--accent)]"
                      : "app-muted border-[var(--border)] hover:text-[var(--foreground)]"
                  }`}
                >
                  Sötét
                </button>
                <button
                  onClick={() => setTheme("system")}
                  className={`px-4 py-3 text-sm sm:text-base font-semibold rounded-lg border transition-all ${
                    theme === "system"
                      ? "text-[var(--accent)] border-[var(--accent)]"
                      : "app-muted border-[var(--border)] hover:text-[var(--foreground)]"
                  }`}
                  title={theme === "system" ? `Rendszer (${resolvedTheme === "dark" ? "sötét" : "világos"})` : "Rendszer"}
                >
                  Rendszer
                </button>
              </>
            )}
            {!mounted && (
              <div className="h-11 w-full rounded-lg border border-[var(--border)] animate-pulse sm:col-span-3" aria-hidden="true" />
            )}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg sm:text-xl font-semibold text-[var(--foreground)]">Munkamenet</h2>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-1">
            <p className="text-sm app-muted">Biztonságos kijelentkezés a jelenlegi eszközről.</p>
            <button
              onClick={handleLogout}
              className="w-full sm:w-auto px-4 py-3 text-sm sm:text-base font-semibold app-btn-secondary whitespace-nowrap"
            >
              Kijelentkezés
            </button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
