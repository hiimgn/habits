import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface SectionProps {
  title?: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  actions?: ReactNode;
  variant?: 'card' | 'plain';
  compactHeader?: boolean;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
}

/**
 * Standardized section block with uniform shadcn Card framing,
 * crisp 1.75-stroke icon header, optional description & action slot.
 */
export function Section({
  title,
  description,
  icon: Icon,
  actions,
  variant = 'card',
  compactHeader = false,
  className,
  contentClassName,
  children,
}: SectionProps) {
  const hasHeader = Boolean(title || description || Icon || actions);

  const headerNode = hasHeader ? (
    <div
      className={cn(
        'flex items-center justify-between gap-3',
        compactHeader ? 'mb-2.5' : 'mb-3',
      )}
    >
      <div className="min-w-0 flex items-center gap-2.5">
        {Icon ? (
          <div className="w-8 h-8 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
            <Icon className="w-4 h-4" strokeWidth={1.75} />
          </div>
        ) : null}
        <div className="min-w-0">
          {title ? (
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] leading-snug truncate">
              {title}
            </h2>
          ) : null}
          {description ? (
            <p className="text-xs text-[var(--text-muted)] leading-snug mt-0.5">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="shrink-0 flex items-center gap-1.5">{actions}</div> : null}
    </div>
  ) : null;

  if (variant === 'plain') {
    return (
      <section className={cn('space-y-3', className)}>
        {headerNode}
        <div className={contentClassName}>{children}</div>
      </section>
    );
  }

  return (
    <Card className={cn('p-4', className)}>
      {headerNode}
      <div className={contentClassName}>{children}</div>
    </Card>
  );
}
