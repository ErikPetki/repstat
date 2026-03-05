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
  const { plans } = usePlannerContext();
  const openMobileMenu = useMemo(() => () => setMobileOpen(true), []);
  const searchString = typeof window !== "undefined" ? window.location.search : "";
  const searchParams = useMemo(() => new URLSearchParams(searchString), [searchString]);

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
    return `${isActive ? "app-nav-item app-nav-item-active" : "app-nav-item"} text-base md:text-sm font-medium`;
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

      <div className="app-section-label px-3 pt-5 pb-2">Tervek</div>

      {plans.map((plan) => {
        const isActive = pathname === "/planner" && searchParams.get("id") === plan.id.toString();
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

      <button
        onClick={() => handleNavClick("/planner")}
        className={`${navClasses(pathname === "/planner" && !searchParams.get("id"))} flex items-center gap-2`}
      >
        <span className="text-base leading-none">+</span> Új terv
      </button>

      <div className="app-section-label px-3 pt-5 pb-2">Egyéb</div>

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
      <aside className="hidden md:flex w-72 flex-col border-r border-[var(--border)] bg-[var(--surface)]/85 backdrop-blur-xl flex-shrink-0">
        <div className="h-16 flex items-center px-6 border-b border-[var(--border)]">
          <span className="text-lg font-bold tracking-tight text-[var(--foreground)]">RepStat</span>
        </div>

        <nav className="flex-1 flex flex-col gap-1 px-3 py-3 overflow-y-auto">{renderNavLinks()}</nav>

        <div className="p-3 border-t border-[var(--border)] flex flex-col gap-1">
          <button
            onClick={() => handleNavClick("/settings")}
            className="app-nav-item text-sm font-medium flex items-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 0 1 0 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 0 1 0-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281Z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            </svg>
            Beállítások
          </button>
          <button onClick={handleLogout} className="app-nav-item text-sm font-medium flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75" />
            </svg>
            Kijelentkezés
          </button>
        </div>
      </aside>

      <div className={`fixed inset-0 z-40 md:hidden transition ${mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}>
        <div className="absolute inset-0 bg-black/55" onClick={() => setMobileOpen(false)} />
        <aside className="absolute inset-0 bg-[var(--surface)] border-r border-[var(--border)] p-5 rounded-none">
          <div className="flex items-center justify-between mb-5">
            <span className="text-base font-bold tracking-[0.14em] uppercase text-[var(--accent)]">RepStat</span>
            <button onClick={() => setMobileOpen(false)} className="app-muted hover:text-[var(--foreground)] text-2xl leading-none">×</button>
          </div>
          <nav className="flex flex-col gap-1">
            {renderNavLinks()}
            <div className="mt-4 pt-4 border-t border-[var(--border)] flex flex-col gap-1">
              <button onClick={() => handleNavClick("/settings")} className="app-nav-item text-base font-medium">Beállítások</button>
              <button onClick={handleLogout} className="app-nav-item text-base font-medium">Kijelentkezés</button>
            </div>
          </nav>
        </aside>
      </div>

      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        {!hideMobileHeader && (
          <header className="md:hidden h-14 border-b border-[var(--border)] flex items-center justify-between px-4 bg-[var(--surface)]/90 backdrop-blur-xl flex-shrink-0 z-20">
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
