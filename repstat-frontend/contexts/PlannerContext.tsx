"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { usePathname } from "next/navigation";
import { apiFetch } from "@/lib/api";

export interface WorkoutPlan {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
}

interface PlannerContextType {
  plans: WorkoutPlan[];
  loading: boolean;
  refreshPlans: () => Promise<void>;
}

const PlannerContext = createContext<PlannerContextType | undefined>(undefined);

export function PlannerProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshPlans = useCallback(async () => {
    try {
      // Itt nem állítjuk a loading-ot true-ra, hogy ne villogjon a menü frissítéskor
      const data = await apiFetch<WorkoutPlan[]>("/planner/plans", { auth: true });
      setPlans(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isAuthError =
        message.includes("Nem sikerült hitelesíteni a felhasználót") ||
        message.includes("API error: 401");

      if (!isAuthError) {
        console.error("Nem sikerült betölteni a terveket a menühöz.", error);
      }
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const isPublicRoute = pathname === "/login" || pathname === "/register";
    if (isPublicRoute) {
      setPlans([]);
      setLoading(false);
      return;
    }
    refreshPlans();
  }, [pathname, refreshPlans]);

  return (
    <PlannerContext.Provider value={{ plans, loading, refreshPlans }}>
      {children}
    </PlannerContext.Provider>
  );
}

export function usePlannerContext() {
  const context = useContext(PlannerContext);
  if (context === undefined) {
    throw new Error("usePlannerContext must be used within a PlannerProvider");
  }
  return context;
}
