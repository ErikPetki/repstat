"use client";

import { usePathname, useRouter } from "next/navigation";

export function PlannerExercisesTabs() {
  const pathname = usePathname();
  const router = useRouter();

  const plannerActive = pathname === "/planner";
  const exercisesActive = pathname.startsWith("/exercises");

  return (
    <div className="mb-4">
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border)] p-1 bg-[color:color-mix(in_oklab,var(--surface)_75%,transparent)]">
        <button
          type="button"
          onClick={() => router.push("/planner")}
          className={`h-10 rounded-lg text-sm font-semibold transition-colors ${
            plannerActive
              ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_14%,transparent)]"
              : "text-[var(--foreground)] hover:text-[var(--accent-strong)]"
          }`}
        >
          Tervek
        </button>
        <button
          type="button"
          onClick={() => router.push("/exercises")}
          className={`h-10 rounded-lg text-sm font-semibold transition-colors ${
            exercisesActive
              ? "text-[var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_14%,transparent)]"
              : "text-[var(--foreground)] hover:text-[var(--accent-strong)]"
          }`}
        >
          Gyakorlatok
        </button>
      </div>
    </div>
  );
}

