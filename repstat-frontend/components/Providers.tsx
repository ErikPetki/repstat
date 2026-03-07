"use client";

import { ThemeProvider } from "next-themes";
import { PlannerProvider } from "@/contexts/PlannerContext";
import { DataProvider } from "@/contexts/DataProvider";
import { AppStartupSplash } from "@/components/AppStartupSplash";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <PlannerProvider>
        <DataProvider>
          <AppStartupSplash />
          {children}
        </DataProvider>
      </PlannerProvider>
    </ThemeProvider>
  );
}
