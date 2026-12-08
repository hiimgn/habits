import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Languages,
  RefreshCw,
  RotateCcw,
  Server,
  SlidersHorizontal,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import { Button, Card, Input, Switch } from '@/components/ui';
import { useI18n, type Lang } from '@/lib/i18n';
import { checkServerConnection } from '@/lib/sync';
import { cn } from '@/lib/utils';
import type { AppSettings, SyncStatusInfo, ThemeMode } from '@/types/habit';

interface SettingsViewProps {
  settings: AppSettings;
  syncStatus: SyncStatusInfo;
  habitCount: number;
  entryCount: number;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onManualSync: (forceFull?: boolean) => void;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onClearAllData: () => void;
  onRestoreDemoData: () => void;
}

export function SettingsView({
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
  const [pingResult, setPingResult] = useState<string>('');
  const [pinging, setPinging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      <div className="flex items-center justify-between pt-2">
        <div>
          <h1 className="text-lg lg:text-xl font-semibold tracking-tight flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5" />
            {t('settingsTitle')}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            {t('settingsOfflineStats', { habits: habitCount, entries: entryCount })}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="space-y-4">
          {/* Language Switcher */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-[var(--text-secondary)]" />
              <div>
                <h2 className="text-sm font-semibold">{t('languageCardTitle')}</h2>
                <p className="text-[11px] text-[var(--text-muted)]">{t('languageCardDesc')}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-[3px]">
              {(
                [
                  { id: 'vi', label: t('langVi') },
                  { id: 'en', label: t('langEn') },
                ] as Array<{ id: Lang; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ language: opt.id })}
                  className={cn(
                    'h-[30px] rounded-full text-[13px] cursor-pointer transition-colors',
                    settings.language === opt.id
                      ? 'bg-[var(--seg-active-bg)] text-[var(--text-primary)] font-semibold shadow-2xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] font-medium',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </Card>

          {/* Appearance & Rollover Preferences */}
          <Card className="p-4 space-y-4">
            <h2 className="text-sm font-semibold">{t('appearanceSectionTitle')}</h2>

            <div>
              <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                {t('themeSectionLabel')}
              </div>
              <div className="grid grid-cols-3 gap-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-[3px]">
                {(
                  [
                    { id: 'oled', label: t('themeOledFull') },
                    { id: 'dark', label: t('themeDarkFull') },
                    { id: 'light', label: t('themeLightFull') },
                  ] as Array<{ id: ThemeMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: opt.id })}
                    className={cn(
                      'h-[30px] rounded-full text-[13px] cursor-pointer transition-colors',
                      settings.theme === opt.id
                        ? 'bg-[var(--seg-active-bg)] text-[var(--text-primary)] font-semibold shadow-2xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] font-medium',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div>
                  <div className="text-xs font-medium">{t('rolloverTitle')}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{t('rolloverDesc')}</div>
                </div>
              </div>
              <div className="grid grid-cols-6 gap-1.5 mt-2">
                {[0, 1, 2, 3, 4, 5].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onUpdateSettings({ dayRolloverHour: h })}
                    className={cn(
                      'h-9 rounded-full border text-xs font-semibold tabular-nums cursor-pointer transition-colors',
                      settings.dayRolloverHour === h
                        ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    0{h}:00
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {/* Data Reset */}
          <Card className="p-4 space-y-2.5">
            <h2 className="text-sm font-semibold">{t('demoSectionTitle')}</h2>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={onRestoreDemoData}>
                <RotateCcw className="w-4 h-4" />
                {t('restoreDemoBtn')}
              </Button>
              <Button variant="destructive" onClick={onClearAllData}>
                <Trash2 className="w-4 h-4" />
                {t('clearAllBtn')}
              </Button>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          {/* NAS OMV LAN Sync (:1606) */}
          <Card className="p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[var(--text-secondary)]" />
                <div>
                  <h2 className="text-sm font-semibold">{t('syncSectionTitle')}</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">{t('syncSectionDesc')}</p>
                </div>
              </div>
            </div>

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

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-xs font-medium">{t('autoSyncTitle')}</div>
                <div className="text-[11px] text-[var(--text-muted)]">{t('autoSyncDesc')}</div>
              </div>
              <Switch
                checked={settings.autoSync}
                onCheckedChange={(v) => onUpdateSettings({ autoSync: v })}
                label={t('autoSyncTitle')}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={handleTestPing} disabled={pinging}>
                <Wifi className="w-4 h-4" />
                {t('testConnBtn')}
              </Button>
              <Button
                variant="primary"
                onClick={() => onManualSync(false)}
                disabled={syncStatus.state === 'syncing'}
              >
                <RefreshCw className={cn('w-4 h-4', syncStatus.state === 'syncing' && 'animate-spin')} />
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

            {(pingResult || syncStatus.message) ? (
              <div className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 py-2 text-xs text-[var(--text-secondary)] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{pingResult || syncStatus.message}</span>
              </div>
            ) : null}
          </Card>

          {/* USB Type-C Cable Backup & Smart Merge */}
          <Card className="p-4 space-y-3">
            <div>
              <h2 className="text-sm font-semibold">{t('usbSectionTitle')}</h2>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{t('usbSectionDesc')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={onExportJson}>
                <Download className="w-4 h-4" />
                {t('exportJsonBtn')}
              </Button>
              <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Upload className="w-4 h-4" />
                {t('importJsonBtn')}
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
        </div>
      </div>
    </div>
  );
}
