import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  below?: ReactNode;
  className?: string;
}

/**
 * Standardized main-tab header shared across all 4 primary tabs
 * (Thói quen, Nhật ký, Lịch, Cài đặt): left-aligned title + optional subtitle + right action slot.
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  below,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('pt-2 pb-1 space-y-3', className)}>
      <div className="flex items-center justify-between gap-3 min-h-10">
        <div className="min-w-0">
          <h1 className="text-lg lg:text-xl font-semibold tracking-[-0.015em] text-[var(--text-primary)] truncate">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex items-center gap-2 shrink-0">{actions}</div> : null}
      </div>
      {below}
    </header>
  );
}
