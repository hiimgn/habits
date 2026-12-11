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
import type { SyncStatusInfo } from '@/types/habit';

interface AppSidebarProps {
  open: boolean;
  isDesktop?: boolean;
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
 * Unified Notion/shadcn sidebar:
 * - Desktop (`lg:`): docked collapsible left rail (`w-64` ↔ `w-0`), toggled via header `[◫]` or Ctrl/Cmd+B.
 * - Mobile (`< lg`): slide-out left drawer with scrim and BackStack support.
 * Zero top brand block or divider lines.
 */
export function AppSidebar({
  open,
  isDesktop = false,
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
  const itemTabIndex = open ? undefined : -1;

  const handleToolAction = (action: () => void) => {
    if (!isDesktop) onClose();
    action();
  };

  const sidebarBody = (
    <>
      <div className="space-y-3">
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

        {/* Group 2: Kết nối (collapsible with tighter ~12px indent and muted non-clickable sub-items) */}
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
                      tabIndex={itemTabIndex}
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
              tabIndex={itemTabIndex}
              icon={<Settings2 className="w-4 h-4" strokeWidth={1.75} />}
              onClick={() => handleToolAction(onOpenSettings)}
            >
              {t('sidebarSettingsItem')}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>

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
