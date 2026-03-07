"use client";

import { useEffect, useState } from "react";

export function AppStartupSplash() {
  // A kulcs a "true" kezdőérték: így a szerveroldali renderelésnél (SSR)
  // a splash screen már ott van a HTML-ben, és eltakarja a Dashboardot.
  const [isVisible, setIsVisible] = useState(true);
  const [opacity, setOpacity] = useState(1);
  const [shouldAnimate, setShouldAnimate] = useState(false);

  useEffect(() => {
    // Ellenőrizzük, hogy ebben a munkamenetben látta-e már a felhasználó a logót
    const hasSeenSplash = sessionStorage.getItem("repstat_splash_seen");

    if (hasSeenSplash) {
      // Ha már látta, azonnal eltüntetjük (villanás nélkül)
      setIsVisible(false);
      return;
    }

    // Ha még nem látta, akkor lejátsszuk az animációt
    setShouldAnimate(true);
    sessionStorage.setItem("repstat_splash_seen", "true");

    // 1. Kis várakozás, amíg a logo látható
    const fadeTimer = setTimeout(() => {
      setOpacity(0); // Átlátszóság csökkentése (fade out)
    }, 1200);

    // 2. Teljes eltüntetés a DOM-ból a fade out után
    const removeTimer = setTimeout(() => {
      setIsVisible(false);
    }, 1700); // 1200ms + 500ms transition idő

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, []);

  if (!isVisible) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[var(--background)] transition-opacity duration-500 ease-out"
      style={{ opacity }}
    >
      <div
        className={`flex flex-col items-center gap-4 ${
          shouldAnimate ? "animate-in fade-in zoom-in duration-500" : ""
        }`}
      >
        <div className="h-20 w-20 rounded-2xl bg-[var(--accent)] flex items-center justify-center shadow-xl shadow-[var(--accent)]/20">
          <span className="text-4xl font-black text-[var(--bg-elev)]">R</span>
        </div>
        <h1 className="text-3xl font-bold tracking-[0.2em] text-[var(--foreground)] uppercase">
          RepStat
        </h1>
      </div>
    </div>
  );
}