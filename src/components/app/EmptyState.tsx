import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  icon?: ReactNode;
  title?: ReactNode;
  description: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

/** Standardized empty state container with consistent dashed border & radius. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 text-center flex flex-col items-center justify-center',
        compact ? 'px-4 py-5' : 'px-5 py-8',
        className,
      )}
    >
      {icon ? (
        <div className="mb-2 text-[var(--text-muted)]">{icon}</div>
      ) : null}
      {title ? (
        <div className="text-[13px] font-semibold text-[var(--text-primary)] mb-1">
          {title}
        </div>
      ) : null}
      <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-sm">
        {description}
      </p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
