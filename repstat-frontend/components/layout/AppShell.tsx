"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { API_URL, clearToken } from "@/lib/api";

interface AppShellProps {
  title?: string;
  children: React.ReactNode;
}

const navItems = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/planner", label: "Tervező" },
  { href: "/blocks", label: "Blokkok" },
  { href: "/exercises", label: "Gyakorlatok" },
];

export function AppShell({ title, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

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
          {navItems.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <button
                key={item.href}
                onClick={() => handleNavClick(item.href)}
                className={[
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition",
                  active
                    ? "bg-emerald-500 text-slate-900 font-semibold"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white",
                ].join(" ")}
              >
                {item.label}
              </button>
            );
          })}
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
            {navItems.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <button
                  key={item.href}
                  onClick={() => handleNavClick(item.href)}
                  className={[
                    "w-full text-left px-3 py-2 rounded-lg text-sm transition",
                    active
                      ? "bg-emerald-500 text-slate-900 font-semibold"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white",
                  ].join(" ")}
                >
                  {item.label}
                </button>
              );
            })}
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
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-6 py-4 md:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
