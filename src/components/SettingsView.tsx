import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Languages,
  Palette,
  RefreshCw,
  RotateCcw,
  Server,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import {
  AppSheet,
  Section,
  SegmentedControl,
  SlidingPillTrack,
} from '@/components/app';
import { Button, Input, Switch } from '@/components/ui';
import { useI18n, type Lang } from '@/lib/i18n';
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
  onClearAllData: () => void;
  onRestoreDemoData: () => void;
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
    <AppSheet
      open={open}
      onClose={onClose}
      size="form"
      title={t('settingsTitle')}
      subtitle={t('settingsOfflineStats', { habits: habitCount, entries: entryCount })}
      maxWidthClass="max-w-3xl"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="space-y-4">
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

          <Section
            title={t('appearanceSectionTitle')}
            icon={Palette}
            contentClassName="space-y-4"
          >
            <div>
              <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                {t('themeSectionLabel')}
              </div>
              <SegmentedControl<ThemeMode>
                value={settings.theme}
                onValueChange={(theme) => onUpdateSettings({ theme })}
                options={[
                  { value: 'dark', label: t('themeDarkFull') },
                  { value: 'light', label: t('themeLightFull') },
                ]}
              />
            </div>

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

          <Section title={t('demoSectionTitle')} icon={Database}>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={onRestoreDemoData}>
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
                {t('restoreDemoBtn')}
              </Button>
              <Button variant="destructive" onClick={onClearAllData}>
                <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                {t('clearAllBtn')}
              </Button>
            </div>
          </Section>
        </div>

        <div className="space-y-4">
          <Section
            title={t('syncSectionTitle')}
            description={t('syncSectionDesc')}
            icon={Server}
            contentClassName="space-y-3.5"
          >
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
              <div>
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
          </Section>

          <Section
            title={t('usbSectionTitle')}
            description={t('usbSectionDesc')}
            icon={HardDrive}
          >
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={onExportJson}>
                <Download className="w-4 h-4" strokeWidth={1.75} />
                {t('exportJsonBtn')}
              </Button>
              <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Upload className="w-4 h-4" strokeWidth={1.75} />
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
          </Section>
        </div>
      </div>
    </AppSheet>
  );
}
