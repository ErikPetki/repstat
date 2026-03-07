"use client";

import { AppShell } from "@/components/layout/AppShell";
import { API_URL, clearToken } from "@/lib/api";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

type SettingsTabId =
  | "account"
  | "workout"
  | "analytics"
  | "notifications"
  | "data"
  | "security"
  | "about";

function TabIcon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      {children}
    </svg>
  );
}

const SETTINGS_TABS: Array<{ id: SettingsTabId; label: string; icon: ReactNode }> = [
  {
    id: "account",
    label: "Fiók",
    icon: (
      <TabIcon>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c2.5-4 13.5-4 16 0" />
      </TabIcon>
    ),
  },
  {
    id: "workout",
    label: "Edzés",
    icon: (
      <TabIcon>
        <path d="M4 10h2l2 2h8l2-2h2" />
        <path d="M3 8v8M21 8v8M7 9v6M17 9v6" />
      </TabIcon>
    ),
  },
  {
    id: "analytics",
    label: "Stat",
    icon: (
      <TabIcon>
        <path d="M4 20h16" />
        <path d="M6 16l4-4 3 2 5-6" />
      </TabIcon>
    ),
  },
  {
    id: "notifications",
    label: "Ért",
    icon: (
      <TabIcon>
        <path d="M6 16V11a6 6 0 1112 0v5" />
        <path d="M4 16h16" />
        <path d="M10 19a2 2 0 004 0" />
      </TabIcon>
    ),
  },
  {
    id: "data",
    label: "Adat",
    icon: (
      <TabIcon>
        <ellipse cx="12" cy="6" rx="7" ry="3" />
        <path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
        <path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
      </TabIcon>
    ),
  },
  {
    id: "security",
    label: "Védelem",
    icon: (
      <TabIcon>
        <rect x="6" y="10" width="12" height="10" rx="2" />
        <path d="M9 10V8a3 3 0 116 0v2" />
      </TabIcon>
    ),
  },
  {
    id: "about",
    label: "Infó",
    icon: (
      <TabIcon>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 10v6" />
        <circle cx="12" cy="7" r="1" fill="currentColor" stroke="none" />
      </TabIcon>
    ),
  },
];
const TAB_ORDER: SettingsTabId[] = SETTINGS_TABS.map((tab) => tab.id);

