"use client";

import type { ReactNode } from "react";

interface SectionStateProps {
  loading?: boolean;
  error?: string | null;
  hasItems: boolean;
  emptyMessage: string;
  onRetry?: () => void;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  children: ReactNode;
}

export function SectionState({
  loading = false,
  error = null,
  hasItems,
  emptyMessage,
  onRetry,
  emptyActionLabel,
  onEmptyAction,
  children,
}: SectionStateProps) {
  if (loading) {
    return (
      <div className="space-y-2 animate-pulse">
        <div className="h-4 w-32 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]" />
        <div className="h-10 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]" />
        <div className="h-10 rounded bg-[color:color-mix(in_oklab,var(--surface-strong)_82%,transparent)]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-red-400">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)]"
          >
            Újrapróbálás
          </button>
        )}
      </div>
    );
  }

  if (!hasItems) {
    return (
      <div className="space-y-2">
        <p className="app-muted text-sm">{emptyMessage}</p>
        {onEmptyAction && emptyActionLabel && (
          <button
            type="button"
            onClick={onEmptyAction}
            className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--foreground)]"
          >
            {emptyActionLabel}
          </button>
        )}
      </div>
    );
  }

  return <>{children}</>;
}
