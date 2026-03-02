"use client";

import { useEffect, useState } from "react";

interface NumpadDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (value: string) => void;
  initialValue: string | number | null;
  title: string;
}

export function NumpadDrawer({ isOpen, onClose, onSave, initialValue, title }: NumpadDrawerProps) {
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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div 
        className="w-full max-w-lg bg-slate-900 rounded-t-2xl border-t border-slate-800 p-4 pb-8 animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fejléc */}
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-slate-400 text-sm font-medium uppercase tracking-wider">{title}</h3>
          <div className="text-3xl font-bold text-white font-mono min-h-[40px]">
            {value || <span className="text-slate-600">0</span>}
          </div>
        </div>

        {/* Gombok */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              onClick={() => handleNumberClick(num.toString())}
              className="h-16 rounded-xl bg-slate-800 text-2xl font-bold text-white active:bg-slate-700 active:scale-95 transition-all"
            >
              {num}
            </button>
          ))}
          
          <button
            onClick={() => handleNumberClick(".")}
            className="h-16 rounded-xl bg-slate-800 text-2xl font-bold text-white active:bg-slate-700 active:scale-95 transition-all"
          >
            .
          </button>
          
          <button
            onClick={() => handleNumberClick("0")}
            className="h-16 rounded-xl bg-slate-800 text-2xl font-bold text-white active:bg-slate-700 active:scale-95 transition-all"
          >
            0
          </button>

          <button
            onClick={handleDelete}
            className="h-16 rounded-xl bg-slate-800/50 text-2xl font-bold text-red-400 active:bg-slate-800 active:scale-95 transition-all flex items-center justify-center"
          >
            ⌫
          </button>
        </div>

        {/* Műveleti gombok */}
        <div className="grid grid-cols-2 gap-2 mt-2">
            <button
                onClick={onClose}
                className="h-14 rounded-xl bg-slate-800 text-slate-300 font-bold active:scale-95 transition-all"
            >
                Mégse
            </button>
            <button
                onClick={handleSave}
                className="h-14 rounded-xl bg-emerald-600 text-white font-bold active:scale-95 transition-all"
            >
                Kész
            </button>
        </div>
      </div>
    </div>
  );
}