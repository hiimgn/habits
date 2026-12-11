import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Database,
  HardDrive,
  Languages,
  Palette,
  Plug,
  RefreshCw,
  RotateCcw,
  Server,
  Upload,
  Download,
  Wifi,
} from 'lucide-react';
import {
  AppSheet,
  Section,
  SegmentedControl,
  SlidingPillTrack,
  useAppSheetContainer,
} from '@/components/app';
import {
  Button,
  Card,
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
  syncIntegrationProvider,
} from '@/integrations';
import type {
  IntegrationMetricGroup,
  IntegrationProvider,
  IntegrationStatus,
} from '@/integrations/types';
import { useBackStack } from '@/lib/backStack';
import { formatDateKey, formatTimeHHmm } from '@/lib/date';
import { useI18n, type Lang, type TKey } from '@/lib/i18n';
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
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onManualSync: (forceFull?: boolean) => void;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onClearAllData: () => Promise<void> | void;
  onRestoreDemoData: () => void;
}

function getProviderDescription(provider: IntegrationProvider, t: (k: TKey) => string): string {
  if (provider.id === 'coros') return t('integrationCorosDesc');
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
  onUpdateSettings,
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
  const [providerMsg, setProviderMsg] = useState<string | null>(null);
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
    if (currentStatus === 'comingSoon' || providerBusy) return;

    setProviderBusy(true);
    setProviderMsg(null);
    try {
      const prevState = settings.integrationStates?.[provider.id];
      if (currentStatus === 'connected') {
        await provider.disconnect();
        const nextStates = {
          ...(settings.integrationStates ?? {}),
          [provider.id]: {
            status: 'disconnected' as const,
            lastSyncedAt: prevState?.lastSyncedAt ?? null,
          },
        };
        const nextPreferred = { ...(settings.preferredMetricSources ?? {}) };
        for (const group of METRIC_GROUPS) {
          if (nextPreferred[group] === provider.id) {
            const replacement = getConnectedProvidersForMetric(group, {
              integrationStates: nextStates,
            })[0];
            nextPreferred[group] = replacement ? replacement.id : null;
          }
        }
        onUpdateSettings({
          integrationStates: nextStates,
          preferredMetricSources: nextPreferred,
        });
      } else {
        await provider.connect();
        const nextStates = {
          ...(settings.integrationStates ?? {}),
          [provider.id]: {
            status: 'connected' as const,
            lastSyncedAt: prevState?.lastSyncedAt ?? null,
          },
        };
        const nextPreferred = { ...(settings.preferredMetricSources ?? {}) };
        for (const group of provider.supportedMetrics) {
          const resolved = resolvePreferredMetricSource(group, {
            preferredMetricSources: nextPreferred,
            integrationStates: nextStates,
          });
          nextPreferred[group] = resolved;
        }
        onUpdateSettings({
          integrationStates: nextStates,
          preferredMetricSources: nextPreferred,
        });
      }
    } catch (err) {
      setProviderMsg(err instanceof Error ? err.message : t('toastSyncFailed'));
    } finally {
      setProviderBusy(false);
    }
  };

  const handleProviderSyncNow = async (provider: IntegrationProvider) => {
    const currentStatus = getEffectiveProviderStatus(provider, settings.integrationStates);
    if (currentStatus === 'comingSoon' || currentStatus !== 'connected' || providerBusy) return;

    setProviderBusy(true);
    setProviderMsg(null);
    try {
      const todayKey = formatDateKey(new Date());
      const res = await syncIntegrationProvider(
        provider.id,
        { startDateKey: todayKey, endDateKey: todayKey },
        settings,
      );
      onUpdateSettings({
        integrationStates: {
          ...(settings.integrationStates ?? {}),
          [provider.id]: {
            status: 'connected',
            lastSyncedAt: res.syncedAt,
          },
        },
      });
    } catch (err) {
      setProviderMsg(err instanceof Error ? err.message : t('toastSyncFailed'));
    } finally {
      setProviderBusy(false);
    }
  };

  const omvFormattedTime = formatTimeHHmm(syncStatus.lastSyncedAt);

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="form"
      title={t('settingsTitle')}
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
        },
      ]}
    >
      {step === 0 ? (
        <div className="space-y-4">
          {/* 1. Ngôn ngữ */}
          <Section
            title={t('languageCardTitle')}
            description={t('languageCardDesc')}
            icon={Languages}
          >
            <SegmentedControl<Lang>
              value={settings.language}
              onValueChange={(lang) => onUpdateSettings({ language: lang })}
              options={[
                { value: 'vi', label: t('langVi') },
                { value: 'en', label: t('langEn') },
              ]}
            />
          </Section>

          {/* 2. Giao diện & Quy tắc tính ngày */}
          <Section
            title={t('appearanceSectionTitle')}
            icon={Palette}
            contentClassName="space-y-4"
          >
            <SegmentedControl<ThemeMode>
              value={settings.theme}
              onValueChange={(theme) => onUpdateSettings({ theme })}
              options={[
                { value: 'dark', label: t('themeDark') },
                { value: 'light', label: t('themeLight') },
              ]}
            />

            <div>
              <div className="mb-1.5">
                <div className="text-xs font-medium text-[var(--text-primary)]">
                  {t('rolloverTitle')}
                </div>
                <div className="text-xs text-[var(--text-muted)]">{t('rolloverDesc')}</div>
              </div>
              <SlidingPillTrack
                activeKey={settings.dayRolloverHour}
                className="grid grid-cols-6 gap-1.5 mt-2"
                pillClassName="rounded-full bg-[var(--pill-bg)] shadow-2xs"
              >
                {[0, 1, 2, 3, 4, 5].map((h) => {
                  const active = settings.dayRolloverHour === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      data-pill-active={active ? 'true' : undefined}
                      onClick={() => onUpdateSettings({ dayRolloverHour: h })}
                      className={cn(
                        'relative h-10 rounded-full border text-xs font-semibold tabular-nums cursor-pointer transition-colors after:content-[""] after:absolute after:inset-0 after:min-h-[44px]',
                        active
                          ? 'bg-transparent text-[var(--pill-fg)] border-transparent'
                          : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <span className={cn('relative', active && 'z-10')}>0{h}:00</span>
                    </button>
                  );
                })}
              </SlidingPillTrack>
            </div>
          </Section>

          {/* 3. Kết nối */}
          <Section
            title={t('connectionsSectionTitle')}
            icon={Plug}
            contentClassName="space-y-4"
          >
            <div className="divide-y divide-[var(--border-subtle)]">
              {providers.map((provider, idx) => {
                const Icon = provider.icon;
                const status = getEffectiveProviderStatus(provider, settings.integrationStates);
                return (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() => handleOpenProvider(provider.id)}
                    className={cn(
                      'w-full min-h-[56px] flex items-center justify-between gap-3 text-left rounded-xl px-2 -mx-2 hover:bg-foreground/5 active:bg-foreground/10 transition-colors cursor-pointer',
                      idx === 0 ? 'pb-3 pt-0.5' : 'py-3',
                      idx === providers.length - 1 && 'pb-1',
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--text-primary)]">
                        <Icon className="w-4 h-4" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {provider.name}
                        </div>
                        <p className="text-xs text-[var(--text-muted)] leading-snug line-clamp-2 mt-0.5">
                          {getProviderDescription(provider, t)}
                        </p>
                      </div>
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

            {/* Nguồn ưu tiên */}
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('preferredSourcesTitle')}
              </div>

              <div className="space-y-2">
                {METRIC_GROUPS.map((group) => {
                  const connectedProviders = getConnectedProvidersForMetric(group, settings);
                  const resolvedId = resolvePreferredMetricSource(group, settings);
                  const hasSource = connectedProviders.length > 0 && Boolean(resolvedId);

                  return (
                    <div
                      key={group}
                      className="flex items-center justify-between gap-3 min-h-[44px]"
                    >
                      <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                        {getMetricLabel(group, t)}
                      </span>

                      <Select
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
                      >
                        <SelectTrigger
                          aria-label={getMetricLabel(group, t)}
                          className="w-[148px] shrink-0 min-h-[40px] h-10 px-3 bg-[var(--bg-surface-2)]"
                        >
                          <SelectValue>
                            {hasSource
                              ? connectedProviders.find((p) => p.id === resolvedId)?.name ??
                                t('preferredSourceNoSource')
                              : t('preferredSourceNoSource')}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent align="end">
                          {hasSource ? (
                            connectedProviders.map((provider) => (
                              <SelectItem key={provider.id} value={provider.id}>
                                {provider.name}
                              </SelectItem>
                            ))
                          ) : (
                            <SelectItem value="__no_source__" disabled>
                              {t('preferredSourceNoSource')}
                            </SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
              </div>
            </div>
          </Section>

          {/* 4. Dữ liệu */}
          <Section
            title={t('dataSectionTitle')}
            icon={Database}
            variant="plain"
            contentClassName="space-y-3"
          >
            {/* Đồng bộ OMV */}
            <Card className="p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
                    <Server className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
                      {t('omvSyncCardTitle')}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                      {omvFormattedTime
                        ? t('omvLastSyncedLabel', { time: omvFormattedTime })
                        : t('omvLastSyncedNever')}
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {t('syncSectionDesc')}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1">
                    {t('syncServerUrlLabel')}
                  </label>
                  <Input
                    value={settings.serverUrl}
                    onChange={(e) => onUpdateSettings({ serverUrl: e.target.value })}
                    placeholder="http://192.168.1.50:1606"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[var(--text-secondary)] block mb-1">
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

              <div className="flex items-center justify-between py-1 gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    {t('autoSyncTitle')}
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">{t('autoSyncDesc')}</div>
                </div>
                <Switch
                  checked={settings.autoSync}
                  onCheckedChange={(v) => onUpdateSettings({ autoSync: v })}
                  label={t('autoSyncTitle')}
                />
              </div>

              <div className="flex flex-wrap gap-2">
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
            </Card>

            {/* Sao lưu JSON & Khôi phục dữ liệu mẫu */}
            <Card className="p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
                  <HardDrive className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
                    {t('usbSectionTitle')}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-snug mt-0.5">
                    {t('usbSectionDesc')}
                  </p>
                </div>
              </div>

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
            </Card>

            {/* Khối Danger Zone: Xóa toàn bộ dữ liệu (chỉ icon cảnh báo dùng destructive) */}
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="w-full min-h-[56px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--card)] hover:bg-[var(--bg-surface-2)] p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <AlertTriangle
                  className="w-5 h-5 text-[var(--destructive)] shrink-0"
                  strokeWidth={1.75}
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
                    {t('dangerZoneTitle')}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-snug mt-0.5">
                    {t('dangerZoneDesc')}
                  </p>
                </div>
              </div>
              <ChevronRight
                className="w-4 h-4 text-[var(--text-muted)] shrink-0"
                strokeWidth={1.75}
              />
            </button>
          </Section>

          {/* Dòng trạng thái offline cuối sheet */}
          <p className="text-xs text-[var(--text-muted)] text-center pt-1 pb-2 tabular-nums">
            {t('settingsOfflineStats', { habits: habitCount, entries: entryCount })}
          </p>
        </div>
      ) : selectedProvider ? (
        (() => {
          const Icon = selectedProvider.icon;
          const status = getEffectiveProviderStatus(selectedProvider, settings.integrationStates);
          const providerState = settings.integrationStates?.[selectedProvider.id];
          const lastSyncClock = formatTimeHHmm(providerState?.lastSyncedAt ?? null);
          const isComingSoon = status === 'comingSoon';
          const isConnected = status === 'connected';

          return (
            <div className="space-y-4">
              <Card className="p-4 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--text-primary)]">
                      <Icon className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold text-[var(--text-primary)]">
                        {selectedProvider.name}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] leading-snug mt-0.5">
                        {getProviderDescription(selectedProvider, t)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-[var(--border-subtle)] text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('providerStatusLabel')}
                    </span>
                    <StatusBadge status={status} />
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('providerLastSyncedLabel')}
                    </span>
                    <span className="text-xs font-medium text-[var(--text-primary)] tabular-nums">
                      {lastSyncClock ?? t('providerNotSynced')}
                    </span>
                  </div>

                  <div className="pt-2.5 space-y-2">
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('providerSupportedMetricsLabel')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedProvider.supportedMetrics.map((metric) => (
                        <span
                          key={metric}
                          className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
                        >
                          {getMetricLabel(metric, t)}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {isComingSoon ? (
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {t('providerComingSoonHint')}
                  </p>
                ) : null}

                {providerMsg ? (
                  <p className="text-xs text-[var(--destructive)] leading-relaxed">
                    {providerMsg}
                  </p>
                ) : null}
              </Card>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Button
                  variant={isConnected ? 'outline' : 'primary'}
                  size="lg"
                  disabled={isComingSoon || providerBusy}
                  onClick={() => handleProviderConnectToggle(selectedProvider)}
                  className="w-full"
                >
                  {isConnected ? t('providerDisconnectBtn') : t('providerConnectBtn')}
                </Button>

                <Button
                  variant="secondary"
                  size="lg"
                  disabled={isComingSoon || !isConnected || providerBusy}
                  onClick={() => handleProviderSyncNow(selectedProvider)}
                  className="w-full"
                >
                  <RefreshCw
                    className={cn('w-4 h-4', providerBusy && 'animate-spin')}
                    strokeWidth={1.75}
                  />
                  {t('syncNowBtn')}
                </Button>
              </div>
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
