import type { Dispatch, SetStateAction } from 'react';
import type { HealthConnectCache } from '@/integrations';
import { formatDateKey } from '@/lib/date';
import { loadHealthConnectCache } from '@/lib/db';
import type { TKey } from '@/lib/i18n';
import { exportBackupPayload, importBackupJsonText } from '@/lib/backup';

export interface UseBackupActionsParams {
  reloadFromDb: () => Promise<void>;
  setHealthConnectCache: Dispatch<SetStateAction<HealthConnectCache>>;
  showToast: (msg: string) => void;
  t: (key: TKey, params?: Record<string, string | number>) => string;
}

/** JSON backup export / import. */
export function useBackupActions({
  reloadFromDb,
  setHealthConnectCache,
  showToast,
  t,
}: UseBackupActionsParams) {
  const handleExportJson = async () => {
    const payload = await exportBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `habits-backup-${formatDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t('toastExported'));
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      const res = await importBackupJsonText(text);
      await reloadFromDb();
      setHealthConnectCache(await loadHealthConnectCache());
      showToast(t('toastImported', { habits: res.mergedHabits, entries: res.mergedEntries }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toastImportErr'));
    }
  };

  return {
    handleExportJson,
    handleImportJsonFile,
  };
}