export default function SettingsPage() {
  const router = useRouter();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTabId>("account");
  const swipeStateRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
  });

  // Csak a kliens oldalon rendereljük a UI-t a hidratációs hibák elkerülése végett
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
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

  function changeTab(nextTab: SettingsTabId) {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
  }

  const changeTabByStep = useCallback((step: 1 | -1) => {
    const current = TAB_ORDER.indexOf(activeTab);
    if (current === -1) return;
    const next = current + step;
    if (next < 0 || next >= TAB_ORDER.length) return;
    setActiveTab(TAB_ORDER[next]);
  }, [activeTab]);

  function onTouchStartRaw(touch: Touch) {
    swipeStateRef.current = {
      active: true,
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      lastY: touch.clientY,
    };
  }

  function onTouchMoveRaw(touch: Touch) {
    if (!swipeStateRef.current.active) return;
    swipeStateRef.current.lastX = touch.clientX;
    swipeStateRef.current.lastY = touch.clientY;
  }

  const commitSwipeGesture = useCallback(() => {
    if (!swipeStateRef.current.active) return;
    const deltaX = swipeStateRef.current.lastX - swipeStateRef.current.startX;
    const deltaY = swipeStateRef.current.lastY - swipeStateRef.current.startY;
    swipeStateRef.current.active = false;

    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);
    const isHorizontal = absX > absY * 1.2;
    if (!isHorizontal || absX < 72) return;

    if (deltaX < 0) changeTabByStep(1);
    if (deltaX > 0) changeTabByStep(-1);
  }, [changeTabByStep]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      onTouchStartRaw(event.touches[0]);
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      onTouchMoveRaw(event.touches[0]);
    };

    const onTouchEnd = () => {
      commitSwipeGesture();
    };

    const onTouchCancel = () => {
      commitSwipeGesture();
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchCancel, { passive: true });

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [commitSwipeGesture]);

  useEffect(() => {
    document.body.dataset.settingsInnerTab = activeTab;
    return () => {
      delete document.body.dataset.settingsInnerTab;
    };
  }, [activeTab]);

  function renderTabContent() {
    switch (activeTab) {
      case "account":
        return (
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-[var(--foreground)]">Fiók</h2>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3">
              <div>
                <h3 className="font-medium text-[var(--foreground)]">Jelszó módosítása</h3>
                <p className="text-sm app-muted">A jelszavad rendszeres cseréje növeli a biztonságot.</p>
              </div>
              <button className="w-full sm:w-auto px-4 py-3 text-base font-medium app-btn-secondary whitespace-nowrap">
                Módosítás
              </button>
            </div>
            <div className="rounded-xl border border-[var(--border)] p-4 space-y-3">
              <div>
                <h3 className="font-medium text-[var(--foreground)]">Megjelenés</h3>
                <p className="text-sm app-muted">Válassz a világos és sötét téma közül.</p>
              </div>
              <div className="space-y-2">
                {mounted && (
                  <>
                    <button
                      onClick={() => setTheme("light")}
                      className={`w-full px-4 py-3 text-base font-medium rounded-lg border transition-all ${
                        theme === "light"
                          ? "bg-[var(--bg-elev)] text-[var(--foreground)] border-[var(--border)] shadow-sm"
                          : "app-muted border-[var(--border)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      Világos
                    </button>
                    <button
                      onClick={() => setTheme("dark")}
                      className={`w-full px-4 py-3 text-base font-medium rounded-lg border transition-all ${
                        theme === "dark"
                          ? "bg-[var(--bg-elev)] text-[var(--foreground)] border-[var(--border)] shadow-sm"
                          : "app-muted border-[var(--border)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      Sötét
                    </button>
                    <button
                      onClick={() => setTheme("system")}
                      className={`w-full px-4 py-3 text-base font-medium rounded-lg border transition-all ${
                        theme === "system"
                          ? "bg-[var(--bg-elev)] text-[var(--foreground)] border-[var(--border)] shadow-sm"
                          : "app-muted border-[var(--border)] hover:text-[var(--foreground)]"
                      }`}
                      title={theme === "system" ? `Rendszer (${resolvedTheme === "dark" ? "sötét" : "világos"})` : "Rendszer"}
                    >
                      Rendszer
                    </button>
                  </>
                )}
                {!mounted && (
                  <div
                    className="h-11 w-full rounded-lg bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse"
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>
          </section>
        );
      case "workout":
        return (
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-[var(--foreground)]">Edzés</h2>
            <div className="rounded-xl border border-[var(--border)] p-4">
              <h3 className="font-medium text-[var(--foreground)]">Edzésbeállítások</h3>
              <p className="text-sm app-muted mt-1">Itt lesznek az alapértelmezett szett/pihenő opciók.</p>
            </div>
          </section>
        );
      case "analytics":
        return (
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-[var(--foreground)]">Statisztika</h2>
            <div className="rounded-xl border border-[var(--border)] p-4">
              <h3 className="font-medium text-[var(--foreground)]">Statisztikai preferenciák</h3>
              <p className="text-sm app-muted mt-1">Itt állíthatod majd az alap nézeteket és metrikákat.</p>
            </div>
          </section>
        );
      case "notifications":
        return (
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-[var(--foreground)]">Értesítések</h2>
            <div className="rounded-xl border border-[var(--border)] p-4">
              <h3 className="font-medium text-[var(--foreground)]">Emlékeztetők</h3>
              <p className="text-sm app-muted mt-1">Edzés emlékeztető és inaktivitási figyelmeztetés.</p>
            </div>
          </section>
        );
      case "data":
        return (
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-[var(--foreground)]">Adatok</h2>
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--border)] p-4">
                <h3 className="font-medium text-[var(--foreground)]">Export</h3>
                <p className="text-sm app-muted mt-1">Adataid exportálása CSV/JSON formátumban.</p>
              </div>
              <div className="rounded-xl border border-[var(--border)] p-4">
                <h3 className="font-medium text-[var(--foreground)]">Szinkron</h3>
                <p className="text-sm app-muted mt-1">Később itt lesz felhő szinkron opció.</p>
              </div>
            </div>
          </section>
        );
      case "security":
        return (
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-[var(--foreground)]">Biztonság</h2>
            <div className="rounded-xl border border-[var(--border)] p-4">
              <h3 className="font-medium text-[var(--foreground)]">Bejelentkezési védelem</h3>
              <p className="text-sm app-muted mt-1">Később itt lesz kétlépcsős azonosítás és eszközkezelés.</p>
            </div>
          </section>
        );
      case "about":
        return (
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-[var(--foreground)]">Névjegy</h2>
            <div className="rounded-xl border border-[var(--border)] p-4">
              <h3 className="font-medium text-[var(--foreground)]">RepStat</h3>
              <p className="text-sm app-muted mt-1">Alkalmazás információk, verzió és jogi tudnivalók.</p>
            </div>
          </section>
        );
      default:
        return null;
    }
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
      <div
        className="space-y-5 max-w-2xl"
      >
        <nav className="w-full">
          <div className="grid w-full grid-cols-7 border-b border-[var(--border)]">
            {SETTINGS_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => changeTab(tab.id)}
                  aria-label={tab.label}
                  title={tab.label}
                  className={`flex w-full items-center justify-center py-3 transition-colors border-b-2 ${
                    isActive
                      ? "text-[var(--accent)] border-[var(--accent)]"
                      : "text-[var(--foreground)] border-transparent hover:text-[var(--accent-strong)]"
                  }`}
                >
                  <span className="leading-none">{tab.icon}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {renderTabContent()}
      </div>
    </AppShell>
  );
}
