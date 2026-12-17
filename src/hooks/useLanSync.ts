import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { IS_STANDALONE } from '@/lib/buildMode';
import { loadSettings } from '@/lib/db';
import type { TKey } from '@/lib/i18n';
import {
  SyncConflictError,
  changeServerSyncPin,
  getEffectiveServerBaseUrl,
  pullServerReplaceLocal,
  pushLocalOverwriteServer,
  syncWithServer,
} from '@/lib/sync';
import type { AppSettings, SyncStatusInfo } from '@/types/habit';

export interface UseLanSyncParams {
  ready: boolean;
  reloadFromDb: () => Promise<void>;
  settingsRef: MutableRefObject<AppSettings>;
  /** State stays in App(): reloadFromDb and the initial-load auto-sync also write to it. */
  setSyncStatus: Dispatch<SetStateAction<SyncStatusInfo>>;
  setSyncConflict: Dispatch<SetStateAction<SyncConflictError | null>>;
  syncConflictRef: MutableRefObject<SyncConflictError | null>;
  showToast: (msg: string) => void;
  t: (key: TKey, params?: Record<string, string | number>) => string;
  handleUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

/**
 * LAN (OMV/NAS) sync: auto-sync when the app returns to the foreground (30 s throttle),
 * manual sync, conflict resolution (use server / merge / use local) and changing the server PIN.
 */
export function useLanSync({
  ready,
  reloadFromDb,
  settingsRef,
  setSyncStatus,
  setSyncConflict,
  syncConflictRef,
  showToast,
  t,
  handleUpdateSettings,
}: UseLanSyncParams) {
  // Android keeps the app alive in the background, so also auto-sync when it returns to the foreground.
  const lastLanResumeSyncMsRef = useRef(0);
  useEffect(() => {
    if (IS_STANDALONE || !ready) return;
    const handleResume = async () => {
      if (document.visibilityState !== 'visible') return;
      if (syncConflictRef.current) return;
      if (Date.now() - lastLanResumeSyncMsRef.current < 30_000) return;
      lastLanResumeSyncMsRef.current = Date.now();
      try {
        const current = await loadSettings();
        if (!current.autoSync || getEffectiveServerBaseUrl(current.serverUrl) === null) return;
        const res = await syncWithServer(current, false);
        setSyncStatus((prev) => ({ ...prev, lastSyncedAt: res.syncedAt }));
        if (res.pulled > 0) {
          await reloadFromDb();
        }
      } catch (err) {
        if (err instanceof SyncConflictError) {
          setSyncConflict(err);
        }
        // Otherwise silently stay offline when away from dorm LAN.
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    return () => document.removeEventListener('visibilitychange', handleResume);
  }, [ready, reloadFromDb]);

  const handleManualSync = async (
    forceFull = false,
    options?: { ignoreConflict?: boolean },
  ) => {
    if (IS_STANDALONE) return;
    setSyncStatus((prev) => ({ ...prev, state: 'syncing', message: t('toastSyncing') }));
    try {
      const res = await syncWithServer(settingsRef.current, forceFull, options);
      setSyncConflict(null);
      await reloadFromDb();
      const msg = t('toastSyncDone', { pushed: res.pushed, pulled: res.pulled });
      setSyncStatus({ state: 'success', message: msg, lastSyncedAt: res.syncedAt });
      showToast(msg);
    } catch (err) {
      if (err instanceof SyncConflictError) {
        setSyncConflict(err);
        setSyncStatus((prev) => ({ ...prev, state: 'idle', message: err.message }));
        return;
      }
      const msg = err instanceof Error ? err.message : t('toastSyncFailed');
      setSyncStatus((prev) => ({ ...prev, state: 'error', message: msg }));
      showToast(msg);
    }
  };

  const handlePushOverwriteServer = async () => {
    if (IS_STANDALONE) return;
    setSyncStatus((prev) => ({ ...prev, state: 'syncing', message: t('toastSyncing') }));
    try {
      const res = await pushLocalOverwriteServer(settingsRef.current);
      setSyncConflict(null);
      await reloadFromDb();
      const msg = t('omvPushSuccessToast', {
        habits: res.pushedHabits,
        entries: res.pushedEntries,
      });
      setSyncStatus({ state: 'success', message: msg, lastSyncedAt: res.syncedAt });
      showToast(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('toastSyncFailed');
      setSyncStatus((prev) => ({ ...prev, state: 'error', message: msg }));
      showToast(msg);
    }
  };

  const handlePullReplaceLocal = async () => {
    if (IS_STANDALONE) return;
    setSyncStatus((prev) => ({ ...prev, state: 'syncing', message: t('toastSyncing') }));
    try {
      const res = await pullServerReplaceLocal(settingsRef.current);
      setSyncConflict(null);
      await reloadFromDb();
      const msg = t('omvPullSuccessToast', {
        habits: res.pulledHabits,
        entries: res.pulledEntries,
      });
      setSyncStatus({ state: 'success', message: msg, lastSyncedAt: res.syncedAt });
      showToast(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('toastSyncFailed');
      setSyncStatus((prev) => ({ ...prev, state: 'error', message: msg }));
      showToast(msg);
    }
  };

  const handleChangeServerPin = async (currentPin: string, newPin: string) => {
    if (IS_STANDALONE) return;
    await changeServerSyncPin(settingsRef.current, currentPin, newPin);
    await handleUpdateSettings({ syncPin: newPin.trim() });
    showToast(t('omvPinUpdatedToast'));
  };

  return {
    handleManualSync,
    handlePushOverwriteServer,
    handlePullReplaceLocal,
    handleChangeServerPin,
  };
}
