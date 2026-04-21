"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { API_URL, clearToken } from "@/lib/api";
import { usePlannerContext } from "@/contexts/PlannerContext";

interface AppShellProps {
  title?: string;
  mobileTitle?: string;
  headerActions?: React.ReactNode;
  mobileHeaderContent?: React.ReactNode;
  mobileHeaderActions?: React.ReactNode;
  mobileHeaderPushBehavior?: "always" | "top-only";
  disableRouteTransition?: boolean;
  children: React.ReactNode;
  fullBleed?: boolean;
  hideMobileHeader?: boolean;
  mobileBrandOnly?: boolean;
}

const AppShellMobileMenuContext = createContext<(() => void) | null>(null);
const MOBILE_SWIPE_NAV_ORDER = ["/settings", "/statistics", "/dashboard", "/planner", "/history"] as const;

function normalizeSwipePath(pathname: string): (typeof MOBILE_SWIPE_NAV_ORDER)[number] | null {
  if (pathname.startsWith("/statistics")) return "/statistics";
  if (pathname.startsWith("/planner")) return "/planner";
  if (pathname.startsWith("/workout")) return "/dashboard";
  if (pathname.startsWith("/dashboard")) return "/dashboard";
  if (pathname.startsWith("/history")) return "/history";
  if (pathname.startsWith("/settings")) return "/settings";
  return null;
}

function getSwipeTargetHref(pathname: string, step: 1 | -1): string | null {
  const normalized = normalizeSwipePath(pathname);
  if (!normalized) return null;
  const index = MOBILE_SWIPE_NAV_ORDER.indexOf(normalized);
  if (index < 0) return null;
  const nextIndex = index + step;
  if (nextIndex < 0 || nextIndex >= MOBILE_SWIPE_NAV_ORDER.length) return null;
  return MOBILE_SWIPE_NAV_ORDER[nextIndex];
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA";
}

function isSwipeExcluded(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return !!target.closest("[data-prevent-swipe-nav]");
}

export function useAppShellMobileMenu() {
  return useContext(AppShellMobileMenuContext);
}

