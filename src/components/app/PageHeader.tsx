import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  leftActions?: ReactNode;
  actions?: ReactNode;
  below?: ReactNode;
  className?: string;
}

/**
 * Standardized main-tab header shared across the 3 primary tabs
 * (Thói quen, Nhật ký, Lịch): centered title + optional subtitle + balanced left/right slots,
 * strictly NO bottom divider border.
 */
export function PageHeader({
  title,
  subtitle,
  leftActions,
  actions,
  below,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('pt-2 pb-1 space-y-3', className)}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-h-11">
        <div className="flex items-center justify-start gap-1.5 min-w-0">
          {leftActions}
        </div>
        <div className="min-w-0 text-center px-1">
          <h1 className="text-lg lg:text-xl font-semibold tracking-[-0.015em] text-[var(--text-primary)] truncate">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex items-center justify-end gap-1.5 min-w-0">
          {actions}
        </div>
      </div>
      {below}
    </header>
  );
}
