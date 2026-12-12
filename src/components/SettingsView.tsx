import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Download,
  RefreshCw,
  RotateCcw,
  Upload,
  Wifi,
} from 'lucide-react';
import {
  AppSheet,
  HelpBubble,
  useAppSheetContainer,
} from '@/components/app';
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from '@/components/ui';
import {
  METRIC_GROUPS,
  getConnectedProvidersForMetric,
  getEffectiveProviderStatus,
  getIntegrationProviderById,
  getIntegrationProviders,
  resolvePreferredMetricSource,
} from '@/integrations';
import type {
  HealthConnectAvailability,
  IntegrationMetricGroup,
  IntegrationProvider,
  IntegrationStatus,
} from '@/integrations/types';
import { useBackStack } from '@/lib/backStack';
import { formatTimeHHmm } from '@/lib/date';
import { useI18n, type Lang, type TKey } from '@/lib/i18n';
import type {
  AppNotificationPermission,
  ExactAlarmStatus,
} from '@/lib/notifications';
import { useRegisterPageCover } from '@/lib/pageCover';
import { checkServerConnection } from '@/lib/sync';
import { cn } from '@/lib/utils';
import type { AppSettings, SyncStatusInfo, ThemeMode } from '@/types/habit';

interface SettingsViewProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  syncStatus: SyncStatusInfo;
  habitCount: number;
  entryCount: number;
  activeReminderCount: number;
  notificationPermission: AppNotificationPermission;
  exactAlarmStatus: ExactAlarmStatus;
  healthConnectAvailability: HealthConnectAvailability;
  healthConnectSyncing: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onToggleNotifications: (enabled: boolean) => void;
  onRequestNotificationPermission: () => void;
  onOpenExactAlarmSettings: () => void;
  onSendTestNotification: () => void;
  onConnectHealthConnect: () => Promise<{ ok: boolean; message?: string }>;
  onDisconnectHealthConnect: () => Promise<void>;
  onSyncHealthConnect: () => Promise<{ ok: boolean; message?: string }>;
  onOpenHealthConnectSettings: () => Promise<void>;
  onManualSync: (forceFull?: boolean) => void;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onClearAllData: () => Promise<void> | void;
  onRestoreDemoData: () => void;
}

const ROLLOVER_HOURS = [0, 1, 2, 3, 4, 5] as const;

function getProviderDescription(provider: IntegrationProvider, t: (k: TKey) => string): string {
  if (provider.id === 'healthConnect') return t('integrationHealthConnectDesc');
  return provider.description;
}

function getMetricLabel(group: IntegrationMetricGroup, t: (k: TKey) => string): string {
  switch (group) {
    case 'sleep':
      return t('metricGroupSleep');
    case 'daily':
      return t('metricGroupDaily');
    case 'workouts':
      return t('metricGroupWorkouts');
    case 'stress':
      return t('metricGroupStress');
  }
}

function getStatusBadgeMeta(
  status: IntegrationStatus,
  t: (k: TKey) => string,
): { label: string; badgeClass: string; dotClass: string | null } {
  switch (status) {
    case 'connected':
      return {
        label: t('integrationStatusConnected'),
        badgeClass: 'border-[var(--success)]/35 bg-[var(--success)]/12 text-[var(--success)]',
        dotClass: 'bg-[var(--success)]',
      };
    case 'error':
      return {
        label: t('integrationStatusError'),
        badgeClass: 'border-[var(--destructive)]/40 bg-[var(--destructive)]/12 text-[var(--destructive)]',
        dotClass: 'bg-[var(--destructive)]',
      };
    case 'comingSoon':
      return {
        label: t('integrationStatusComingSoon'),
        badgeClass: 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]',
        dotClass: null,
      };
    default:
      return {
        label: t('integrationStatusDisconnected'),
        badgeClass: 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]',
        dotClass: 'bg-[var(--text-muted)]',
      };
  }
}

function StatusBadge({ status }: { status: IntegrationStatus }) {
  const { t } = useI18n();
  const meta = getStatusBadgeMeta(status, t);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0',
        meta.badgeClass,
      )}
    >
      {meta.dotClass ? (
        <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', meta.dotClass)} aria-hidden="true" />
      ) : null}
      <span>{meta.label}</span>
    </span>
  );
}

