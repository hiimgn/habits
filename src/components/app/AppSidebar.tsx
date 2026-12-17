import { useEffect } from 'react';
import {
  Archive,
  BarChart3,
  Columns3,
  Grid3x3,
  LayoutGrid,
  Menu,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import { SegmentedControl } from '@/components/app/SegmentedControl';
import {
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui';
import {
  computeLatestSyncedAt,
  getIntegrationProviders,
} from '@/integrations';
import type { ProviderSyncState } from '@/integrations/types';
import { useBackStack } from '@/lib/backStack';
import { IS_STANDALONE } from '@/lib/buildMode';
import { formatTimeHHmm } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { SyncStatusInfo, ViewMode } from '@/types/habit';

interface AppSidebarProps {
  open: boolean;
  isDesktop?: boolean;
  viewMode: ViewMode;
  syncStatus: SyncStatusInfo;
  integrationStates?: Record<string, ProviderSyncState>;
  onClose: () => void;
  onChangeViewMode: (next: ViewMode) => void;
  onOpenStats: () => void;
  onOpenArchived: () => void;
  onOpenSettings: () => void;
  onManualSync: () => void;
}

/**
 * Unified Notion/shadcn sidebar:
 * - Desktop (`lg:`): docked collapsible left rail (`w-64` ↔ `w-0`), toggled via header `[◫]` or Ctrl/Cmd+B.
 * - Mobile (`< lg`): slide-out left drawer with scrim and BackStack support.
 * Zero top brand block or divider lines.
 */
export function AppSidebar({
  open,
  isDesktop = false,
  viewMode,
  syncStatus,
  integrationStates,
  onClose,
  onChangeViewMode,
  onOpenStats,
  onOpenArchived,
  onOpenSettings,
  onManualSync,
}: AppSidebarProps) {
  const { t } = useI18n();

  useBackStack({
    enabled: open && !isDesktop,
    kind: 'sidebar',
    onBack: onClose,
  });

  useEffect(() => {
    if (!open || isDesktop) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, isDesktop]);

  const providers = getIntegrationProviders();
  const latestSyncedAt = computeLatestSyncedAt(
    IS_STANDALONE ? null : syncStatus.lastSyncedAt,
    integrationStates,
  );
  const formattedSyncTime = formatTimeHHmm(latestSyncedAt);
  const itemTabIndex = open ? undefined : -1;

  const handleToolAction = (action: () => void) => {
    if (!isDesktop) onClose();
    action();
  };

  const activeViewModeLabel =
    viewMode === 'compact'
      ? t('viewCompact')
      : viewMode === 'monthly'
        ? t('viewMonthly')
        : viewMode === 'yearly'
          ? t('viewYearly')
          : t('viewWeekly');

  const sidebarBody = (
    <>
      <div className="space-y-3">
        {/* Mobile & Tablet (< xl): Chế độ hiển thị thẻ (Thu gọn / Tuần / Tháng / Lưới cả năm) */}
        <SidebarGroup className="xl:hidden">
          <SidebarGroupLabel className="flex items-center justify-between gap-2">
            <span>{t('viewModeLabel')}</span>
            <span className="text-[11px] font-normal text-muted-foreground/80">
              {activeViewModeLabel}
            </span>
          </SidebarGroupLabel>
          <SidebarGroupContent className="px-2 pt-0.5">
            <SegmentedControl
              size="sm"
              fullWidth
              resetKey={open ? 'open' : 'closed'}
              value={viewMode}
              onValueChange={(next) => {
                onChangeViewMode(next);
                if (!isDesktop) onClose();
              }}
              options={[
                {
                  value: 'compact',
                  icon: <Menu className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  ariaLabel: t('viewCompact'),
                  title: t('viewCompact'),
                },
                {
                  value: 'weekly',
                  icon: <Columns3 className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  ariaLabel: t('viewWeekly'),
                  title: t('viewWeekly'),
                },
                {
                  value: 'monthly',
                  icon: <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  ariaLabel: t('viewMonthly'),
                  title: t('viewMonthly'),
                },
                {
                  value: 'yearly',
                  icon: <Grid3x3 className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  ariaLabel: t('viewYearly'),
                  title: t('viewYearly'),
                },
              ]}
            />
          </SidebarGroupContent>
        </SidebarGroup>

        {/* Group 1: Công cụ */}
        <SidebarGroup>
          <SidebarGroupLabel>{t('sidebarGroupTools')}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tabIndex={itemTabIndex}
                  icon={<BarChart3 className="w-4 h-4" strokeWidth={1.75} />}
                  onClick={() => handleToolAction(onOpenStats)}
                >
                  {t('sidebarToolStats')}
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tabIndex={itemTabIndex}
                  icon={<Archive className="w-4 h-4" strokeWidth={1.75} />}
                  onClick={() => handleToolAction(onOpenArchived)}
                >
                  {t('sidebarToolArchived')}
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* Group 2: Kết nối */}
        <SidebarGroup>
          <SidebarGroupLabel>{t('sidebarGroupConnections')}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {providers.map((provider) => {
                const ProviderIcon = provider.icon;
                return (
                  <SidebarMenuItem key={provider.id}>
                    <SidebarMenuButton
                      tabIndex={itemTabIndex}
                      icon={<ProviderIcon className="w-4 h-4" strokeWidth={1.75} />}
                      onClick={() => handleToolAction(onOpenSettings)}
                    >
                      {provider.name}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </div>

      {/* Footer pushed to bottom with mt-auto (no divider line) */}
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              tabIndex={itemTabIndex}
              icon={<Settings2 className="w-4 h-4" strokeWidth={1.75} />}
              onClick={() => handleToolAction(onOpenSettings)}
            >
              {t('sidebarSettingsItem')}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>

        {!IS_STANDALONE ? (
          <button
            type="button"
            tabIndex={itemTabIndex}
            onClick={onManualSync}
            aria-label={t('syncNasAria')}
            className="w-full min-h-[40px] h-10 px-2.5 rounded-xl flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground hover:bg-foreground/5 transition-colors cursor-pointer tabular-nums"
          >
            <RefreshCw
              strokeWidth={1.75}
              className={cn(
                'w-3.5 h-3.5 shrink-0',
                syncStatus.state === 'syncing' && 'animate-spin',
              )}
            />
            <span className="truncate">
              {formattedSyncTime
                ? t('sidebarLastSynced', { time: formattedSyncTime })
                : t('sidebarLastSyncedNever')}
            </span>
          </button>
        ) : null}
      </SidebarFooter>
    </>
  );

  if (isDesktop) {
    return (
      <aside
        aria-hidden={!open}
        aria-label={t('openSidebarAria')}
        data-state={open ? 'open' : 'closed'}
        className={cn(
          'sticky top-0 h-dvh shrink-0 overflow-hidden bg-[var(--sidebar)] text-[var(--card-foreground)] flex flex-col transition-[width,opacity] duration-200 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none',
          open
            ? 'w-64 opacity-100 border-r border-[var(--border-subtle)]'
            : 'w-0 opacity-0 border-r-0 pointer-events-none',
        )}
      >
        <div className="w-64 h-full overflow-y-auto px-3 pt-4 pb-4 flex flex-col">
          {sidebarBody}
        </div>
      </aside>
    );
  }

  return (
    <div
      aria-hidden={!open}
      className={cn(
        'fixed inset-0 z-50 transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
        open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
      )}
    >
      {/* Backdrop scrim */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[var(--backdrop-scrim)] backdrop-blur-[2px]"
      />

      {/* Slide-out left sheet (w-64 = 256px, max 75vw, sidebar surface, right rounded corners, zero divider lines) */}
      <aside
        role={open ? 'dialog' : undefined}
        aria-modal={open ? 'true' : undefined}
        aria-label={t('openSidebarAria')}
        data-state={open ? 'open' : 'closed'}
        className={cn(
          'relative z-10 h-full w-64 max-w-[75vw] bg-[var(--sidebar)] text-[var(--card-foreground)] rounded-r-3xl shadow-2xl flex flex-col overflow-y-auto px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {sidebarBody}
      </aside>
    </div>
  );
}
