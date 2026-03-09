"use client";

import { useState, useRef } from "react";
import type { OneRMResponse } from "@/lib/analytics/types";

interface OneRMChartProps {
  data: OneRMResponse;
  showLabels?: boolean;
  className?: string;
}

export function OneRMChart({ data, showLabels = true, className = "h-24" }: OneRMChartProps) {
  const firstSeries = data.items[0];
  const totalPoints = firstSeries ? firstSeries.points.length : 0;

  let maxPoints = 8;
  if (totalPoints > 8) maxPoints = 12;
  if (totalPoints > 12) maxPoints = 16;

  const points = firstSeries ? [...firstSeries.points].slice(-maxPoints) : [];
  const maxValue = Math.max(1, ...points.map((p) => p.estimated_1rm));
  const emptySlots = Math.max(0, maxPoints - points.length);
  
  // Interakcióhoz
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleInteraction = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    if (x < 0 || x > rect.width) return;
    
    // Mivel ez grid, és nem flex, de egyenletes eloszlású, a matek ugyanaz
    const index = Math.floor((x / rect.width) * maxPoints);
    if (index >= 0 && index < points.length) {
      setActiveIndex(index);
    } else {
      setActiveIndex(null); // Üres helyre mutat
    }
  };

  if (!firstSeries && points.length === 0) {
    return <p className="app-muted text-sm">Nincs 1RM idősor adat.</p>;
  }

  return (
    <div className="space-y-3 h-full flex flex-col">
      {showLabels && (
        <p className="text-xs app-muted">
          Gyakorlat: <span className="text-[var(--foreground)]">{firstSeries.exercise_name ?? `#${firstSeries.exercise_id}`}</span>
        </p>
      )}
      <div
        ref={containerRef}
        className={`grid gap-1.5 items-end touch-none cursor-crosshair ${className}`}
        style={{ gridTemplateColumns: `repeat(${maxPoints}, minmax(0, 1fr))` }}
        onMouseLeave={() => setActiveIndex(null)}
        onMouseMove={(e) => handleInteraction(e.clientX)}
        onTouchStart={(e) => { e.stopPropagation(); handleInteraction(e.touches[0].clientX); }}
        onTouchMove={(e) => { e.stopPropagation(); handleInteraction(e.touches[0].clientX); }}
        onTouchEnd={() => setActiveIndex(null)}
      >
        {points.map((point, idx) => {
          const height = Math.max(10, Math.round((point.estimated_1rm / maxValue) * 100));
          const isLast = point === points[points.length - 1];
          const isActive = idx === activeIndex;

          const opacityClass = activeIndex !== null 
            ? (isActive ? "opacity-100" : "opacity-30")
            : (isLast ? "opacity-100" : "opacity-40");

          return (
            <div key={point.timestamp.toString()} className="h-full flex flex-col justify-end relative">
              {isActive && (
                <div className="absolute -top-10 left-1/2 -translate-x-1/2 text-[10px] font-bold text-[var(--foreground)] bg-[var(--bg-elev)] px-2 py-1 rounded shadow-sm border border-[var(--border)] whitespace-nowrap z-20 flex flex-col items-center pointer-events-none animate-in fade-in zoom-in-95 duration-75">
                  <span>{Math.round(point.estimated_1rm)} kg</span>
                  <span className="text-[9px] font-normal app-muted">{new Date(point.timestamp).toLocaleDateString("hu-HU", { month: 'short', day: 'numeric' })}</span>
                </div>
              )}
              <div
                className={`w-full rounded-t-md transition-all duration-200 ease-out bg-[var(--accent)] ${opacityClass}`}
                style={{ height: `${height}%` }}
              />
            </div>
          );
        })}
        {/* Placeholder (üres) oszlopok a jobb oldalon, ha kevés az adat */}
        {Array.from({ length: emptySlots }).map((_, i) => (
          <div
            key={`empty-${i}`}
            className="rounded-t-md bg-[var(--foreground)]/5"
            style={{ height: "4px" }}
          />
        ))}
      </div>
      {showLabels && (
        <p className="text-xs app-muted">Utolsó {maxPoints} alkalom</p>
      )}
    </div>
  );
}
