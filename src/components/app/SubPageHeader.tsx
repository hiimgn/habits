import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { IconButton } from '@/components/app/IconButton';
import { cn } from '@/lib/utils';

interface SubPageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  onBack: () => void;
  backLabel?: string;
  actions?: ReactNode;
  sticky?: boolean;
  surface?: 'app' | 'surface' | 'transparent';
  contrastBackButton?: boolean;
  titleClassName?: string;
  subtitleClassName?: string;
  className?: string;
}

/**
 * Standardized sub-page header: circular back button left, centered title + optional subtitle,
 * balanced right slot, and strictly NO bottom divider border.
 */
export function SubPageHeader({
  title,
  subtitle,
  onBack,
  backLabel = 'Back',
  actions,
  sticky = false,
  surface = 'transparent',
  contrastBackButton = false,
  titleClassName,
  subtitleClassName,
  className,
}: SubPageHeaderProps) {
  return (
    <header
      className={cn(
        'flex items-center justify-between gap-2 pt-2 pb-3 shrink-0',
        sticky && 'sticky top-0 z-20',
        surface === 'app' && 'bg-[var(--bg-app)]',
        surface === 'surface' && 'bg-[var(--bg-surface)]',
        className,
      )}
    >
      <IconButton
        variant={contrastBackButton ? 'contrast' : 'surface-elevated'}
        size="md"
        onClick={onBack}
        aria-label={backLabel}
      >
        <ChevronLeft className="w-5 h-5 lg:w-4 lg:h-4" strokeWidth={1.75} />
      </IconButton>

      <div className="min-w-0 flex-1 text-center px-2">
        <h1
          className={cn(
            'text-[17px] lg:text-lg font-semibold tracking-[-0.015em] text-[var(--text-primary)] truncate leading-tight',
            titleClassName,
          )}
        >
          {title}
        </h1>
        {subtitle ? (
          <p
            className={cn(
              'text-xs text-[var(--text-muted)] truncate mt-0.5',
              subtitleClassName,
            )}
          >
            {subtitle}
          </p>
        ) : null}
      </div>

      {actions ? (
        <div className="flex items-center gap-1.5 shrink-0">{actions}</div>
      ) : (
        <div className="w-10 lg:w-9 shrink-0" aria-hidden="true" />
      )}
    </header>
  );
}
