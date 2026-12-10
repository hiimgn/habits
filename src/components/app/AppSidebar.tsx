import { useEffect, useState } from 'react';
import { Archive, BarChart3, Plug, RefreshCw, Settings2 } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@/components/ui';
import {
  computeLatestSyncedAt,
  getEffectiveProviderStatus,
  getIntegrationProviders,
} from '@/integrations';
import type { IntegrationStatus, ProviderSyncState } from '@/integrations/types';
import { useBackStack } from '@/lib/backStack';
import { formatTimeHHmm } from '@/lib/date';
import { loadSidebarCollapsibleState, saveSidebarCollapsibleState } from '@/lib/db';
import { useI18n, type TKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { NavTab, SyncStatusInfo } from '@/types/habit';

interface AppSidebarProps {
  open: boolean;
  activeTab: NavTab;
  syncStatus: SyncStatusInfo;
  integrationStates?: Record<string, ProviderSyncState>;
  onClose: () => void;
  onOpenStats: () => void;
  onOpenArchived: () => void;
  onOpenSettings: () => void;
  onManualSync: () => void;
}

function getProviderShortStatus(status: IntegrationStatus, t: (k: TKey) => string): string {
  switch (status) {
    case 'connected':
      return t('integrationStatusConnected');
    case 'error':
      return t('integrationStatusError');
    case 'comingSoon':
      return t('integrationStatusComingSoon');
    default:
      return t('integrationStatusDisconnected');
  }
}

/**
 * Unified left slide-out sidebar built on shadcn/ui Sidebar + Collapsible.
 * Opens strictly via the header PanelLeft button (never edge-swipe), closes via
 * scrim tap or centralized BackStack, and contains no top brand/header block or divider lines.
 */
export function AppSidebar({
  open,
  activeTab,
  syncStatus,
  integrationStates,
  onClose,
  onOpenStats,
  onOpenArchived,
  onOpenSettings,
  onManualSync,
}: AppSidebarProps) {
  const { t } = useI18n();
  const [collapsibleState, setCollapsibleState] = useState<Record<string, boolean>>(() =>
    loadSidebarCollapsibleState(),
  );

  useBackStack({
    enabled: open,
    kind: 'sidebar',
    onBack: onClose,
  });

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const connectionsOpen = collapsibleState.connections ?? true;

  const handleToggleCollapsible = (key: string, nextOpen: boolean) => {
    setCollapsibleState((prev) => {
      const updated = { ...prev, [key]: nextOpen };
      saveSidebarCollapsibleState(updated);
      return updated;
    });
  };

  const providers = getIntegrationProviders();
  const latestSyncedAt = computeLatestSyncedAt(syncStatus.lastSyncedAt, integrationStates);
  const formattedSyncTime = formatTimeHHmm(latestSyncedAt);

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

      {/* Slide-out left sheet (w-64 = 256px, max 75vw, card surface, right rounded corners, zero divider lines) */}
      <aside
        role={open ? 'dialog' : undefined}
        aria-modal={open ? 'true' : undefined}
        aria-label={t('openSidebarAria')}
        data-state={open ? 'open' : 'closed'}
        className={cn(
          'relative z-10 h-full w-64 max-w-[75vw] bg-[var(--card)] text-[var(--card-foreground)] rounded-r-3xl shadow-2xl flex flex-col overflow-y-auto px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="space-y-3">
          {/* Group 1: Chế độ xem (plain muted text, no background box, no page name suffix) */}
          <SidebarGroup data-view-tab={activeTab}>
            <SidebarGroupLabel>{t('sidebarGroupView')}</SidebarGroupLabel>
            <SidebarGroupContent>
              <p className="px-2.5 py-1.5 text-xs text-muted-foreground">
                {t('sidebarComingSoon')}
              </p>
            </SidebarGroupContent>
          </SidebarGroup>

          {/* Group 2: Công cụ */}
          <SidebarGroup>
            <SidebarGroupLabel>{t('sidebarGroupTools')}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tabIndex={open ? 0 : -1}
                    icon={<BarChart3 className="w-4 h-4" strokeWidth={1.75} />}
                    onClick={() => {
                      onClose();
                      onOpenStats();
                    }}
                  >
                    {t('sidebarToolStats')}
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tabIndex={open ? 0 : -1}
                    icon={<Archive className="w-4 h-4" strokeWidth={1.75} />}
                    onClick={() => {
                      onClose();
                      onOpenArchived();
                    }}
                  >
                    {t('sidebarToolArchived')}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {/* Group 3: Kết nối (collapsible with tighter ~12px indent and muted non-clickable sub-items) */}
          <SidebarGroup>
            <SidebarGroupLabel>{t('sidebarGroupConnections')}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <Collapsible
                    open={connectionsOpen}
                    onOpenChange={(next) => handleToggleCollapsible('connections', next)}
                  >
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton
                        tabIndex={open ? 0 : -1}
                        icon={<Plug className="w-4 h-4" strokeWidth={1.75} />}
                        showChevron
                        chevronRotated={connectionsOpen}
                        aria-expanded={connectionsOpen}
                      >
                        {t('sidebarConnectionsItem')}
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        {providers.map((provider) => {
                          const status = getEffectiveProviderStatus(provider, integrationStates);
                          return (
                            <SidebarMenuSubItem key={provider.id}>
                              <SidebarMenuSubButton
                                tabIndex={-1}
                                disabled
                                note={getProviderShortStatus(status, t)}
                              >
                                {provider.name}
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          );
                        })}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </Collapsible>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </div>

        {/* Footer pushed to bottom with mt-auto (no divider line) */}
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                tabIndex={open ? 0 : -1}
                icon={<Settings2 className="w-4 h-4" strokeWidth={1.75} />}
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
              >
                {t('sidebarSettingsItem')}
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>

          <button
            type="button"
            tabIndex={open ? 0 : -1}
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
        </SidebarFooter>
      </aside>
    </div>
  );
}
