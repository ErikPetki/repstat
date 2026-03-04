"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { API_URL, clearToken } from "@/lib/api";
import { usePlannerContext } from "@/contexts/PlannerContext";

interface AppShellProps {
  title?: string;
  children: React.ReactNode;
}

export function AppShell({ title, children }: AppShellProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { plans } = usePlannerContext();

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

  const renderNavLinks = () => (
    <>
      <button
        onClick={() => handleNavClick("/dashboard")}
        className={[
          "w-full text-left px-4 py-2 text-sm transition-colors border-l-2",
          pathname === "/dashboard"
            ? "border-emerald-500 text-emerald-600 dark:text-emerald-500 font-semibold"
            : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200",
        ].join(" ")}
      >
        Dashboard
      </button>

      <button
        onClick={() => handleNavClick("/history")}
        className={[
          "w-full text-left px-4 py-2 text-sm transition-colors border-l-2",
          pathname === "/history"
            ? "border-emerald-500 text-emerald-600 dark:text-emerald-500 font-semibold"
            : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200",
        ].join(" ")}
      >
        Edzéstörténet
      </button>

      <div className="pt-6 pb-2 px-4 text-xs font-bold text-slate-500 dark:text-slate-600 uppercase tracking-wider">
        Tervek
      </div>
      
      {plans.map((plan) => {
        const isActive = pathname === "/planner" && searchParams.get("id") === plan.id.toString();
        return (
          <button
            key={plan.id}
            onClick={() => handleNavClick(`/planner?id=${plan.id}`)}
            className={[
              "w-full text-left px-4 py-2 text-sm transition-colors border-l-2",
              isActive
                ? "border-emerald-500 text-emerald-600 dark:text-emerald-500 font-semibold"
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200",
            ].join(" ")}
          >
            {plan.name}
          </button>
        );
      })}

      <button
        onClick={() => handleNavClick("/planner")}
        className={[
          "w-full text-left px-4 py-2 text-sm transition-colors border-l-2 flex items-center gap-2",
          pathname === "/planner" && !searchParams.get("id")
            ? "border-emerald-500 text-emerald-600 dark:text-emerald-500 font-semibold"
            : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200",
        ].join(" ")}
      >
        <span className="text-lg leading-none">+</span> Új terv
      </button>

      <div className="pt-6 pb-2 px-4 text-xs font-bold text-slate-500 dark:text-slate-600 uppercase tracking-wider">
        Egyéb
      </div>

      <button
        onClick={() => handleNavClick("/exercises")}
        className={[
          "w-full text-left px-4 py-2 text-sm transition-colors border-l-2",
          pathname.startsWith("/exercises")
            ? "border-emerald-500 text-emerald-600 dark:text-emerald-500 font-semibold"
            : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200",
        ].join(" ")}
      >
        Gyakorlatok
      </button>
    </>
  );

  return (
    <div className="h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 flex overflow-hidden">
      {/* --- Sidebar (desktop) --- */}
      <aside className="hidden md:flex w-64 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex-shrink-0">
        <div className="h-16 flex items-center px-6">
          <span className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            RepStat
          </span>
        </div>

        <nav className="flex-1 flex flex-col gap-0.5 py-2 overflow-y-auto">
          {renderNavLinks()}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={() => handleNavClick("/settings")}
            className="w-full text-left px-4 py-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors flex items-center gap-2 mb-1"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 0 1 0 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 0 1 0-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281Z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            </svg>
            Beállítások
          </button>
          <button
            onClick={handleLogout}
            className="w-full text-left px-4 py-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors flex items-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75" />
            </svg>
            Kijelentkezés
          </button>
        </div>
      </aside>

      {/* --- Mobil sidebar overlay --- */}
      <div
        className={`fixed inset-0 z-40 md:hidden transition ${
          mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      >
        {/* háttér overlay */}
        <div
          className="absolute inset-0 bg-black/60"
          onClick={() => setMobileOpen(false)}
        />
        {/* mobil oldalsáv */}
        <aside className="absolute left-0 top-0 bottom-0 w-64 bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-semibold text-emerald-400">
              RepStat
            </span>
            <button
              onClick={() => setMobileOpen(false)}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-xl leading-none"
            >
              ×
            </button>
          </div>

          <nav className="flex flex-col gap-1">
            {renderNavLinks()}
            <div className="mt-4 pt-4 border-t border-slate-800">
              <button
                onClick={() => handleNavClick("/settings")}
                className="w-full text-left px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors flex items-center gap-2 mb-1"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 0 1 0 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 0 1 0-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281Z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /></svg>
                Beállítások
              </button>
              <button
                onClick={handleLogout}
                className="w-full text-left px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors flex items-center gap-2"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75" /></svg>
                Kijelentkezés
              </button>
            </div>
          </nav>
        </aside>
      </div>

      {/* --- Felső sáv + tartalom --- */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        {/* Topbar */}
        <header className="md:hidden h-14 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 bg-white/90 dark:bg-slate-950/90 backdrop-blur flex-shrink-0 z-20">
          <div className="flex items-center gap-3">
            {/* mobil hamburger */}
            <button
              className="md:hidden inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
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
              <span className="text-xs uppercase tracking-wide text-emerald-400">
                RepStat
              </span>
              {title && (
                <h1 className="text-sm md:text-base font-semibold text-slate-900 dark:text-slate-100">
                  {title}
                </h1>
              )}
            </div>
          </div>

          {/* jobb oldal – ide később jöhet profil, logout stb. */}
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="hidden sm:inline">Gym mode on 💪</span>
            <button
              onClick={handleLogout}
              className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Kijelentkezés
            </button>
          </div>
        </header>

        {/* Tartalom */}
        <main
          key={pathname + searchParams.toString()}
          className="flex-1 w-full overflow-y-auto"
        >
          <div className="max-w-5xl mx-auto px-4 md:px-6 py-4 md:py-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            {title && <h1 className="hidden md:block text-3xl font-bold text-slate-900 dark:text-white mb-8">{title}</h1>}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
