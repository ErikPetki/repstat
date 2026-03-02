"use client";

import { useEffect, useState } from "react";

interface NumpadDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (value: string) => void;
  initialValue: string | number | null;
  title: string;
  onNext?: () => void; // Új prop a Tab funkcióhoz
}

export function NumpadDrawer({ isOpen, onClose, onSave, initialValue, title, onNext }: NumpadDrawerProps) {
  const [value, setValue] = useState("");

  useEffect(() => {
    if (isOpen) {
      setValue(initialValue?.toString() || "");
    }
  }, [isOpen, initialValue]);

  const handleNumberClick = (num: string) => {
    if (num === "." && value.includes(".")) return;
    setValue((prev) => prev + num);
  };

  const handleDelete = () => {
    setValue((prev) => prev.slice(0, -1));
  };

  const handleSave = () => {
    onSave(value);
    onClose();
  };

  const handleNext = () => {
    onSave(value); // Elmentjük a jelenlegit
    if (onNext) {
        onNext(); // És ugrunk
    } else {
        onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] flex flex-col bg-slate-900 border-t border-slate-800 pb-safe shadow-2xl animate-in slide-in-from-bottom duration-200">
      <div 
        className="w-full max-w-lg mx-auto p-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fejléc */}
        <div className="flex justify-between items-center mb-2 px-2">
          <h3 className="text-emerald-500 text-xs font-bold uppercase tracking-wider">{title}</h3>
          <div className="text-2xl font-bold text-white font-mono">
            {value || <span className="text-slate-600">0</span>}
          </div>
        </div>

        {/* Gombok */}
        <div className="grid grid-cols-4 gap-1">
          {/* Számok 1-9 */}
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              onClick={() => handleNumberClick(num.toString())}
              className="h-12 rounded-lg bg-slate-800 text-xl font-bold text-white active:bg-slate-700 transition-colors"
            >
              {num}
            </button>
          ))}
          
          {/* 0 és pont */}
          <button
            onClick={() => handleNumberClick(".")}
            className="h-12 rounded-lg bg-slate-800 text-xl font-bold text-white active:bg-slate-700 transition-colors"
          >
            .
          </button>
          <button
            onClick={() => handleNumberClick("0")}
            className="h-12 rounded-lg bg-slate-800 text-xl font-bold text-white active:bg-slate-700 transition-colors"
          >
            0
          </button>

          {/* Törlés (Backspace) - Jobb oldali oszlop */}
          <button
            onClick={handleDelete}
            className="h-12 rounded-lg bg-slate-800/50 text-xl font-bold text-red-400 active:bg-slate-800 transition-colors flex items-center justify-center col-start-4 row-start-1"
          >
            ⌫
          </button>

          {/* Bezárás (Kész) - Jobb oldali oszlop */}
          <button
            onClick={handleSave}
            className="h-12 rounded-lg bg-slate-800 text-sm font-bold text-slate-300 active:bg-slate-700 transition-colors col-start-4 row-start-2"
          >
            Kész
          </button>

          {/* NEXT Gomb (Dupla magas) - Jobb oldali oszlop */}
          <button
            onClick={handleNext}
            className="h-full rounded-lg bg-emerald-600 text-white font-bold active:bg-emerald-500 transition-colors flex items-center justify-center col-start-4 row-start-3 row-span-2"
          >
            Next 
            <br/>
            ⬇
          </button>
        </div>
      </div>
    </div> 
  );
}