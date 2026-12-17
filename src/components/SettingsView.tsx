import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudDownload,
  CloudUpload,
  Download,
  RefreshCw,
  Trash2,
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
  PasswordInput,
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
import { IS_STANDALONE } from '@/lib/buildMode';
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
  healthConnectHasHistoryRead: boolean;
  healthConnectSyncing: boolean;
  workoutImporting: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onToggleNotifications: (enabled: boolean) => void;
  onRequestNotificationPermission: () => void;
  onOpenExactAlarmSettings: () => void;
  onSendTestNotification: () => void;
  onConnectHealthConnect: () => Promise<{ ok: boolean; message?: string }>;
  onDisconnectHealthConnect: () => Promise<void>;
  onSyncHealthConnect: (days?: number) => Promise<{ ok: boolean; message?: string }>;
  onOpenHealthConnectSettings: () => Promise<void>;
  onImportWorkoutHistoryFiles: (files: FileList) => Promise<{ ok: boolean; message?: string }>;
  onManualSync: (forceFull?: boolean) => void;
  onPushOverwriteServer: () => Promise<void>;
  onPullReplaceLocal: () => Promise<void>;
  onChangeServerPin: (currentPin: string, newPin: string) => Promise<void>;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onClearAllData: () => Promise<void> | void;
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
        badgeClass: 'border-[var(--success)]/35 bg-[var(--success)]/10 text-[var(--success)]',
        dotClass: 'bg-[var(--success)]',
      };
    case 'error':
      return {
        label: t('integrationStatusError'),
        badgeClass:
          'border-[var(--destructive)]/40 bg-[var(--destructive)]/10 text-[var(--destructive)]',
        dotClass: 'bg-[var(--destructive)]',
      };
    case 'comingSoon':
      return {
        label: t('integrationStatusComingSoon'),
        badgeClass: 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]',
        dotClass: null,
      };
    default:
      return {
        label: t('integrationStatusDisconnected'),
        badgeClass:
          'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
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
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0',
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
  helpText?: string;
  htmlFor?: string;
  labelClassName?: string;
}) {
  const baseTextClass = cn(
    'text-[13.5px] font-medium text-[var(--text-primary)] leading-snug',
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
      {helpText ? <HelpBubble helpText={helpText} ariaLabel={label} /> : null}
    </div>
  );
}

function SettingsSectionHeader({
  title,
  helpText,
  trailing,
}: {
  title: string;
  helpText?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <div className="flex items-center gap-1.5 min-w-0">
        <h3 className="text-xs font-medium text-[var(--text-muted)] tracking-tight">{title}</h3>
        {helpText ? <HelpBubble helpText={helpText} ariaLabel={title} /> : null}
      </div>
      {trailing}
    </div>
  );
}