interface SnugSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

function SettingsHelpLabel({
  label,
  helpText,
  htmlFor,
  labelClassName,
}: {
  label: string;
  helpText: string;
  htmlFor?: string;
  labelClassName?: string;
}) {
  const baseTextClass = cn(
    'text-sm font-medium text-[var(--text-primary)] leading-snug',
    labelClassName,
  );
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      {htmlFor ? (
        <label htmlFor={htmlFor} className={baseTextClass}>
          {label}
        </label>
      ) : (
        <span className={baseTextClass}>{label}</span>
      )}
      <HelpBubble helpText={helpText} ariaLabel={label} />
    </div>
  );
}

/**
 * Compact right-aligned pill Select whose width hugs the longest option label
 * in its own list via a zero-height CSS Grid sizer, preventing width jumps when
 * changing selection across languages.
 */
function SettingsSnugSelect({
  id,
  ariaLabel,
  value,
  onValueChange,
  options,
  disabled = false,
  tabularNums = false,
  triggerClassName,
}: {
  id?: string;
  ariaLabel: string;
  value: string;
  onValueChange: (val: string) => void;
  options: SnugSelectOption[];
  disabled?: boolean;
  tabularNums?: boolean;
  triggerClassName?: string;
}) {
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          'w-auto shrink-0 gap-2 pl-4 pr-3 [&>span]:flex-none [&>span]:overflow-visible [&>span]:text-clip',
          tabularNums && 'tabular-nums',
          triggerClassName,
        )}
      >
        <span className="inline-grid items-center text-left">
          <span className="col-start-1 row-start-1 whitespace-nowrap">
            <SelectValue />
          </span>
          {options.map((opt) => (
            <span
              key={opt.value}
              aria-hidden="true"
              className="col-start-1 row-start-1 h-0 overflow-hidden whitespace-nowrap invisible pointer-events-none select-none"
            >
              {opt.label}
            </span>
          ))}
        </span>
      </SelectTrigger>
      <SelectContent className="min-w-0">
        {options.map((opt) => (
          <SelectItem
            key={opt.value}
            value={opt.value}
            disabled={opt.disabled}
            className={tabularNums ? 'tabular-nums' : undefined}
          >
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function DangerZoneConfirmDialog({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}) {
  const { t } = useI18n();
  const sheetContainer = useAppSheetContainer();
  const [submitting, setSubmitting] = useState(false);

  useBackStack({
    enabled: open,
    kind: 'popover',
    onBack: () => {
      if (!submitting) onCancel();
    },
  });

  useRegisterPageCover(open, { closeSettleMs: 0 });

  if (!open || !sheetContainer) return null;

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="settings-danger-dialog-title"
      aria-describedby="settings-danger-dialog-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onCancel();
      }}
      className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[var(--backdrop-scrim)] backdrop-blur-xs rounded-t-3xl sm:rounded-2xl"
    >
      <div className="w-full max-w-xs rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-2xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-[var(--destructive)]/12 border border-[var(--destructive)]/30 flex items-center justify-center shrink-0 mt-0.5">
            <AlertTriangle className="w-4 h-4 text-[var(--destructive)]" strokeWidth={1.75} />
          </div>
          <div className="space-y-1.5 min-w-0">
            <h3
              id="settings-danger-dialog-title"
              className="text-base font-semibold text-[var(--text-primary)] leading-snug"
            >
              {t('dangerZoneConfirmTitle')}
            </h3>
            <p
              id="settings-danger-dialog-desc"
              className="text-[13px] text-[var(--text-muted)] leading-relaxed"
            >
              {t('dangerZoneConfirmDesc')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="min-h-[44px] px-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-45 cursor-pointer transition-colors"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              setSubmitting(true);
              try {
                await onConfirm();
              } finally {
                setSubmitting(false);
              }
            }}
            className="min-h-[44px] px-3 rounded-full border border-[var(--destructive)]/45 bg-[var(--destructive)]/12 text-[13px] font-semibold text-[var(--destructive)] hover:bg-[var(--destructive)]/18 disabled:opacity-45 cursor-pointer transition-colors"
          >
            {t('dangerZoneConfirmBtn')}
          </button>
        </div>
      </div>
    </div>,
    sheetContainer,
  );
}

