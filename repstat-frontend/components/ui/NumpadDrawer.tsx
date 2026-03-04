"use client";

import { useEffect, useState } from "react";

interface NumpadDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  value: string | number | null;
  onChange: (value: string) => void;
  onConfirm?: () => void;
  confirmDisabled?: boolean;
}

export function NumpadDrawer({ isOpen, onClose, value, onChange, onConfirm, confirmDisabled }: NumpadDrawerProps) {
  const [localValue, setLocalValue] = useState(value?.toString() || "");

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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] flex flex-col bg-[var(--background)]/95 border-t border-[var(--border)] pb-safe shadow-2xl backdrop-blur-xl animate-in slide-in-from-bottom duration-200">
      <div 
        className="w-full max-w-lg mx-auto p-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2 px-1">
          <span className="text-[11px] uppercase tracking-wide app-muted font-bold">Gyors bevitel</span>
          <div className="flex items-center gap-2">
            <span className="text-sm font-mono text-[var(--foreground)]">{localValue || "—"}</span>
            <button
              onClick={onClose}
              className="h-7 w-7 inline-flex items-center justify-center rounded-full border border-[var(--border)] app-muted hover:text-[var(--foreground)]"
              title="Bezárás"
              aria-label="Bezárás"
            >
              ×
            </button>
          </div>
        </div>
        {/* Gombok */}
        <div className="grid grid-cols-4 gap-2">
          {/* Számok 1-9 */}
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              onClick={() => handleNumberClick(num.toString())}
              className="h-16 rounded-xl border border-[var(--border)] bg-[color:color-mix(in_oklab,var(--surface)_86%,transparent)] text-2xl font-bold text-[var(--foreground)] active:scale-[0.98] transition-all"
            >
              {num}
            </button>
          ))}
          
          {/* Törlés (Backspace) - Jobb oldali oszlop */}
          <button
            onClick={handleDelete}
            className="h-16 rounded-xl border border-red-500/35 text-2xl font-bold text-red-400 active:scale-[0.98] transition-all flex items-center justify-center col-start-4 row-start-1"
          >
            ⌫
          </button>

          {/* Bezárás (Kész - Pipa) - Jobb oldali oszlop, 2., 3. és 4. sor (hatalmas gomb) */}
          <button
            onClick={handleConfirm}
            disabled={confirmDisabled}
            className={`h-full rounded-xl text-4xl font-bold transition-colors col-start-4 row-start-2 row-span-3 flex items-center justify-center ${
                confirmDisabled 
                ? "border border-[var(--border)] text-[var(--muted)] cursor-not-allowed" 
                : "border border-[var(--accent)]/55 text-[var(--accent)] active:scale-[0.98]"
            }`}
          >
            ✓
          </button>

          {/* 0 (széles) és pont - Alsó sor */}
          <button
            onClick={() => handleNumberClick("0")}
            className="h-16 rounded-xl border border-[var(--border)] bg-[color:color-mix(in_oklab,var(--surface)_86%,transparent)] text-2xl font-bold text-[var(--foreground)] active:scale-[0.98] transition-all col-span-2"
          >
            0
          </button>
          <button
            onClick={() => handleNumberClick(".")} // Belsőleg pontot küldünk, hogy valid szám legyen
            className="h-16 rounded-xl border border-[var(--border)] bg-[color:color-mix(in_oklab,var(--surface)_86%,transparent)] text-2xl font-bold text-[var(--foreground)] active:scale-[0.98] transition-all"
          >
            ,
          </button>
        </div>
      </div>
    </div> 
  );
}
