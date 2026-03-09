"use client";

import { useState, useRef } from "react";

interface WeeklyVolumeTrendChartProps {
  data: {
    date: string;
    label: string;
    volume: number;
  }[];
}

export function WeeklyVolumeTrendChart({ data }: WeeklyVolumeTrendChartProps) {
  const maxVal = Math.max(...data.map((w) => w.volume), 1000);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleInteraction = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    if (x < 0 || x > rect.width) return;
    
    const index = Math.floor((x / rect.width) * data.length);
    if (index >= 0 && index < data.length) {
      setActiveIndex(index);
    }
  };

  return (
    <div
      ref={containerRef}
      className="h-32 flex items-end gap-2 touch-none cursor-crosshair"
      onMouseLeave={() => setActiveIndex(null)}
      onMouseMove={(e) => handleInteraction(e.clientX)}
      onTouchStart={(e) => {
        e.stopPropagation(); // Megakadályozza a lapozást
        handleInteraction(e.touches[0].clientX);
      }}
      onTouchMove={(e) => {
        e.stopPropagation(); // Megakadályozza a lapozást
        handleInteraction(e.touches[0].clientX);
      }}
      onTouchEnd={() => setActiveIndex(null)}
    >
      {data.map((week, idx) => {
        const heightPct = (week.volume / maxVal) * 100;
        const isCurrentWeek = idx === data.length - 1;
        const isActive = idx === activeIndex;
        
        // Ha van aktív elem, csak az legyen teli színű, egyébként az aktuális hét
        const opacityClass = activeIndex !== null 
          ? (isActive ? "opacity-100" : "opacity-30")
          : (isCurrentWeek ? "opacity-100" : "opacity-30");

        return (
          <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end relative">
            {isActive && (
              <div className="absolute -top-10 left-1/2 -translate-x-1/2 text-[10px] font-bold text-[var(--foreground)] bg-[var(--bg-elev)] px-2 py-1 rounded shadow-sm border border-[var(--border)] whitespace-nowrap z-20 flex flex-col items-center pointer-events-none animate-in fade-in zoom-in-95 duration-75">
                <span>{Math.round(week.volume).toLocaleString("hu-HU")} kg</span>
                <span className="text-[9px] font-normal app-muted">{week.label}</span>
              </div>
            )}
            <div
              className={`w-full rounded-t-md transition-all duration-200 ease-out bg-[var(--accent)] ${opacityClass}`}
              style={{ height: week.volume === 0 ? "2px" : `${heightPct}%` }}
            />
          </div>
        );
      })}
    </div>
  );
}