export function AppShell({
  title,
  mobileTitle,
  headerActions,
  mobileHeaderContent,
  mobileHeaderActions,
  mobileHeaderPushBehavior = "always",
  disableRouteTransition = true,
  children,
  fullBleed = false,
  hideMobileHeader = false,
  mobileBrandOnly = false,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [searchString, setSearchString] = useState("");
  const { plans } = usePlannerContext();
  const openMobileMenu = useMemo(() => null, []);
  const swipeStateRef = useRef({
    active: false,
    triggered: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
  });
  const [mobileInputFocused, setMobileInputFocused] = useState(false);
  const [mobileViewportBottomInset, setMobileViewportBottomInset] = useState(0);
  const [measuredMobileHeaderHeight, setMeasuredMobileHeaderHeight] = useState<number | null>(null);
  const [mobileMainScrollTop, setMobileMainScrollTop] = useState(0);
  const mobileHeaderRef = useRef<HTMLElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const searchParams = useMemo(() => new URLSearchParams(searchString), [searchString]);
  const plannerQueryId = searchParams.get("id");
  const hasPlannerQueryId = plannerQueryId !== null && plannerQueryId.trim() !== "";
  const isActiveWorkoutRoute = /^\/workout\/\d+$/.test(pathname);
  const showMobileBottomNav = !isActiveWorkoutRoute;
  const resolvedMobileTitle = mobileTitle ?? title;
  const isDashboard = pathname === "/dashboard";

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
    
    // Kezdeti érték beállítása a kliensen
    setSearchString(window.location.search);
    
    const onPopState = () => setSearchString(window.location.search);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    
    const onFocusIn = (event: FocusEvent) => {
      if (!window.matchMedia("(max-width: 767px)").matches) return;
      if (isEditableTarget(event.target)) {
        setMobileInputFocused(true);
      }
    };

    const onFocusOut = () => {
      if (!window.matchMedia("(max-width: 767px)").matches) return;
      const active = document.activeElement;
      if (!isEditableTarget(active)) {
        setMobileInputFocused(false);
      }
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);

    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const viewport = window.visualViewport;
    if (!viewport) return;

    let rafId = 0;

    const updateViewportInset = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const nextInset = Math.max(
          0,
          Math.round(window.innerHeight - (viewport.height + viewport.offsetTop))
        );
        setMobileViewportBottomInset((prev) => (prev === nextInset ? prev : nextInset));
        if (nextInset === 0 && !isEditableTarget(document.activeElement)) {
          setMobileInputFocused(false);
        }
      });
    };

    updateViewportInset();
    viewport.addEventListener("resize", updateViewportInset);
    viewport.addEventListener("scroll", updateViewportInset);
    window.addEventListener("resize", updateViewportInset);

    return () => {
      cancelAnimationFrame(rafId);
      viewport.removeEventListener("resize", updateViewportInset);
      viewport.removeEventListener("scroll", updateViewportInset);
      window.removeEventListener("resize", updateViewportInset);
    };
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

  const handleNavClick = useCallback((href: string) => {
    if (typeof window !== "undefined") {
      const queryStart = href.indexOf("?");
      setSearchString(queryStart >= 0 ? href.slice(queryStart) : "");
    }
    const prefetchHref = href.split("?")[0] ?? href;
    router.prefetch(prefetchHref);
    router.push(href);
  }, [router]);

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

  function navClasses(isActive: boolean) {
    return `w-full py-3 px-2 rounded-md text-center md:text-left text-lg md:text-[0.95rem] font-semibold transition-colors md:rounded-none md:px-1 ${
      isActive
        ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_14%,transparent)] md:bg-transparent"
        : "text-[var(--foreground)] hover:text-[var(--accent-strong)] hover:bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)] md:bg-transparent md:hover:bg-transparent"
    }`;
  }

  const renderNavLinks = () => (
    <>
      <button onClick={() => handleNavClick("/dashboard")} className={navClasses(pathname === "/dashboard")}>
        Dashboard
      </button>

      <button onClick={() => handleNavClick("/statistics")} className={navClasses(pathname === "/statistics")}>
        Statisztika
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

      <div className="app-section-label px-3 pt-5 pb-2 text-center md:text-left text-xs">Edzéstervek</div>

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
        Új edzésterv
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

  const mobileStartWorkoutHref =
    activeWorkoutSessionId !== null ? `/workout/${activeWorkoutSessionId}` : "/dashboard";
  const mobileBaseHeaderHeight = "calc(56px + env(safe-area-inset-top))";
  const mobileHeaderHeight = measuredMobileHeaderHeight
    ? `${Math.round(measuredMobileHeaderHeight)}px`
    : mobileBaseHeaderHeight;
  const mobileBottomNavMinHeight = "calc(56px + env(safe-area-inset-bottom))";
  const mobileGlassOverlayStyle = {
    backgroundColor: "transparent",
    backdropFilter: "blur(7px)",
    WebkitBackdropFilter: "blur(7px)",
  } as const;
  const isKeyboardLikelyOpen = mobileViewportBottomInset > 80;
  const hideMobileBottomNav = mobileInputFocused || isKeyboardLikelyOpen;
  const mobileNavVisible = !hideMobileBottomNav;

  useEffect(() => {
    const current = normalizeSwipePath(pathname);
    if (!current) return;
    const index = MOBILE_SWIPE_NAV_ORDER.indexOf(current);
    if (index < 0) return;
    const prev = MOBILE_SWIPE_NAV_ORDER[index - 1];
    const next = MOBILE_SWIPE_NAV_ORDER[index + 1];
    if (prev) router.prefetch(prev);
    if (next) router.prefetch(next);
  }, [pathname, router]);

  useEffect(() => {
    const baseRoutes = ["/dashboard", "/statistics", "/history", "/planner", "/exercises", "/settings"];
    const routesToWarm = activeWorkoutSessionId !== null
      ? [...baseRoutes, `/workout/${activeWorkoutSessionId}`]
      : baseRoutes;
    routesToWarm.forEach((href) => router.prefetch(href));
  }, [activeWorkoutSessionId, router]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!showMobileBottomNav || hideMobileBottomNav) return;

    const canNavigateBySwipeStep = (step: 1 | -1) => {
      if (!pathname.startsWith("/settings")) return true;
      if (step === 1) return document.body.dataset.settingsInnerTab === "about";
      return document.body.dataset.settingsInnerTab === "account";
    };

    const onTouchStart = (event: TouchEvent) => {
      if (!window.matchMedia("(max-width: 767px)").matches) return;
      if (event.touches.length !== 1) return;
      if (isEditableTarget(event.target)) return;
      if (isSwipeExcluded(event.target)) return;

      const touch = event.touches[0];
      swipeStateRef.current = {
        active: true,
        triggered: false,
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastY: touch.clientY,
      };
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!swipeStateRef.current.active) return;
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      swipeStateRef.current.lastX = touch.clientX;
      swipeStateRef.current.lastY = touch.clientY;

      const deltaX = swipeStateRef.current.lastX - swipeStateRef.current.startX;
      const deltaY = swipeStateRef.current.lastY - swipeStateRef.current.startY;
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);
      const isHorizontal = absX > absY * 1.2;
      if (!isHorizontal || absX < 48 || swipeStateRef.current.triggered) return;

      const step: 1 | -1 = deltaX < 0 ? 1 : -1;
      if (!canNavigateBySwipeStep(step)) return;

      swipeStateRef.current.triggered = true;
      swipeStateRef.current.active = false;
      const targetHref = getSwipeTargetHref(pathname, step);
      if (!targetHref || targetHref === pathname) return;
      handleNavClick(targetHref);
    };

    const commitSwipe = () => {
      if (!swipeStateRef.current.active) return;
      swipeStateRef.current.active = false;

      const deltaX = swipeStateRef.current.lastX - swipeStateRef.current.startX;
      const deltaY = swipeStateRef.current.lastY - swipeStateRef.current.startY;
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);
      const isHorizontal = absX > absY * 1.2;
      if (!isHorizontal || absX < 56 || swipeStateRef.current.triggered) return;

      const step: 1 | -1 = deltaX < 0 ? 1 : -1;
      if (!canNavigateBySwipeStep(step)) return;
      const targetHref = getSwipeTargetHref(pathname, step);
      if (!targetHref || targetHref === pathname) return;
      handleNavClick(targetHref);
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", commitSwipe, { passive: true });
    window.addEventListener("touchcancel", commitSwipe, { passive: true });

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", commitSwipe);
      window.removeEventListener("touchcancel", commitSwipe);
    };
  }, [pathname, showMobileBottomNav, hideMobileBottomNav, handleNavClick]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const headerEl = mobileHeaderRef.current;
    if (!headerEl) return;

    const update = () => {
      const next = Math.round(headerEl.getBoundingClientRect().height);
      setMeasuredMobileHeaderHeight((prev) => (prev === next ? prev : next));
    };

    update();
    const observer = new ResizeObserver(() => update());
    observer.observe(headerEl);
    window.addEventListener("resize", update);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [hideMobileHeader, mobileBrandOnly, mobileHeaderContent, resolvedMobileTitle]);

  useEffect(() => {
    const mainEl = mainScrollRef.current;
    if (!mainEl) return;

    let rafId = 0;
    const update = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setMobileMainScrollTop(mainEl.scrollTop);
      });
    };

    update();
    mainEl.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      mainEl.removeEventListener("scroll", update);
    };
  }, [pathname, searchString]);

  const mobileItemClasses = (active: boolean) =>
    `h-12 rounded-xl flex items-center justify-center active:scale-110 ${
      active
        ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_16%,transparent)]"
        : "text-[var(--foreground)]/75"
    }`;

  const mobileBottomNav =
    showMobileBottomNav ? (
      <nav
        className={`md:hidden absolute inset-x-0 bottom-0 z-30 isolate ${
          mobileNavVisible ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-2 pointer-events-none"
        }`}
        style={{
          minHeight: mobileBottomNavMinHeight,
        }}
      >
        <div
          className="absolute inset-0"
          style={mobileGlassOverlayStyle}
        />
        <div
          className="relative grid grid-cols-5 items-end px-3 pt-1"
          style={{
            minHeight: mobileBottomNavMinHeight,
            paddingBottom: "env(safe-area-inset-bottom)",
          }}
        >
              <button
                type="button"
                onClick={() => handleNavClick("/settings")}
                className={mobileItemClasses(pathname === "/settings")}
                aria-label="Settings"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="h-6 w-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => handleNavClick("/statistics")}
                className={mobileItemClasses(pathname === "/statistics")}
                aria-label="Statisztika"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="h-6 w-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v18m0 0h18M7.5 16.5l3.75-3.75 3 3 5.25-6.75" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => handleNavClick(mobileStartWorkoutHref)}
                className="h-12 rounded-xl flex items-center justify-center text-[var(--accent)]"
                aria-label="Gyors indítás"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-7 w-7">
                  <path fillRule="evenodd" d="M4.5 5.653c0-1.426 1.529-2.33 2.779-1.643l11.54 6.348c1.295.712 1.295 2.573 0 3.285L7.28 19.991c-1.25.687-2.779-.217-2.779-1.643V5.653z" clipRule="evenodd" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => handleNavClick("/planner")}
                className={mobileItemClasses(pathname === "/planner")}
                aria-label="Planner"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="h-6 w-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.008v.008H3.75V6.75Zm0 5.25h.008v.008H3.75V12Zm0 5.25h.008v.008H3.75v-.008Z" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => handleNavClick("/history")}
                className={mobileItemClasses(pathname.startsWith("/history"))}
                aria-label="History"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="h-6 w-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2m5-2a9 9 0 1 1-3.078-6.767M12 3v3m0 12v3m9-9h-3M6 12H3" />
                </svg>
              </button>
        </div>
      </nav>
    ) : null;

  const shouldPushByTopRule = mobileHeaderPushBehavior === "always" || mobileMainScrollTop <= 32;
  const mobileMainPaddingTop = !hideMobileHeader
    ? shouldPushByTopRule
      ? mobileHeaderHeight
      : mobileBaseHeaderHeight
    : undefined;
  const routeKey = pathname + searchString;
  const pageTransition = reduceMotion
    ? { duration: 0.01 }
    : { duration: 0.14, ease: [0.2, 0.8, 0.2, 1] as const };
  const desktopShellOverlayStyle = {
    backgroundImage:
      "linear-gradient(180deg, color-mix(in oklab, var(--background) 88%, transparent) 0%, color-mix(in oklab, var(--surface) 92%, transparent) 56%, color-mix(in oklab, var(--bg-elev) 86%, transparent) 100%)",
    backdropFilter: "blur(10px)",
    WebkitBackdropFilter: "blur(10px)",
  } as const;
  const renderDesktopPageHeader = () =>
    title ? (
      <div className="hidden md:flex items-center justify-between gap-4 mb-5 -mt-10 px-0 py-0">
        <h1 className="text-3xl font-bold tracking-tight text-[var(--foreground)]">{title}</h1>
        {headerActions}
      </div>
    ) : null;

  return (
    <AppShellMobileMenuContext.Provider value={openMobileMenu}>
      <div className="h-lvh md:min-h-screen bg-[var(--background)] text-[var(--foreground)] font-sans flex overflow-hidden">
      <aside className="hidden md:flex w-64 flex-col border-r border-[var(--border)] text-[var(--foreground)] flex-shrink-0 shadow-[inset_-1px_0_0_color-mix(in_oklab,var(--border)_70%,transparent)]" style={desktopShellOverlayStyle}>
        <div className="h-16 flex items-center px-6 border-b border-[var(--border)]">
          <span className="text-lg font-black uppercase tracking-[0.14em] text-[var(--accent)]">RepStat</span>
        </div>

        <nav className="flex-1 flex flex-col px-4 py-4 overflow-y-auto">{renderNavLinks()}</nav>

      <div className="px-4 pb-3 flex flex-col">
          <button
            onClick={() => handleNavClick("/settings")}
            className="w-full py-3 px-2 rounded-md text-center md:text-left text-lg md:text-base font-semibold transition-colors text-[var(--foreground)] hover:text-[var(--accent-strong)] hover:bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)] md:bg-transparent md:hover:bg-transparent"
          >
            Beállítások
          </button>
          <button onClick={handleLogout} className="w-full py-3 px-2 rounded-md text-center md:text-left text-lg md:text-base font-semibold transition-colors text-[var(--foreground)] hover:text-[var(--accent-strong)] hover:bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)] md:bg-transparent md:hover:bg-transparent">
            Kijelentkezés
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden relative">
        {!hideMobileHeader && (
          <header
            ref={mobileHeaderRef}
            className="md:hidden fixed top-0 left-0 right-0 flex-shrink-0 z-30 isolate"
            style={{
              paddingTop: "env(safe-area-inset-top)",
              minHeight: "calc(56px + env(safe-area-inset-top))",
            }}
          >
            <div
              className="absolute inset-0"
              style={mobileGlassOverlayStyle}
            />
            {mobileBrandOnly ? (
              <div className="relative flex min-h-[56px] items-center justify-center px-4">
                <span className="text-[clamp(1.55rem,6.3vw,2rem)] leading-none font-black uppercase tracking-[0.18em] text-[var(--accent)]">
                  REPSTAT
                </span>
              </div>
            ) : (
              <div className="relative">
                <div className="flex min-h-[56px] items-center justify-between px-4">
                  {isDashboard ? (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <span className="text-3xl font-black uppercase tracking-[0.14em] text-[var(--accent)]">RepStat</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-black uppercase tracking-[0.14em] text-[var(--accent)]">RepStat</span>
                      {resolvedMobileTitle && <h1 className="text-base font-semibold text-[var(--foreground)]">{resolvedMobileTitle}</h1>}
                    </div>
                  )}

                  <div className={`flex items-center gap-2 ${isDashboard ? "ml-auto z-10" : ""}`}>
                    {mobileHeaderActions}
                    <button onClick={handleLogout} className="app-btn-secondary text-xs px-2.5 py-1.5 hidden sm:inline-flex items-center">
                      Kijelentkezés
                    </button>
                  </div>
                </div>
                {mobileHeaderContent && (
                  <div className="px-4 py-2">
                    {mobileHeaderContent}
                  </div>
                )}
              </div>
            )}
          </header>
        )}
        {mobileInputFocused && (
          <button
            type="button"
            onClick={() => {
              const active = document.activeElement as HTMLElement | null;
              active?.blur();
            }}
            className="md:hidden fixed right-4 z-40 app-btn-secondary text-xs px-3 py-1.5"
            style={{ top: "calc(env(safe-area-inset-top) + 8px)" }}
          >
            Done
          </button>
        )}

        <main
          ref={mainScrollRef}
          className={`flex-1 min-h-0 w-full overflow-y-auto overscroll-contain ${
            showMobileBottomNav ? "pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0" : ""
          } md:pt-0`}
          style={mobileMainPaddingTop ? { paddingTop: mobileMainPaddingTop } : undefined}
        >
          {disableRouteTransition ? (
            fullBleed ? (
              <div className="h-full w-full">{children}</div>
            ) : (
              <div className="max-w-6xl mx-auto px-4 md:px-8 lg:px-10 py-5 md:pt-0 md:pb-8">
                {renderDesktopPageHeader()}
                {children}
              </div>
            )
          ) : (
            <AnimatePresence mode="sync">
              {fullBleed ? (
                <motion.div
                  key={routeKey}
                  className="h-full w-full"
                  initial={reduceMotion ? undefined : { opacity: 0, y: 10 }}
                  animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={pageTransition}
                >
                  {children}
                </motion.div>
              ) : (
                <motion.div
                  key={routeKey}
                  className="max-w-6xl mx-auto px-4 md:px-8 lg:px-10 py-5 md:pt-0 md:pb-8"
                  initial={reduceMotion ? undefined : { opacity: 0, y: 10 }}
                  animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={pageTransition}
                >
                  {renderDesktopPageHeader()}
                  {children}
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </main>
        {mobileBottomNav}

      </div>
      </div>
    </AppShellMobileMenuContext.Provider>
  );
}
