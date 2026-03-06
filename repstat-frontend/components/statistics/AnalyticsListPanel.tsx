"use client";

import type { ReactNode } from "react";
import { SectionState } from "@/components/statistics/SectionState";

interface AnalyticsListPanelProps {
  title?: string;
  emptyMessage: string;
  hasItems: boolean;
  showTopBorder?: boolean;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  children: ReactNode;
}

export function AnalyticsListPanel({
  title,
  emptyMessage,
  hasItems,
  showTopBorder = true,
  loading = false,
  error = null,
  onRetry,
  emptyActionLabel,
  onEmptyAction,
  children,
}: AnalyticsListPanelProps) {
  return (
    <section className={`space-y-3 ${showTopBorder ? "border-t border-[var(--border)] pt-3" : ""}`}>
      {title ? <h2 className="text-sm font-semibold text-[var(--foreground)]">{title}</h2> : null}
      <SectionState
        loading={loading}
        error={error}
        hasItems={hasItems}
        emptyMessage={emptyMessage}
        onRetry={onRetry}
        emptyActionLabel={emptyActionLabel}
        onEmptyAction={onEmptyAction}
      >
        {children}
      </SectionState>
    </section>
  );
}
