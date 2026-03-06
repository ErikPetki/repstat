"use client";

import { usePathname, useRouter } from "next/navigation";

export function PlannerExercisesTabs() {
  const pathname = usePathname();
  const router = useRouter();

  const plannerActive = pathname === "/planner";
  const exercisesActive = pathname.startsWith("/exercises");

  return (
    <div className="mb-5 border-b border-[var(--border)]">
      <div className="grid grid-cols-2 w-full">
        <button
          type="button"
          onClick={() => router.push("/planner")}
          className={`w-full py-3 text-base font-semibold text-center transition-colors border-b-2 ${
            plannerActive
              ? "text-[var(--accent)] border-[var(--accent)]"
              : "text-[var(--foreground)] border-transparent hover:text-[var(--accent-strong)]"
          }`}
        >
          Tervek
        </button>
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
      </div>
    </div>
  );
}
