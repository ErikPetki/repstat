"use client";

import { usePathname, useRouter } from "next/navigation";

interface PlannerExercisesTabsProps {
  showExercisesTab?: boolean;
}

export function PlannerExercisesTabs({ showExercisesTab = true }: PlannerExercisesTabsProps) {
  const pathname = usePathname();
  const router = useRouter();

  const plannerActive = pathname === "/planner";
  const exercisesActive = pathname.startsWith("/exercises");

  return (
    <div className="mb-5 border-b border-[var(--border)]">
      <div className={`grid w-full ${showExercisesTab ? "grid-cols-2" : "grid-cols-1"}`}>
        <button
          type="button"
          onClick={() => router.push("/planner")}
          className={`w-full py-3 text-base font-semibold text-center transition-colors border-b-2 ${
            plannerActive
              ? "text-[var(--accent)] border-[var(--accent)]"
              : "text-[var(--foreground)] border-transparent hover:text-[var(--accent-strong)]"
          }`}
        >
          Edzéstervek
        </button>
        {showExercisesTab ? (
          <button
            type="button"
            onClick={() => router.push("/exercises")}
            className={`w-full py-3 text-base font-semibold text-center transition-colors border-b-2 ${
              exercisesActive
                ? "text-[var(--accent)] border-[var(--accent)]"
                : "text-[var(--foreground)] border-transparent hover:text-[var(--accent-strong)]"
            }`}
          >
            Gyakorlatok
          </button>
        ) : null}
      </div>
    </div>
  );
}
