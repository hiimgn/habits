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
  className?: string;
}

/**
 * Standardized 3-column (1fr / auto / 1fr) main-tab header shared across the 3 primary pages
 * (Thói quen, Nhật ký, Lịch):
 * - Left: fixed circular PanelLeft sidebar button (with active-filter indicator dot).
 * - Center: truly centered contextual title (+ optional flanking arrows & subtitle), truncating with "…" as fallback.
 * - Right: single contextual action or reserved empty slot. Zero bottom divider border.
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
  className,
}: PageHeaderProps) {
  const { t } = useI18n();

  return (
    <header className={cn('pt-2 pb-1 space-y-3', className)}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-h-11">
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

        <div className="min-w-0 max-w-[min(64vw,26rem)] text-center px-1 transition-opacity duration-200 group-data-[timer-pill=open]/app:opacity-0 group-data-[timer-pill=open]/app:pointer-events-none">
          <div className="flex items-center justify-center gap-1 min-w-0">
            {titlePrefix ? <div className="shrink-0">{titlePrefix}</div> : null}
            <h1 className="text-lg lg:text-xl font-semibold tracking-[-0.015em] text-foreground truncate">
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
