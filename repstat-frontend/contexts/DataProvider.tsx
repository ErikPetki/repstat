"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { usePathname } from "next/navigation";
import { apiFetch } from "@/lib/api";

export interface WorkoutSessionRead {
  id: number;
  session_date: string;
  notes: string | null;
  plan_name?: string | null;
  day_name?: string | null;
}

interface DataContextType {
  sessions: WorkoutSessionRead[];
  loadingSessions: boolean;
  refreshSessions: () => Promise<void>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export function DataProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sessions, setSessions] = useState<WorkoutSessionRead[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [initialized, setInitialized] = useState(false);

  const refreshSessions = useCallback(async () => {
    try {
      // Lekérünk 1000 edzést, ami bőven elég a statisztikákhoz és a historyhoz
      const data = await apiFetch<WorkoutSessionRead[]>("/workouts/sessions?limit=1000", {
        auth: true,
      });
      setSessions(data);
    } catch (error) {
      console.error("Nem sikerült betölteni az edzéseket", error);
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    const isPublicRoute = pathname === "/login" || pathname === "/register";
    if (isPublicRoute) {
      setSessions([]);
      setLoadingSessions(false);
      setInitialized(false);
      return;
    }

    if (!initialized) {
      refreshSessions();
      setInitialized(true);
    }
  }, [pathname, refreshSessions, initialized]);

  return (
    <DataContext.Provider value={{ sessions, loadingSessions, refreshSessions }}>
      {children}
    </DataContext.Provider>
  );
}

export function useDataContext() {
  const context = useContext(DataContext);
  if (context === undefined) {
    throw new Error("useDataContext must be used within a DataProvider");
  }
  return context;
}