/**
 * Compact shadcn-style rectangular Select (`rounded-lg`) whose width hugs the
 * longest option label in its own list via a zero-height CSS Grid sizer.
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
          'w-auto min-h-[34px] h-[34px] rounded-lg after:rounded-lg bg-[var(--bg-surface)] shrink-0 gap-2 pl-3 pr-2.5 text-[13px] [&>span]:flex-none [&>span]:overflow-visible [&>span]:text-clip',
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
      <SelectContent className="min-w-0 rounded-xl">
        {options.map((opt) => (
          <SelectItem
            key={opt.value}
            value={opt.value}
            disabled={opt.disabled}
            className={cn('rounded-lg text-[13px]', tabularNums && 'tabular-nums')}
          >
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type ConfirmActionKind = 'clear_all' | 'push_overwrite' | 'pull_replace' | null;

function SettingsConfirmDialog({
  kind,
  title,
  description,
  confirmLabel,
  destructive = true,
  onCancel,
  onConfirm,
}: {
  kind: ConfirmActionKind;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}) {
  const { t } = useI18n();
  const sheetContainer = useAppSheetContainer();
  const [submitting, setSubmitting] = useState(false);
  const open = kind !== null;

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
      aria-labelledby="settings-confirm-dialog-title"
      aria-describedby="settings-confirm-dialog-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onCancel();
      }}
      className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[var(--backdrop-scrim)] backdrop-blur-xs rounded-t-3xl sm:rounded-2xl"
    >
      <div className="w-full max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-2xl space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5',
              destructive
                ? 'bg-[var(--destructive)]/10 border-[var(--destructive)]/30 text-[var(--destructive)]'
                : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] text-[var(--text-primary)]',
            )}
          >
            <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div className="space-y-1 min-w-0">
            <h3
              id="settings-confirm-dialog-title"
              className="text-[15px] font-semibold text-[var(--text-primary)] leading-snug"
            >
              {title}
            </h3>
            <p
              id="settings-confirm-dialog-desc"
              className="text-[13px] text-[var(--text-muted)] leading-relaxed"
            >
              {description}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="md"
            disabled={submitting}
            onClick={onCancel}
            className="rounded-lg w-full"
          >
            {t('cancel')}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'primary'}
            size="md"
            disabled={submitting}
            onClick={async () => {
              setSubmitting(true);
              try {
                await onConfirm();
              } finally {
                setSubmitting(false);
              }
            }}
            className="rounded-lg w-full"
          >
            {confirmLabel}
          </Button>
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
  healthConnectHasHistoryRead,
  healthConnectSyncing,
  workoutImporting,
  onUpdateSettings,
  onToggleNotifications,
  onRequestNotificationPermission,
  onOpenExactAlarmSettings,
  onSendTestNotification,
  onConnectHealthConnect,
  onDisconnectHealthConnect,
  onSyncHealthConnect,
  onOpenHealthConnectSettings,
  onImportWorkoutHistoryFiles,
  onManualSync,
  onPushOverwriteServer,
  onPullReplaceLocal,
  onChangeServerPin,
  onExportJson,
  onImportJsonFile,
  onClearAllData,
}: SettingsViewProps) {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [confirmKind, setConfirmKind] = useState<ConfirmActionKind>(null);
  const [omvAdvancedOpen, setOmvAdvancedOpen] = useState(false);
  const [syncPinDraft, setSyncPinDraft] = useState('');
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [pingResult, setPingResult] = useState<{ text: string; isError: boolean } | null>(null);
  const [pinging, setPinging] = useState(false);
  const [providerBusy, setProviderBusy] = useState(false);
  const [providerMsg, setProviderMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workoutInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setStep(0);
      setSelectedProviderId(null);
      setConfirmKind(null);
      setOmvAdvancedOpen(false);
      setSyncPinDraft('');
      setCurrentPinInput('');
      setNewPinInput('');
      setPingResult(null);
      setProviderMsg(null);
    }
  }, [open]);

  const providers = getIntegrationProviders();
  const selectedProvider = getIntegrationProviderById(selectedProviderId);

  const handleTestPing = async () => {
    if (IS_STANDALONE) return;
    setPinging(true);
    setPingResult({ text: t('testingConnMsg'), isError: false });
    const res = await checkServerConnection(settings);
    setPinging(false);
    if (res.ok) {
      setPingResult({
        text: res.pinRequired ? t('connOkPin') : t('connOk'),
        isError: false,
      });
    } else {
      setPingResult({
        text: t('connErr', { err: res.error || t('networkErr') }),
        isError: true,
      });
    }
  };

  const handleSubmitPinChange = async () => {
    if (IS_STANDALONE || pinSaving) return;
    setPinSaving(true);
    setPingResult(null);
    try {
      await onChangeServerPin(currentPinInput || settings.syncPin, newPinInput);
      setCurrentPinInput('');
      setNewPinInput('');
      setPingResult({ text: t('omvPinUpdatedToast'), isError: false });
    } catch (err) {
      setPingResult({
        text: err instanceof Error ? err.message : t('toastSyncFailed'),
        isError: true,
      });
    } finally {
      setPinSaving(false);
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

  const handleProviderSyncNow = async (provider: IntegrationProvider, days = 30) => {
    const currentStatus = getEffectiveProviderStatus(provider, settings.integrationStates);
    if (
      currentStatus === 'comingSoon' ||
      currentStatus !== 'connected' ||
      providerBusy ||
      healthConnectSyncing
    ) {
      return;
    }

    setProviderBusy(true);
    setProviderMsg(null);
    try {
      if (provider.id === 'healthConnect') {
        const res = await onSyncHealthConnect(days);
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

  const handleWorkoutFileSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setProviderMsg(null);
    const res = await onImportWorkoutHistoryFiles(files);
    if (res.message && step === 1) {
      setProviderMsg({ text: res.message, isError: !res.ok });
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

  const confirmDialogProps =
    !IS_STANDALONE && confirmKind === 'push_overwrite'
      ? {
          title: t('omvPushConfirmTitle'),
          description: t('omvPushConfirmDesc'),
          confirmLabel: t('omvPushConfirmBtn'),
          destructive: false,
          onConfirm: async () => {
            await onPushOverwriteServer();
            setConfirmKind(null);
          },
        }
      : !IS_STANDALONE && confirmKind === 'pull_replace'
        ? {
            title: t('omvPullConfirmTitle'),
            description: t('omvPullConfirmDesc'),
            confirmLabel: t('omvPullConfirmBtn'),
            destructive: true,
            onConfirm: async () => {
              await onPullReplaceLocal();
              setConfirmKind(null);
            },
          }
        : {
            title: t('dangerZoneConfirmTitle'),
            description: t('dangerZoneConfirmDesc'),
            confirmLabel: t('dangerZoneConfirmBtn'),
            destructive: true,
            onConfirm: async () => {
              await onClearAllData();
              setConfirmKind(null);
            },
          };

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="form"
      title={t('settingsTitle')}
      titleClassName="text-xl sm:text-[22px] font-bold tracking-[-0.02em]"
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
          titleHelpText: selectedProvider ? getProviderDescription(selectedProvider, t) : undefined,
        },
      ]}
    >
      {/* Shared hidden file inputs */}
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
      <input
        ref={workoutInputRef}
        type="file"
        multiple
        accept=".csv,.fit,.tcx,.zip,text/csv,application/zip"
        className="hidden"
        onChange={(e) => {
          void handleWorkoutFileSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {step === 0 ? (
        <div className="space-y-5 pb-2">
          {/* Section 1: Chung */}
          <section className="space-y-2">
            <SettingsSectionHeader title={t('settingsGroupGeneral')} />
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/35 divide-y divide-[var(--border-subtle)]">
              <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-3">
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

              <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-3">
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

              <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-3">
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

              <div className="px-3.5 py-2.5 space-y-2.5">
                <div className="min-h-[32px] flex items-center justify-between gap-3">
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
                  <div className="space-y-2 pt-0.5">
                    {notificationPermission === 'granted' ? (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          {activeReminderCount > 0
                            ? t('notificationsActiveCount', { count: activeReminderCount })
                            : t('notificationsNoneScheduled')}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={onSendTestNotification}
                          className="rounded-lg h-7 px-2.5 text-xs bg-[var(--bg-surface)]"
                        >
                          {t('notificationsTestBtn')}
                        </Button>
                      </div>
                    ) : notificationPermission === 'prompt' ? (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--text-muted)] leading-snug">
                          {t('notificationsPermPromptHint')}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={onRequestNotificationPermission}
                          className="rounded-lg h-7 px-2.5 text-xs bg-[var(--bg-surface)]"
                        >
                          {t('notificationsGrantBtn')}
                        </Button>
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
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--text-muted)] leading-snug">
                          {t('notificationsExactAlarmHint')}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={onOpenExactAlarmSettings}
                          className="rounded-lg h-7 px-2.5 text-xs bg-[var(--bg-surface)]"
                        >
                          {t('notificationsExactAlarmBtn')}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          {/* Section 2: Kết nối */}
          <section className="space-y-2">
            <SettingsSectionHeader
              title={t('connectionsSectionTitle')}
              helpText={providers[0] ? getProviderDescription(providers[0], t) : undefined}
            />
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/35 divide-y divide-[var(--border-subtle)] overflow-hidden">
              {providers.map((provider) => {
                const status = getEffectiveProviderStatus(provider, settings.integrationStates);
                return (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() => handleOpenProvider(provider.id)}
                    className="w-full px-3.5 py-3 min-h-[48px] flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.04] active:bg-foreground/[0.07] transition-colors cursor-pointer"
                  >
                    <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {provider.name}
                    </span>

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

              {providers.length > 1
                ? METRIC_GROUPS.map((group) => {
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
                        className="px-3.5 py-2.5 min-h-[46px] flex items-center justify-between gap-3"
                      >
                        <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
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
                        />
                      </div>
                    );
                  })
                : null}
            </div>
          </section>

          {/* Section 3: Đồng bộ NAS OMV */}
          {!IS_STANDALONE ? (
          <section className="space-y-2">
            <SettingsSectionHeader
              title={t('omvSyncCardTitle')}
              trailing={
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {omvFormattedTime
                    ? t('omvLastSyncedLabel', { time: omvFormattedTime })
                    : t('omvLastSyncedNever')}
                </span>
              }
            />
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/35 divide-y divide-[var(--border-subtle)] overflow-hidden">
              <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-3">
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

              <div className="p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                  <div>
                    <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1 truncate">
                      {t('syncServerUrlLabel')}
                    </label>
                    <Input
                      value={settings.serverUrl}
                      onChange={(e) => onUpdateSettings({ serverUrl: e.target.value })}
                      placeholder="http://192.168.1.50:1606"
                      className="rounded-lg h-9 px-3 bg-[var(--bg-surface)]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1 truncate">
                      {t('syncPinLabel')}
                    </label>
                    <PasswordInput
                      value={syncPinDraft}
                      onChange={(e) => {
                        setSyncPinDraft(e.target.value);
                        onUpdateSettings({ syncPin: e.target.value });
                      }}
                      onBlur={() => setSyncPinDraft('')}
                      placeholder={
                        settings.syncPin
                          ? t('syncPinSavedPlaceholder')
                          : t('syncPinPlaceholder')
                      }
                      showLabel={t('showPasswordAria')}
                      hideLabel={t('hidePasswordAria')}
                      className="rounded-lg h-9 px-3 bg-[var(--bg-surface)]"
                    />
                    {settings.syncPin ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSyncPinDraft('');
                          onUpdateSettings({ syncPin: '' });
                        }}
                        className="mt-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline underline-offset-2 cursor-pointer min-h-[44px] -my-2 transition-colors"
                      >
                        {t('syncPinClearBtn')}
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    size="md"
                    onClick={handleTestPing}
                    disabled={pinging}
                    className="rounded-lg w-full bg-[var(--bg-surface)]"
                  >
                    <Wifi className="w-3.5 h-3.5" strokeWidth={1.75} />
                    {t('testConnBtn')}
                  </Button>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => onManualSync(false)}
                    disabled={syncStatus.state === 'syncing'}
                    className="rounded-lg w-full"
                  >
                    <RefreshCw
                      className={cn('w-3.5 h-3.5', syncStatus.state === 'syncing' && 'animate-spin')}
                      strokeWidth={1.75}
                    />
                    {t('syncNowBtn')}
                  </Button>
                </div>

                {pingResult || syncStatus.message ? (
                  <div
                    className={cn(
                      'rounded-lg border px-3 py-2 text-xs flex items-center gap-2 leading-snug',
                      pingResult?.isError || syncStatus.state === 'error'
                        ? 'border-[var(--destructive)]/35 bg-[var(--destructive)]/10 text-[var(--destructive)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
                    )}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    <span className="min-w-0 break-words">
                      {pingResult?.text || syncStatus.message}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Collapsible Advanced Sync Controls (One-way Overwrite + Change OMV PIN) */}
              <div>
                <button
                  type="button"
                  onClick={() => setOmvAdvancedOpen((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-foreground/[0.03] transition-colors cursor-pointer"
                >
                  <span>{t('omvAdvancedToggle')}</span>
                  <ChevronDown
                    className={cn(
                      'w-4 h-4 text-[var(--text-muted)] transition-transform duration-200',
                      omvAdvancedOpen && 'rotate-180',
                    )}
                    strokeWidth={1.75}
                  />
                </button>

                {omvAdvancedOpen ? (
                  <div className="px-3.5 pb-3.5 pt-1 space-y-3.5 border-t border-[var(--border-subtle)]/60">
                    {/* 1. One-Way Overwrite: Local | Cloud */}
                    <div className="space-y-2 pt-2">
                      <SettingsHelpLabel
                        label={t('omvDirectionLabel')}
                        helpText={t('omvDirectionHint')}
                        labelClassName="text-xs font-medium"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={syncStatus.state === 'syncing'}
                          onClick={() => setConfirmKind('push_overwrite')}
                          className="rounded-lg h-9 px-3 bg-[var(--bg-surface)] w-full"
                        >
                          <CloudUpload className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                          <span>{t('omvPushOverwriteBtn')}</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={syncStatus.state === 'syncing'}
                          onClick={() => setConfirmKind('pull_replace')}
                          className="rounded-lg h-9 px-3 bg-[var(--bg-surface)] w-full"
                        >
                          <CloudDownload className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                          <span>{t('omvPullReplaceBtn')}</span>
                        </Button>
                      </div>
                    </div>

                    {/* 2. Change OMV Sync PIN */}
                    <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]/60">
                      <SettingsHelpLabel
                        label={t('omvChangePinLabel')}
                        helpText={t('omvChangePinHint')}
                        labelClassName="text-xs font-medium"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <PasswordInput
                          value={currentPinInput}
                          onChange={(e) => setCurrentPinInput(e.target.value)}
                          placeholder={t('omvCurrentPinPlaceholder')}
                          showLabel={t('showPasswordAria')}
                          hideLabel={t('hidePasswordAria')}
                          className="rounded-lg h-9 px-3 bg-[var(--bg-surface)]"
                        />
                        <PasswordInput
                          value={newPinInput}
                          onChange={(e) => setNewPinInput(e.target.value)}
                          placeholder={t('omvNewPinPlaceholder')}
                          showLabel={t('showPasswordAria')}
                          hideLabel={t('hidePasswordAria')}
                          className="rounded-lg h-9 px-3 bg-[var(--bg-surface)]"
                        />
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={pinSaving || newPinInput.trim().length < 4}
                        onClick={() => void handleSubmitPinChange()}
                        className="rounded-lg h-8 px-3"
                      >
                        {t('omvChangePinBtn')}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
          ) : null}

          {/* Section 4: Dữ liệu & Sao lưu */}
          <section className="space-y-2">
            <SettingsSectionHeader
              title={t('settingsGroupData')}
              helpText={t('usbSectionDesc')}
            />
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/35 divide-y divide-[var(--border-subtle)] overflow-hidden">
              <button
                type="button"
                onClick={onExportJson}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.04] active:bg-foreground/[0.07] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Download className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                  <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                    {t('exportJsonBtn')}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.04] active:bg-foreground/[0.07] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Upload className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                  <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                    {t('importJsonBtn')}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.75} />
              </button>

              <div className="relative px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-foreground/[0.04] active:bg-foreground/[0.07] transition-colors">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    disabled={workoutImporting}
                    onClick={() => workoutInputRef.current?.click()}
                    className="flex items-center gap-2.5 min-w-0 text-left disabled:opacity-50 cursor-pointer after:content-[''] after:absolute after:inset-0"
                  >
                    <Activity
                      className="w-4 h-4 text-[var(--text-secondary)] shrink-0"
                      strokeWidth={1.75}
                    />
                    <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {workoutImporting ? t('workoutImportBusy') : t('workoutImportTitle')}
                    </span>
                  </button>
                  <HelpBubble
                    helpText={t('workoutImportDesc')}
                    ariaLabel={t('workoutImportTitle')}
                    className="z-10"
                  />
                </div>
                <ChevronRight
                  className="w-4 h-4 text-[var(--text-muted)] shrink-0 pointer-events-none"
                  strokeWidth={1.75}
                />
              </div>

              <button
                type="button"
                onClick={() => setConfirmKind('clear_all')}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left text-[var(--destructive)] hover:bg-[var(--destructive)]/[0.06] active:bg-[var(--destructive)]/10 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Trash2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span className="text-[13.5px] font-medium truncate">
                    {t('dangerZoneTitle')}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 opacity-70 shrink-0" strokeWidth={1.75} />
              </button>
            </div>
          </section>

          <p className="text-xs text-[var(--text-muted)] text-center pt-1 tabular-nums">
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
            <div className="space-y-4 pt-1 pb-2">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/35 divide-y divide-[var(--border-subtle)]">
                <div className="px-3.5 py-2.5 min-h-[44px] flex items-center justify-between gap-3">
                  <span className="text-[13.5px] font-medium text-[var(--text-secondary)]">
                    {t('providerStatusLabel')}
                  </span>
                  <StatusBadge status={status} />
                </div>

                <div className="px-3.5 py-2.5 min-h-[44px] flex items-center justify-between gap-3">
                  <span className="text-[13.5px] font-medium text-[var(--text-secondary)]">
                    {t('providerLastSyncedLabel')}
                  </span>
                  <span className="text-[13.5px] font-medium text-[var(--text-primary)] tabular-nums">
                    {lastSyncClock ?? t('providerNotSynced')}
                  </span>
                </div>

                {isHealthConnect && isConnected && healthConnectAvailability === 'available' ? (
                  <div className="px-3.5 py-2.5 min-h-[44px] flex items-center justify-between gap-3">
                    <SettingsHelpLabel
                      label={t('hcHistoryPermLabel')}
                      helpText={t('hcHistoryPermHelp')}
                      labelClassName="text-[var(--text-secondary)]"
                    />
                    <span
                      className={cn(
                        'rounded-md border px-2 py-0.5 text-[11px] font-medium',
                        healthConnectHasHistoryRead
                          ? 'border-[var(--success)]/35 bg-[var(--success)]/10 text-[var(--success)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]',
                      )}
                    >
                      {healthConnectHasHistoryRead
                        ? t('hcHistoryPermGranted')
                        : t('hcHistoryPermLimited')}
                    </span>
                  </div>
                ) : null}

                {isHealthConnect ? (
                  <div className="px-3.5 py-2.5 min-h-[46px] flex items-center justify-between gap-3">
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

                <div className="px-3.5 py-3 space-y-2">
                  <div className="text-xs font-medium text-[var(--text-muted)]">
                    {t('providerSupportedMetricsLabel')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedProvider.supportedMetrics.map((metric) => (
                      <span
                        key={metric}
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
                      >
                        {getMetricLabel(metric, t)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {isComingSoon ? (
                <p className="text-xs text-[var(--text-muted)] leading-relaxed px-1">
                  {t('providerComingSoonHint')}
                </p>
              ) : availabilityHint ? (
                <p className="text-xs text-[var(--text-muted)] leading-relaxed px-1">
                  {availabilityHint}
                </p>
              ) : null}

              {providerMsg ? (
                <div
                  className={cn(
                    'rounded-lg border px-3 py-2 text-xs leading-relaxed',
                    providerMsg.isError
                      ? 'border-[var(--destructive)]/35 bg-[var(--destructive)]/10 text-[var(--destructive)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]',
                  )}
                >
                  {providerMsg.text}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant={isConnected ? 'outline' : 'primary'}
                  size="md"
                  disabled={!canConnectNow || isBusy}
                  onClick={() => void handleProviderConnectToggle(selectedProvider)}
                  className="rounded-lg w-full"
                >
                  {isConnected ? t('providerDisconnectBtn') : t('providerConnectBtn')}
                </Button>

                <Button
                  variant="secondary"
                  size="md"
                  disabled={isComingSoon || !isConnected || isBusy}
                  onClick={() => void handleProviderSyncNow(selectedProvider, 30)}
                  className="rounded-lg w-full"
                >
                  <RefreshCw
                    className={cn('w-3.5 h-3.5', isBusy && 'animate-spin')}
                    strokeWidth={1.75}
                  />
                  {t('syncNowBtn')}
                </Button>
              </div>

              {isHealthConnect &&
              (healthConnectAvailability === 'available' ||
                healthConnectAvailability === 'update_required') ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {isConnected ? (
                    <Button
                      variant="outline"
                      size="md"
                      disabled={isBusy}
                      onClick={() => void handleProviderSyncNow(selectedProvider, 365)}
                      className="rounded-lg w-full bg-[var(--bg-surface)]"
                    >
                      <RefreshCw
                        className={cn('w-3.5 h-3.5', isBusy && 'animate-spin')}
                        strokeWidth={1.75}
                      />
                      {t('hcSyncYearBtn')}
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    size="md"
                    onClick={() => void onOpenHealthConnectSettings()}
                    className={cn(
                      'rounded-lg w-full bg-[var(--bg-surface)]',
                      !isConnected && 'sm:col-span-2',
                    )}
                  >
                    {t('hcManagePermissionsBtn')}
                  </Button>
                </div>
              ) : null}

              {/* All-time Hevy / COROS file backfill card */}
              {isHealthConnect ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/35 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
                    <SettingsHelpLabel
                      label={t('workoutImportTitle')}
                      helpText={t('workoutImportDesc')}
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={workoutImporting}
                    onClick={() => workoutInputRef.current?.click()}
                    className="rounded-lg w-full"
                  >
                    <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                    {workoutImporting ? t('workoutImportBusy') : t('workoutImportBtn')}
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })()
      ) : null}

      <SettingsConfirmDialog
        kind={confirmKind}
        title={confirmDialogProps.title}
        description={confirmDialogProps.description}
        confirmLabel={confirmDialogProps.confirmLabel}
        destructive={confirmDialogProps.destructive}
        onCancel={() => setConfirmKind(null)}
        onConfirm={confirmDialogProps.onConfirm}
      />
    </AppSheet>
  );
}
