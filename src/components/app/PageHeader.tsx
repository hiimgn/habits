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
  sidebarOpen?: boolean;
  leftActions?: ReactNode;
  actions?: ReactNode;
  below?: ReactNode;
  className?: string;
}

/**
 * Standardized shadcn sidebar-07 / Notion left-aligned header shared across the 3 primary pages
 * (Thói quen, Nhật ký, Lịch):
 * - Ghost square PanelLeft trigger (hover/press background only) + 16px vertical `|` separator + left-aligned title.
 * - Right-aligned ghost circular action buttons (hover/press background only).
 * - Zero bottom divider border.
 */
export function PageHeader({
  title,
  subtitle,
  titlePrefix,
  titleSuffix,
  onOpenSidebar,
  sidebarOpen = false,
  leftActions,
  actions,
  below,
  className,
}: PageHeaderProps) {
  const { t } = useI18n();
  const sidebarLabel = sidebarOpen ? t('closeSidebarAria') : t('openSidebarAria');

  return (
    <header className={cn('pt-2 pb-1 space-y-3', className)}>
      <div className="flex items-center justify-between gap-2 min-h-11">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {onOpenSidebar ? (
            <>
              <IconButton
                variant="ghost"
                shape="square"
                size="sm"
                onClick={onOpenSidebar}
                aria-expanded={sidebarOpen}
                aria-label={sidebarLabel}
                title={sidebarLabel}
                className="text-[var(--text-primary)]"
              >
                <PanelLeft className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </IconButton>
              <span
                aria-hidden="true"
                className="w-px h-4 bg-[var(--border-subtle)] shrink-0"
              />
            </>
          ) : null}
          {leftActions}

          <div className="min-w-0 flex-1 text-left transition-opacity duration-200 group-data-[timer-pill=open]/app:opacity-0 group-data-[timer-pill=open]/app:pointer-events-none">
            <div className="flex items-center justify-start min-w-0 gap-1">
              {titlePrefix ? <div className="shrink-0">{titlePrefix}</div> : null}
              <h1 className="min-w-0 flex-1 font-semibold tracking-[-0.015em] text-foreground truncate text-lg lg:text-xl">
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
        </div>

        {actions ? (
          <div className="flex items-center justify-end gap-2 shrink-0">
            {actions}
          </div>
        ) : null}
      </div>
      {below ? <div>{below}</div> : null}
    </header>
  );
}
