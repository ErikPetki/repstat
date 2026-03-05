"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { API_URL, clearToken } from "@/lib/api";
import { usePlannerContext } from "@/contexts/PlannerContext";

interface AppShellProps {
  title?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
  fullBleed?: boolean;
  hideMobileHeader?: boolean;
}

const AppShellMobileMenuContext = createContext<(() => void) | null>(null);

export function useAppShellMobileMenu() {
  return useContext(AppShellMobileMenuContext);
}

export function AppShell({
  title,
  headerActions,
  children,
  fullBleed = false,
  hideMobileHeader = false,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchString, setSearchString] = useState(() =>
    typeof window !== "undefined" ? window.location.search : ""
  );
  const { plans } = usePlannerContext();
  const openMobileMenu = useMemo(() => () => setMobileOpen(true), []);
  const searchParams = useMemo(() => new URLSearchParams(searchString), [searchString]);
  const plannerQueryId = searchParams.get("id");
  const hasPlannerQueryId = plannerQueryId !== null && plannerQueryId.trim() !== "";

  useEffect(() => {
    const match = pathname.match(/^\/workout\/(\d+)$/);
    if (match?.[1]) {
      const id = Number(match[1]);
      if (!Number.isNaN(id)) {
        localStorage.setItem("repstat_active_workout_session_id", String(id));
        localStorage.setItem("repstat_active_workout_in_progress", "1");
      }
    }
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => setSearchString(window.location.search);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const activeWorkoutSessionId = useMemo(() => {
    const pathMatch = pathname.match(/^\/workout\/(\d+)$/);
    if (pathMatch?.[1]) {
      const id = Number(pathMatch[1]);
      return Number.isNaN(id) ? null : id;
    }
    if (typeof window === "undefined") return null;
    const inProgress = localStorage.getItem("repstat_active_workout_in_progress") === "1";
    if (!inProgress) return null;
    const stored = localStorage.getItem("repstat_active_workout_session_id");
    if (!stored) return null;
    const parsed = Number(stored);
    return Number.isNaN(parsed) ? null : parsed;
  }, [pathname]);

  function handleNavClick(href: string) {
    setMobileOpen(false);
    if (typeof window !== "undefined") {
      const queryStart = href.indexOf("?");
      setSearchString(queryStart >= 0 ? href.slice(queryStart) : "");
    }
    router.push(href);
  }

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
    setMobileOpen(false);
    router.push("/login");
  }

  function navClasses(isActive: boolean) {
    return `w-full py-3 px-2 rounded-md text-center md:text-left text-lg md:text-base font-semibold transition-colors ${
      isActive
        ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_14%,transparent)]"
        : "text-[var(--foreground)] hover:text-[var(--accent-strong)] hover:bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)]"
    }`;
  }

  const renderNavLinks = () => (
    <>
      <button onClick={() => handleNavClick("/dashboard")} className={navClasses(pathname === "/dashboard")}>
        Dashboard
      </button>

      <button onClick={() => handleNavClick("/history")} className={navClasses(pathname === "/history")}>
        Edzéstörténet
      </button>

      {activeWorkoutSessionId !== null && (
        <button
          onClick={() => handleNavClick(`/workout/${activeWorkoutSessionId}`)}
          className={navClasses(pathname === `/workout/${activeWorkoutSessionId}`)}
        >
          Aktív edzés
        </button>
      )}

      <div className="app-section-label px-3 pt-5 pb-2 text-center md:text-left text-xs">Tervek</div>

      {plans.map((plan) => {
        const isActive = pathname === "/planner" && plannerQueryId === plan.id.toString();
        return (
          <button
            key={plan.id}
            onClick={() => handleNavClick(`/planner?id=${plan.id}`)}
            className={navClasses(isActive)}
          >
            {plan.name}
          </button>
        );
      })}

      <button onClick={() => handleNavClick("/planner")} className={navClasses(pathname === "/planner" && !hasPlannerQueryId)}>
        Új terv
      </button>

      <div className="app-section-label px-3 pt-5 pb-2 text-center md:text-left text-xs">Egyéb</div>

      <button
        onClick={() => handleNavClick("/exercises")}
        className={navClasses(pathname.startsWith("/exercises"))}
      >
        Gyakorlatok
      </button>
    </>
  );

  return (
    <AppShellMobileMenuContext.Provider value={openMobileMenu}>
      <div className="h-screen text-slate-900 dark:text-slate-50 flex overflow-hidden">
      <aside className="hidden md:flex w-60 flex-col border-r border-[var(--border)] bg-[var(--bg-elev)] flex-shrink-0">
        <div className="h-16 flex items-center px-6 border-b border-[var(--border)]">
          <span className="text-lg font-bold tracking-tight text-[var(--foreground)]">RepStat</span>
        </div>

        <nav className="flex-1 flex flex-col px-4 py-3 overflow-y-auto">{renderNavLinks()}</nav>

        <div className="px-4 pb-3 flex flex-col">
          <button
            onClick={() => handleNavClick("/settings")}
            className="w-full py-3 px-2 rounded-md text-center md:text-left text-lg md:text-base font-semibold transition-colors text-[var(--foreground)] hover:text-[var(--accent-strong)] hover:bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)]"
          >
            Beállítások
          </button>
          <button onClick={handleLogout} className="w-full py-3 px-2 rounded-md text-center md:text-left text-lg md:text-base font-semibold transition-colors text-[var(--foreground)] hover:text-[var(--accent-strong)] hover:bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)]">
            Kijelentkezés
          </button>
        </div>
      </aside>

      <div className={`fixed inset-0 z-40 md:hidden transition ${mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}>
        <div className="absolute inset-0 bg-black/55" onClick={() => setMobileOpen(false)} />
        <aside className="absolute inset-0 bg-[var(--bg-elev)] border-r border-[var(--border)] p-5 rounded-none">
          <div className="flex items-center justify-between mb-5">
            <span className="text-base font-bold tracking-[0.14em] uppercase text-[var(--accent)]">RepStat</span>
            <button onClick={() => setMobileOpen(false)} className="app-muted hover:text-[var(--foreground)] text-2xl leading-none">×</button>
          </div>
          <nav className="flex flex-col">
            {renderNavLinks()}
            <div className="mt-4 pt-4 flex flex-col">
              <button onClick={() => handleNavClick("/settings")} className="w-full py-3 text-center text-lg font-semibold transition-colors text-[var(--foreground)] hover:text-[var(--accent-strong)]">Beállítások</button>
              <button onClick={handleLogout} className="w-full py-3 text-center text-lg font-semibold transition-colors text-[var(--foreground)] hover:text-[var(--accent-strong)]">Kijelentkezés</button>
            </div>
          </nav>
        </aside>
      </div>

      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        {!hideMobileHeader && (
          <header className="md:hidden h-14 border-b border-[var(--border)] flex items-center justify-between px-4 bg-[var(--bg-elev)] flex-shrink-0 z-20">
          <div className="flex items-center gap-3">
            <button
              className="inline-flex items-center justify-center rounded-md border border-[var(--border)] p-1.5 app-muted hover:text-[var(--foreground)]"
              onClick={() => setMobileOpen(true)}
            >
              <span className="sr-only">Menü megnyitása</span>
              <div className="space-y-0.5">
                <span className="block w-4 h-[2px] bg-current" />
                <span className="block w-4 h-[2px] bg-current" />
                <span className="block w-4 h-[2px] bg-current" />
              </div>
            </button>

            <div className="flex flex-col">
              <span className="text-xs uppercase tracking-[0.15em] text-[var(--accent)]">RepStat</span>
              {title && <h1 className="text-sm font-semibold text-[var(--foreground)]">{title}</h1>}
            </div>
          </div>

          <button onClick={handleLogout} className="app-btn-secondary text-xs px-2.5 py-1.5 hidden sm:inline-flex items-center">
            Kijelentkezés
          </button>
          </header>
        )}

        <main key={pathname + searchString} className="flex-1 w-full overflow-y-auto">
          {fullBleed ? (
            <div className="h-full w-full animate-in fade-in slide-in-from-bottom-4 duration-300">
              {children}
            </div>
          ) : (
            <div className="max-w-6xl mx-auto px-4 md:px-7 py-5 md:py-7 animate-in fade-in slide-in-from-bottom-4 duration-300">
              {title && (
                <div className="hidden md:flex items-center justify-between gap-4 mb-7">
                  <h1 className="text-3xl font-bold tracking-tight text-[var(--foreground)]">{title}</h1>
                  {headerActions}
                </div>
              )}
              {children}
            </div>
          )}
        </main>
      </div>
      </div>
    </AppShellMobileMenuContext.Provider>
  );
}
