"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";

export default function WorkoutEntryPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/workout/select");
  }, [router]);

  return (
    <AppShell title="Edzés indítása" mobileTitle="Edzés indítása">
      <div className="h-5 w-28 rounded bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] animate-pulse" aria-hidden="true" />
    </AppShell>
  );
}