export function SettingsView({
  open,
  onClose,
  settings,
  syncStatus,
  habitCount,
  entryCount,
  activeReminderCount,
  notificationPermission,
  exactAlarmStatus,
  healthConnectAvailability,
  healthConnectSyncing,
  onUpdateSettings,
  onToggleNotifications,
  onRequestNotificationPermission,
  onOpenExactAlarmSettings,
  onSendTestNotification,
  onConnectHealthConnect,
  onDisconnectHealthConnect,
  onSyncHealthConnect,
  onOpenHealthConnectSettings,
  onManualSync,
  onExportJson,
  onImportJsonFile,
  onClearAllData,
  onRestoreDemoData,
}: SettingsViewProps) {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pingResult, setPingResult] = useState<string>('');
  const [pinging, setPinging] = useState(false);
  const [providerBusy, setProviderBusy] = useState(false);
  const [providerMsg, setProviderMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setStep(0);
      setSelectedProviderId(null);
      setConfirmClearOpen(false);
      setProviderMsg(null);
    }
  }, [open]);

  const providers = getIntegrationProviders();
  const selectedProvider = getIntegrationProviderById(selectedProviderId);

  const handleTestPing = async () => {
    setPinging(true);
    setPingResult(t('testingConnMsg'));
    const res = await checkServerConnection(settings);
    setPinging(false);
    if (res.ok) {
      setPingResult(res.pinRequired ? t('connOkPin') : t('connOk'));
    } else {
      setPingResult(t('connErr', { err: res.error || t('networkErr') }));
    }
  };

  const handleOpenProvider = (providerId: string) => {
    setSelectedProviderId(providerId);
    setProviderMsg(null);
    setStep(1);
  };

  const handleProviderConnectToggle = async (provider: IntegrationProvider) => {
    const currentStatus = getEffectiveProviderStatus(provider, settings.integrationStates);
    if (currentStatus === 'comingSoon' || providerBusy || healthConnectSyncing) return;

    setProviderBusy(true);
    setProviderMsg(null);
    try {
      if (provider.id === 'healthConnect') {
        if (currentStatus === 'connected') {
          await onDisconnectHealthConnect();
          setProviderMsg({ text: t('hcDisconnectedToast'), isError: false });
        } else {
          const res = await onConnectHealthConnect();
          if (res.message) {
            setProviderMsg({ text: res.message, isError: !res.ok });
          }
        }
        return;
      }
    } catch (err) {
      setProviderMsg({
        text: err instanceof Error ? err.message : t('toastSyncFailed'),
        isError: true,
      });
    } finally {
      setProviderBusy(false);
    }
  };

  const handleProviderSyncNow = async (provider: IntegrationProvider) => {
    const currentStatus = getEffectiveProviderStatus(provider, settings.integrationStates);
    if (currentStatus === 'comingSoon' || currentStatus !== 'connected' || providerBusy || healthConnectSyncing) {
      return;
    }

    setProviderBusy(true);
    setProviderMsg(null);
    try {
      if (provider.id === 'healthConnect') {
        const res = await onSyncHealthConnect();
        if (res.message) {
          setProviderMsg({ text: res.message, isError: !res.ok });
        }
      }
    } catch (err) {
      setProviderMsg({
        text: err instanceof Error ? err.message : t('toastSyncFailed'),
        isError: true,
      });
    } finally {
      setProviderBusy(false);
    }
  };

  const omvFormattedTime = formatTimeHHmm(syncStatus.lastSyncedAt);

  const themeOptions: SnugSelectOption[] = [
    { value: 'dark', label: t('themeDark') },
    { value: 'light', label: t('themeLight') },
    { value: 'system', label: t('themeSystem') },
  ];

  const langOptions: SnugSelectOption[] = [
    { value: 'vi', label: t('langVi') },
    { value: 'en', label: t('langEn') },
  ];

  const rolloverOptions: SnugSelectOption[] = ROLLOVER_HOURS.map((h) => ({
    value: String(h),
    label: `0${h}:00`,
  }));

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="form"
      title={t('settingsTitle')}
      titleClassName="text-[22px] sm:text-2xl font-bold tracking-[-0.025em]"
      maxWidthClass="max-w-lg"
      step={step}
      onStepChange={(nextStep) => {
        setStep(nextStep);
        if (nextStep === 0) {
          setProviderMsg(null);
        }
      }}
      steps={[
        {
          id: 'settings-main',
          title: t('settingsTitle'),
        },
        {
          id: selectedProvider ? `provider-${selectedProvider.id}` : 'provider-detail',
          title: selectedProvider?.name ?? t('connectionsSectionTitle'),
          subtitle: selectedProvider ? getProviderDescription(selectedProvider, t) : undefined,
        },
      ]}
    >
      {step === 0 ? (
        <div className="pb-2">
          <div className="divide-y divide-[var(--border-subtle)]">
            {/* Nhóm 1: Giao diện, Ngôn ngữ, Giờ sang ngày mới */}
            <div className="pt-1.5 pb-5 space-y-3.5">
              {/* Giao diện */}
              <div className="flex items-center justify-between gap-3 min-h-[44px]">
                <SettingsHelpLabel
                  htmlFor="settings-theme-select"
                  label={t('themeLabel')}
                  helpText={t('themeDesc')}
                />
                <SettingsSnugSelect
                  id="settings-theme-select"
                  ariaLabel={t('themeLabel')}
                  value={settings.theme}
                  onValueChange={(theme) => onUpdateSettings({ theme: theme as ThemeMode })}
                  options={themeOptions}
                />
              </div>

              {/* Ngôn ngữ */}
              <div className="flex items-center justify-between gap-3 min-h-[44px]">
                <SettingsHelpLabel
                  htmlFor="settings-lang-select"
                  label={t('languageCardTitle')}
                  helpText={t('languageCardDesc')}
                />
                <SettingsSnugSelect
                  id="settings-lang-select"
                  ariaLabel={t('languageCardTitle')}
                  value={settings.language}
                  onValueChange={(lang) => onUpdateSettings({ language: lang as Lang })}
                  options={langOptions}
                />
              </div>

              {/* Giờ sang ngày mới */}
              <div className="flex items-center justify-between gap-3 min-h-[44px]">
                <SettingsHelpLabel
                  htmlFor="settings-rollover-select"
                  label={t('rolloverTitle')}
                  helpText={t('rolloverDesc')}
                />
                <SettingsSnugSelect
                  id="settings-rollover-select"
                  ariaLabel={t('rolloverTitle')}
                  value={String(settings.dayRolloverHour)}
                  onValueChange={(val) => onUpdateSettings({ dayRolloverHour: Number(val) })}
                  options={rolloverOptions}
                  tabularNums
                />
              </div>

              {/* Thông báo */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3 min-h-[44px]">
                  <SettingsHelpLabel
                    label={t('notificationsTitle')}
                    helpText={t('notificationsDesc')}
                  />
                  <Switch
                    checked={settings.notificationsEnabled !== false}
                    onCheckedChange={onToggleNotifications}
                    label={t('notificationsTitle')}
                  />
                </div>

                {settings.notificationsEnabled !== false ? (
                  <div className="space-y-2">
                    {notificationPermission === 'granted' ? (
                      <div className="flex items-center justify-between gap-3 min-h-[36px]">
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          {activeReminderCount > 0
                            ? t('notificationsActiveCount', { count: activeReminderCount })
                            : t('notificationsNoneScheduled')}
                        </span>
                        <button
                          type="button"
                          onClick={onSendTestNotification}
                          className="min-h-[36px] h-9 px-3.5 shrink-0 whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] active:bg-foreground/10 transition-colors cursor-pointer"
                        >
                          {t('notificationsTestBtn')}
                        </button>
                      </div>
                    ) : notificationPermission === 'prompt' ? (
                      <div className="flex items-center justify-between gap-3 min-h-[36px]">
                        <span className="text-xs text-[var(--text-muted)] leading-snug">
                          {t('notificationsPermPromptHint')}
                        </span>
                        <button
                          type="button"
                          onClick={onRequestNotificationPermission}
                          className="min-h-[36px] h-9 px-3.5 shrink-0 whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] active:bg-foreground/10 transition-colors cursor-pointer"
                        >
                          {t('notificationsGrantBtn')}
                        </button>
                      </div>
                    ) : notificationPermission === 'denied' ? (
                      <p className="text-xs text-[var(--text-muted)] leading-snug">
                        {t('notificationsPermDeniedHint')}
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--text-muted)] leading-snug">
                        {t('notificationsUnsupportedHint')}
                      </p>
                    )}

                    {notificationPermission === 'granted' && exactAlarmStatus === 'denied' ? (
                      <div className="flex items-center justify-between gap-3 min-h-[36px]">
                        <span className="text-xs text-[var(--text-muted)] leading-snug">
                          {t('notificationsExactAlarmHint')}
                        </span>
                        <button
                          type="button"
                          onClick={onOpenExactAlarmSettings}
                          className="min-h-[36px] h-9 px-3.5 shrink-0 whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] active:bg-foreground/10 transition-colors cursor-pointer"
                        >
                          {t('notificationsExactAlarmBtn')}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Nhóm 2: Kết nối */}
            <div className="py-5 space-y-4">
              <div className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] leading-snug">
                {t('connectionsSectionTitle')}
              </div>

              <div className="space-y-2.5">
                {providers.map((provider) => {
                  const status = getEffectiveProviderStatus(provider, settings.integrationStates);
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      onClick={() => handleOpenProvider(provider.id)}
                      className="w-full min-h-[48px] flex items-center justify-between gap-3 text-left rounded-xl px-2.5 -mx-2.5 py-2 hover:bg-foreground/5 active:bg-foreground/10 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {provider.name}
                        </div>
                        <p className="text-[13px] text-[var(--text-muted)] leading-snug line-clamp-2 mt-0.5">
                          {getProviderDescription(provider, t)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge status={status} />
                        <ChevronRight
                          className="w-4 h-4 text-[var(--text-muted)] shrink-0"
                          strokeWidth={1.75}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {providers.length > 1 ? (
                <div className="pt-1 space-y-3">
                  <div className="text-xs font-medium text-[var(--text-muted)]">
                    {t('preferredSourcesTitle')}
                  </div>

                  <div className="space-y-3">
                    {METRIC_GROUPS.map((group) => {
                      const connectedProviders = getConnectedProvidersForMetric(group, settings);
                      const resolvedId = resolvePreferredMetricSource(group, settings);
                      const hasSource = connectedProviders.length > 0 && Boolean(resolvedId);
                      const sourceOptions: SnugSelectOption[] = hasSource
                        ? connectedProviders.map((provider) => ({
                            value: provider.id,
                            label: provider.name,
                          }))
                        : [
                            {
                              value: '__no_source__',
                              label: t('preferredSourceNoSource'),
                              disabled: true,
                            },
                          ];

                      return (
                        <div
                          key={group}
                          className="flex items-center justify-between gap-3 min-h-[44px]"
                        >
                          <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                            {getMetricLabel(group, t)}
                          </span>

                          <SettingsSnugSelect
                            ariaLabel={getMetricLabel(group, t)}
                            value={hasSource ? (resolvedId as string) : '__no_source__'}
                            disabled={!hasSource}
                            onValueChange={(nextProviderId) => {
                              if (nextProviderId === '__no_source__') return;
                              onUpdateSettings({
                                preferredMetricSources: {
                                  ...(settings.preferredMetricSources ?? {}),
                                  [group]: nextProviderId,
                                },
                              });
                            }}
                            options={sourceOptions}
                            triggerClassName="min-h-[40px] h-10 pl-3.5 pr-2.5 text-[13px]"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Nhóm 3: Đồng bộ */}
            <div className="py-5 space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <SettingsHelpLabel
                  label={t('omvSyncCardTitle')}
                  helpText={t('syncSectionDesc')}
                  labelClassName="text-[15px] font-semibold tracking-[-0.01em]"
                />
                <div className="text-xs text-[var(--text-muted)] tabular-nums shrink-0">
                  {omvFormattedTime
                    ? t('omvLastSyncedLabel', { time: omvFormattedTime })
                    : t('omvLastSyncedNever')}
                </div>
              </div>

              {/* Tự động đồng bộ */}
              <div className="flex items-center justify-between gap-3 min-h-[44px]">
                <SettingsHelpLabel
                  label={t('autoSyncTitle')}
                  helpText={t('autoSyncDesc')}
                />
                <Switch
                  checked={settings.autoSync}
                  onCheckedChange={(v) => onUpdateSettings({ autoSync: v })}
                  label={t('autoSyncTitle')}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                    {t('syncServerUrlLabel')}
                  </label>
                  <Input
                    value={settings.serverUrl}
                    onChange={(e) => onUpdateSettings({ serverUrl: e.target.value })}
                    placeholder="http://192.168.1.50:1606"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1.5">
                    {t('syncPinLabel')}
                  </label>
                  <Input
                    type="password"
                    value={settings.syncPin}
                    onChange={(e) => onUpdateSettings({ syncPin: e.target.value })}
                    placeholder={t('syncPinPlaceholder')}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-0.5">
                <Button variant="secondary" onClick={handleTestPing} disabled={pinging}>
                  <Wifi className="w-4 h-4" strokeWidth={1.75} />
                  {t('testConnBtn')}
                </Button>
                <Button
                  variant="primary"
                  onClick={() => onManualSync(false)}
                  disabled={syncStatus.state === 'syncing'}
                >
                  <RefreshCw
                    className={cn('w-4 h-4', syncStatus.state === 'syncing' && 'animate-spin')}
                    strokeWidth={1.75}
                  />
                  {t('syncNowBtn')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => onManualSync(true)}
                  disabled={syncStatus.state === 'syncing'}
                >
                  {t('syncFullBtn')}
                </Button>
              </div>

              {pingResult || syncStatus.message ? (
                <div className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 py-2 text-xs text-[var(--text-secondary)] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>{pingResult || syncStatus.message}</span>
                </div>
              ) : null}
            </div>

            {/* Nhóm 4: Nhập, xuất & sao lưu (gồm cả Xóa toàn bộ dữ liệu) */}
            <div className="py-5 space-y-4">
              <SettingsHelpLabel
                label={t('usbSectionTitle')}
                helpText={t('usbSectionDesc')}
                labelClassName="text-[15px] font-semibold tracking-[-0.01em]"
              />

              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={onExportJson}>
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  {t('exportJsonBtn')}
                </Button>
                <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  {t('importJsonBtn')}
                </Button>
                <Button variant="outline" onClick={onRestoreDemoData}>
                  <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
                  {t('restoreDemoBtn')}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportJsonFile(file);
                    e.target.value = '';
                  }}
                />
              </div>

              <div className="pt-1 flex items-center justify-between gap-3 min-h-[44px]">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle
                    className="w-4 h-4 text-[var(--destructive)] shrink-0"
                    strokeWidth={1.75}
                  />
                  <SettingsHelpLabel
                    label={t('dangerZoneTitle')}
                    helpText={t('dangerZoneDesc')}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(true)}
                  className="min-h-[40px] h-10 px-4 shrink-0 whitespace-nowrap rounded-full border border-[var(--destructive)]/40 bg-[var(--destructive)]/10 text-[13px] font-medium text-[var(--destructive)] hover:bg-[var(--destructive)]/18 active:bg-[var(--destructive)]/22 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  {t('dangerZoneConfirmBtn')}
                </button>
              </div>
            </div>
          </div>

          {/* Dòng trạng thái offline cuối sheet */}
          <p className="text-xs text-[var(--text-muted)] text-center pt-2 pb-1 tabular-nums">
            {t('settingsOfflineStats', { habits: habitCount, entries: entryCount })}
          </p>
        </div>
      ) : selectedProvider ? (
        (() => {
          const status = getEffectiveProviderStatus(selectedProvider, settings.integrationStates);
          const providerState = settings.integrationStates?.[selectedProvider.id];
          const lastSyncClock = formatTimeHHmm(providerState?.lastSyncedAt ?? null);
          const isHealthConnect = selectedProvider.id === 'healthConnect';
          const isComingSoon = status === 'comingSoon';
          const isConnected = status === 'connected';
          const isBusy = providerBusy || (isHealthConnect && healthConnectSyncing);
          const canConnectNow =
            !isComingSoon &&
            (!isHealthConnect || healthConnectAvailability === 'available' || isConnected);

          const availabilityHint = isHealthConnect
            ? healthConnectAvailability === 'web_unsupported'
              ? t('hcWebUnsupportedHint')
              : healthConnectAvailability === 'update_required'
                ? t('hcUpdateRequiredHint')
                : healthConnectAvailability === 'unavailable'
                  ? t('hcUnavailableHint')
                  : null
            : null;

          return (
            <div className="space-y-6 pt-2">
              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between gap-3 min-h-[36px]">
                  <span className="text-sm font-medium text-[var(--text-secondary)]">
                    {t('providerStatusLabel')}
                  </span>
                  <StatusBadge status={status} />
                </div>

                <div className="flex items-center justify-between gap-3 min-h-[36px]">
                  <span className="text-sm font-medium text-[var(--text-secondary)]">
                    {t('providerLastSyncedLabel')}
                  </span>
                  <span className="text-sm font-medium text-[var(--text-primary)] tabular-nums">
                    {lastSyncClock ?? t('providerNotSynced')}
                  </span>
                </div>

                {isHealthConnect ? (
                  <div className="flex items-center justify-between gap-3 min-h-[44px]">
                    <SettingsHelpLabel
                      label={t('hcAutoSyncTitle')}
                      helpText={t('hcAutoSyncDesc')}
                    />
                    <Switch
                      checked={settings.healthConnectAutoSync !== false}
                      onCheckedChange={(v) => onUpdateSettings({ healthConnectAutoSync: v })}
                      label={t('hcAutoSyncTitle')}
                    />
                  </div>
                ) : null}

                <div className="space-y-2.5 pt-1">
                  <div className="text-sm font-medium text-[var(--text-secondary)]">
                    {t('providerSupportedMetricsLabel')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedProvider.supportedMetrics.map((metric) => (
                      <span
                        key={metric}
                        className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]"
                      >
                        {getMetricLabel(metric, t)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {isComingSoon ? (
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                  {t('providerComingSoonHint')}
                </p>
              ) : availabilityHint ? (
                <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">
                  {availabilityHint}
                </p>
              ) : null}

              {providerMsg ? (
                <p
                  className={cn(
                    'text-[13px] leading-relaxed',
                    providerMsg.isError ? 'text-[var(--destructive)]' : 'text-[var(--text-secondary)]',
                  )}
                >
                  {providerMsg.text}
                </p>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <Button
                  variant={isConnected ? 'outline' : 'primary'}
                  size="lg"
                  disabled={!canConnectNow || isBusy}
                  onClick={() => handleProviderConnectToggle(selectedProvider)}
                  className="w-full"
                >
                  {isConnected ? t('providerDisconnectBtn') : t('providerConnectBtn')}
                </Button>

                <Button
                  variant="secondary"
                  size="lg"
                  disabled={isComingSoon || !isConnected || isBusy}
                  onClick={() => handleProviderSyncNow(selectedProvider)}
                  className="w-full"
                >
                  <RefreshCw
                    className={cn('w-4 h-4', isBusy && 'animate-spin')}
                    strokeWidth={1.75}
                  />
                  {t('syncNowBtn')}
                </Button>
              </div>

              {isHealthConnect &&
              (healthConnectAvailability === 'available' ||
                healthConnectAvailability === 'update_required') ? (
                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={() => void onOpenHealthConnectSettings()}
                    className="w-full min-h-[44px] px-4 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                  >
                    {t('hcManagePermissionsBtn')}
                  </button>
                </div>
              ) : null}
            </div>
          );
        })()
      ) : null}

      <DangerZoneConfirmDialog
        open={confirmClearOpen}
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={async () => {
          await onClearAllData();
          setConfirmClearOpen(false);
        }}
      />
    </AppSheet>
  );
}
