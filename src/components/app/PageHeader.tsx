import type { ReactNode } from 'react';
import { PanelLeft } from 'lucide-react';
import { IconButton } from '@/components/app/IconButton';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  titlePrefix?: ReactNode;
  titleSuffix?: ReactNode;
  onOpenSidebar?: () => void;
  hasActiveFilter?: boolean;
  leftActions?: ReactNode;
  actions?: ReactNode;
  below?: ReactNode;
  gridMode?: 'symmetric' | 'flexCenter';
  className?: string;
}

/**
 * Standardized 3-column main-tab header shared across the 3 primary pages
 * (Thói quen, Nhật ký, Lịch):
 * - symmetric (`1fr / auto / 1fr`): truly centered title when left/right weights match.
 * - flexCenter (`auto / minmax(0,1fr) / auto`): centers title cleanly in remaining space between unequal left/right controls (e.g. Calendar double pill).
 * Zero bottom divider border.
 */
export function PageHeader({
  title,
  subtitle,
  titlePrefix,
  titleSuffix,
  onOpenSidebar,
  hasActiveFilter = false,
  leftActions,
  actions,
  below,
  gridMode = 'symmetric',
  className,
}: PageHeaderProps) {
  const { t } = useI18n();
  const isFlexCenter = gridMode === 'flexCenter';

  return (
    <header className={cn('pt-2 pb-1 space-y-3', className)}>
      <div
        className={cn(
          'grid items-center gap-2 min-h-11',
          isFlexCenter ? 'grid-cols-[auto_minmax(0,1fr)_auto]' : 'grid-cols-[1fr_auto_1fr]',
        )}
      >
        <div className="flex items-center justify-start gap-1.5 min-w-0">
          {onOpenSidebar ? (
            <IconButton
              variant="surface-elevated"
              size="md"
              onClick={onOpenSidebar}
              badgeDot={hasActiveFilter}
              aria-label={t('openSidebarAria')}
              title={t('openSidebarAria')}
            >
              <PanelLeft className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </IconButton>
          ) : null}
          {leftActions}
        </div>

        <div
          className={cn(
            'min-w-0 text-center transition-opacity duration-200 group-data-[timer-pill=open]/app:opacity-0 group-data-[timer-pill=open]/app:pointer-events-none',
            isFlexCenter ? 'w-full px-0.5 sm:px-1' : 'max-w-[min(64vw,26rem)] px-1',
          )}
        >
          <div
            className={cn(
              'flex items-center justify-center min-w-0',
              isFlexCenter ? 'gap-0.5 sm:gap-1' : 'gap-1',
            )}
          >
            {titlePrefix ? <div className="shrink-0">{titlePrefix}</div> : null}
            <h1
              className={cn(
                'font-semibold tracking-[-0.015em] text-foreground truncate',
                isFlexCenter ? 'text-[15px] sm:text-lg lg:text-xl' : 'text-lg lg:text-xl',
              )}
            >
              {title}
            </h1>
            {titleSuffix ? <div className="shrink-0">{titleSuffix}</div> : null}
          </div>
          {subtitle ? (
            typeof subtitle === 'string' ? (
              <p className="text-xs text-muted-foreground mt-0.5 truncate">{subtitle}</p>
            ) : (
              <div className="text-xs text-muted-foreground mt-0.5 min-w-0 max-w-full">
                {subtitle}
              </div>
            )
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
