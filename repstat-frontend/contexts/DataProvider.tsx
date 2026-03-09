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
      const pageSize = 200;
      const maxRows = 5000;
      let skip = 0;
      let merged: WorkoutSessionRead[] = [];

      while (skip < maxRows) {
        const page = await apiFetch<WorkoutSessionRead[]>(
          `/workouts/sessions?limit=${pageSize}&skip=${skip}`,
          { auth: true }
        );

        if (page.length === 0) break;

        merged = merged.concat(page);
        if (skip === 0) {
          // Első oldal után már kirendereljük az adatokat a gyorsabb első élményért.
          setSessions(merged);
        }

        if (page.length < pageSize) break;
        skip += pageSize;
      }

      setSessions(merged);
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
