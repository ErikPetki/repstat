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
          "w-full text-left px-3 py-2 rounded-lg text-sm transition",
          pathname === "/dashboard"
            ? "bg-emerald-500 text-slate-900 font-semibold"
            : "text-slate-300 hover:bg-slate-800 hover:text-white",
        ].join(" ")}
      >
        Dashboard
      </button>

      <button
        onClick={() => handleNavClick("/history")}
        className={[
          "w-full text-left px-3 py-2 rounded-lg text-sm transition",
          pathname === "/history"
            ? "bg-emerald-500 text-slate-900 font-semibold"
            : "text-slate-300 hover:bg-slate-800 hover:text-white",
        ].join(" ")}
      >
        Edzéstörténet
      </button>

      <div className="pt-4 pb-1 px-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
        Tervek
      </div>
      
      {plans.map((plan) => {
        const isActive = pathname === "/planner" && searchParams.get("id") === plan.id.toString();
        return (
          <button
            key={plan.id}
            onClick={() => handleNavClick(`/planner?id=${plan.id}`)}
            className={[
              "w-full text-left px-3 py-2 rounded-lg text-sm transition",
              isActive
                ? "bg-emerald-500 text-slate-900 font-semibold"
                : "text-slate-300 hover:bg-slate-800 hover:text-white",
            ].join(" ")}
          >
            {plan.name}
          </button>
        );
      })}

      <button
        onClick={() => handleNavClick("/planner")}
        className={[
          "w-full text-left px-3 py-2 rounded-lg text-sm transition flex items-center gap-2",
          pathname === "/planner" && !searchParams.get("id")
            ? "bg-emerald-500 text-slate-900 font-semibold"
            : "text-slate-400 hover:bg-slate-800 hover:text-white",
        ].join(" ")}
      >
        <span className="text-lg leading-none">+</span> Új terv
      </button>

      <div className="pt-4 pb-1 px-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
        Egyéb
      </div>

      <button
        onClick={() => handleNavClick("/exercises")}
        className={[
          "w-full text-left px-3 py-2 rounded-lg text-sm transition",
          pathname.startsWith("/exercises")
            ? "bg-emerald-500 text-slate-900 font-semibold"
            : "text-slate-300 hover:bg-slate-800 hover:text-white",
        ].join(" ")}
      >
        Gyakorlatok
      </button>
    </>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex">
      {/* --- Sidebar (desktop) --- */}
      <aside className="hidden md:flex w-64 flex-col border-r border-slate-800 bg-slate-950/90">
        <div className="h-14 flex items-center px-4 border-b border-slate-800">
          <span className="text-sm font-semibold text-emerald-400">
            RepStat
          </span>
        </div>

        <nav className="flex-1 flex flex-col gap-1 p-3">
          {renderNavLinks()}
        </nav>

        <div className="p-3 border-t border-slate-800 text-xs text-slate-500">
          <button
            onClick={handleLogout}
            className="w-full mb-2 text-left px-3 py-2 rounded-lg text-sm border border-slate-700 text-slate-200 hover:bg-slate-800"
          >
            Kijelentkezés
          </button>
          © {new Date().getFullYear()} RepStat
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
        <aside className="absolute left-0 top-0 bottom-0 w-64 bg-slate-950 border-r border-slate-800 p-4">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-semibold text-emerald-400">
              RepStat
            </span>
            <button
              onClick={() => setMobileOpen(false)}
              className="text-slate-400 hover:text-white text-xl leading-none"
            >
              ×
            </button>
          </div>

          <nav className="flex flex-col gap-1">
            {renderNavLinks()}
            <button
              onClick={handleLogout}
              className="mt-3 w-full text-left px-3 py-2 rounded-lg text-sm border border-slate-700 text-slate-200 hover:bg-slate-800"
            >
              Kijelentkezés
            </button>
          </nav>
        </aside>
      </div>

      {/* --- Felső sáv + tartalom --- */}
      <div className="flex-1 flex flex-col">
        {/* Topbar */}
        <header className="h-14 border-b border-slate-800 flex items-center justify-between px-4 md:px-6 bg-slate-950/90 backdrop-blur">
          <div className="flex items-center gap-3">
            {/* mobil hamburger */}
            <button
              className="md:hidden inline-flex items-center justify-center rounded-md border border-slate-700 p-1.5 text-slate-200 hover:bg-slate-800"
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
                <h1 className="text-sm md:text-base font-semibold text-slate-100">
                  {title}
                </h1>
              )}
            </div>
          </div>

          {/* jobb oldal – ide később jöhet profil, logout stb. */}
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="hidden sm:inline">Gym mode on 💪</span>
            <button
              onClick={handleLogout}
              className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded border border-slate-700 text-slate-200 hover:bg-slate-800"
            >
              Kijelentkezés
            </button>
          </div>
        </header>

        {/* Tartalom */}
        <main
          key={pathname + searchParams.toString()}
          className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-6 py-4 md:py-6 animate-in fade-in slide-in-from-bottom-4 duration-300"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
