"use client";

interface NumpadDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  value: string | number | null;
  onChange: (value: string) => void;
  onNext?: () => void; // Új prop a Tab funkcióhoz
  onPrev?: () => void; // Új prop az Előző funkcióhoz
}

export function NumpadDrawer({ isOpen, onClose, value, onChange, onNext, onPrev }: NumpadDrawerProps) {
  const currentValue = value?.toString() || "";

  const handleNumberClick = (num: string) => {
    if (num === "." && currentValue.includes(".")) return;
    onChange(currentValue + num);
  };

  const handleDelete = () => {
    onChange(currentValue.slice(0, -1));
  };

  const handleSave = () => { // Ez most már csak bezárás
    onClose();
  };

  const handleNext = () => {
    if (onNext) {
        onNext(); // És ugrunk
    } else {
        onClose();
    }
  };

  const handlePrev = () => {
    if (onPrev) {
        onPrev();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] flex flex-col bg-slate-900 border-t border-slate-800 pb-safe shadow-2xl animate-in slide-in-from-bottom duration-200">
      <div 
        className="w-full max-w-lg mx-auto p-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Gombok */}
        <div className="grid grid-cols-4 gap-2">
          {/* Számok 1-9 */}
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              onClick={() => handleNumberClick(num.toString())}
              className="h-16 rounded-xl bg-slate-800 text-2xl font-bold text-white active:bg-slate-700 transition-colors"
            >
              {num}
            </button>
          ))}
          
          {/* 0 és pont */}
          <button
            onClick={() => handleNumberClick(".")}
            className="h-16 rounded-xl bg-slate-800 text-2xl font-bold text-white active:bg-slate-700 transition-colors"
          >
            .
          </button>
          <button
            onClick={() => handleNumberClick("0")}
            className="h-16 rounded-xl bg-slate-800 text-2xl font-bold text-white active:bg-slate-700 transition-colors"
          >
            0
          </button>

          {/* Előző (Balra nyíl) - Új gomb a 0 mellett */}
          <button
            onClick={handlePrev}
            className="h-16 rounded-xl bg-slate-800 text-white font-bold active:bg-slate-700 transition-colors flex items-center justify-center"
          >
            <span className="text-3xl">←</span>
          </button>

          {/* Törlés (Backspace) - Jobb oldali oszlop */}
          <button
            onClick={handleDelete}
            className="h-16 rounded-xl bg-slate-800/50 text-2xl font-bold text-red-400 active:bg-slate-800 transition-colors flex items-center justify-center col-start-4 row-start-1"
          >
            ⌫
          </button>

          {/* Bezárás (Kész - Pipa) - Jobb oldali oszlop, 2. és 3. sor */}
          <button
            onClick={handleSave}
            className="h-full rounded-xl bg-emerald-600 text-2xl font-bold text-white active:bg-emerald-500 transition-colors col-start-4 row-start-2 row-span-2 flex items-center justify-center"
          >
            ✓
          </button>

          {/* NEXT Gomb (Jobbra nyíl) - Jobb oldali oszlop, alul (4. sor) */}
          <button
            onClick={handleNext}
            className="h-16 rounded-xl bg-slate-800 text-white font-bold active:bg-slate-700 transition-colors flex items-center justify-center col-start-4 row-start-4"
          >
            <span className="text-3xl">→</span>
          </button>
        </div>
      </div>
    </div> 
  );
}