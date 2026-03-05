"use client";

import { useEffect, useRef, useState } from "react";

interface NumpadDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  value: string | number | null;
  onChange: (value: string) => void;
  onConfirm?: () => void;
  confirmDisabled?: boolean;
  confirmLabel?: string;
  onHeightChange?: (height: number) => void;
}

export function NumpadDrawer({
  isOpen,
  onClose,
  value,
  onChange,
  onConfirm,
  confirmDisabled,
  confirmLabel = "✓",
  onHeightChange,
}: NumpadDrawerProps) {
  const [localValue, setLocalValue] = useState(value?.toString() || "");
  const panelRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Szinkronizálás a külső value-val, de okosan (hogy a "12." ne vesszen el)
  useEffect(() => {
    const stringVal = value?.toString() ?? "";
    
    // Ha a számérték megegyezik, és a helyi értékben van pont (pl. "12." vs 12),
    // akkor NE írjuk felül, mert épp gépel a felhasználó.
    if (localValue.endsWith(".") && parseFloat(localValue) === parseFloat(stringVal)) {
        return;
    }
    if (localValue === "0." && stringVal === "0") return;

    if (stringVal !== localValue) {
        const id = window.requestAnimationFrame(() => setLocalValue(stringVal));
        return () => window.cancelAnimationFrame(id);
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) {
      onHeightChange?.(0);
      return;
    }

    const panel = panelRef.current;
    if (!panel) return;

    const emitHeight = () => {
      onHeightChange?.(panel.getBoundingClientRect().height);
    };

    emitHeight();

    const observer = new ResizeObserver(() => emitHeight());
    observer.observe(panel);
    window.addEventListener("resize", emitHeight);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", emitHeight);
      onHeightChange?.(0);
    };
  }, [isOpen, onHeightChange]);

  const handleNumberClick = (num: string) => {
    if (num === "." && localValue.includes(".")) return;
    const newValue = localValue + num;
    setLocalValue(newValue);
    onChange(newValue);
  };

  const handleDelete = () => {
    const newValue = localValue.slice(0, -1);
    setLocalValue(newValue);
    onChange(newValue);
  };

  const handleConfirm = () => {
    if (confirmDisabled) return;
    if (onConfirm) {
        onConfirm();
    }
  };

  function handleTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;

    // Csak mobil/coarse pointer eszközön engedjük a swipe-close-t
    if (!window.matchMedia("(pointer: coarse)").matches) return;

    const touch = event.changedTouches[0];
    if (!touch) return;

    const deltaY = touch.clientY - start.y;
    const deltaX = Math.abs(touch.clientX - start.x);

    // Lefelé húzásra zárunk; vízszintes mozgást figyelmen kívül hagyjuk
    if (deltaY > 90 && deltaY > deltaX) {
      onClose();
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] pointer-events-none">
      <div
        className="absolute inset-x-0 bottom-0 pb-safe animate-in slide-in-from-bottom duration-200 pointer-events-auto md:pl-72"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div ref={panelRef} className="w-full max-w-lg mx-auto p-2">
          {/* Gombok */}
          <div className="grid grid-cols-4 gap-2">
            {/* Számok 1-9 */}
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <button
                key={num}
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  handleNumberClick(num.toString());
                }}
                className="h-14 rounded-md bg-[color:color-mix(in_oklab,var(--surface)_16%,transparent)] text-2xl font-bold text-[var(--foreground)] hover:text-[var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--surface)_28%,transparent)] active:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] active:scale-[0.98] transition-all"
              >
                {num}
              </button>
            ))}
            
            {/* Törlés (Backspace) - Jobb oldali oszlop */}
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handleDelete();
              }}
              className="h-14 rounded-md bg-[color:color-mix(in_oklab,var(--surface)_16%,transparent)] text-2xl font-bold text-red-400 hover:text-red-300 hover:bg-red-500/10 active:bg-red-500/20 active:scale-[0.98] transition-all flex items-center justify-center col-start-4 row-start-1"
            >
              ⌫
            </button>
  
            {/* Bezárás (Kész - Pipa) - Jobb oldali oszlop, 2., 3. és 4. sor (hatalmas gomb) */}
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handleConfirm();
              }}
              disabled={confirmDisabled}
              className={`h-full rounded-md bg-[color:color-mix(in_oklab,var(--surface)_16%,transparent)] font-bold transition-colors col-start-4 row-start-2 row-span-3 flex items-center justify-center ${
                  confirmDisabled 
                  ? "text-[var(--muted)] cursor-not-allowed" 
                  : "text-[var(--accent)] hover:text-[var(--accent-strong)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] active:bg-[color:color-mix(in_oklab,var(--accent)_18%,transparent)] active:scale-[0.98]"
              }`}
            >
              <span className={confirmLabel.length > 2 ? "text-base uppercase tracking-wide" : "text-4xl"}>
                {confirmLabel}
              </span>
            </button>
  
            {/* 0 (széles) és pont - Alsó sor */}
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handleNumberClick("0");
              }}
              className="h-14 rounded-md bg-[color:color-mix(in_oklab,var(--surface)_16%,transparent)] text-2xl font-bold text-[var(--foreground)] hover:text-[var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--surface)_28%,transparent)] active:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] active:scale-[0.98] transition-all col-span-2"
            >
              0
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handleNumberClick(".");
              }} // Belsőleg pontot küldünk, hogy valid szám legyen
              className="h-14 rounded-md bg-[color:color-mix(in_oklab,var(--surface)_16%,transparent)] text-2xl font-bold text-[var(--foreground)] hover:text-[var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--surface)_28%,transparent)] active:bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] active:scale-[0.98] transition-all"
            >
              ,
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
