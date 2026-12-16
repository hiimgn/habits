import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import {
  checkHealthConnectPermissions,
  createEmptyHealthConnectCache,
  getHealthConnectAvailability,
  mergeHealthConnectCache,
  openHealthConnectSettings,
  parseBrowserWorkoutHistoryFiles,
  readHealthConnectRange,
  reconcileHealthConnectEntries,
  requestHealthConnectPermissions,
  type HealthConnectAvailability,
  type HealthConnectCache,
} from '@/integrations';
import { addDays, getEffectiveDateKey, normalizeHabitRecord } from '@/lib/date';
import { db, loadHealthConnectCache, saveHealthConnectCache, saveSettings } from '@/lib/db';
import { translate, type TKey } from '@/lib/i18n';
import type { AppSettings, HabitEntry } from '@/types/habit';

export interface UseHealthConnectParams {
  ready: boolean;
  settingsOpen: boolean;
  settings: AppSettings;
  /** Shared with the rest of the app; always holds the latest settings object. */
  settingsRef: MutableRefObject<AppSettings>;
  setSettings: Dispatch<SetStateAction<AppSettings>>;
  upsertLocalEntries: (updated: HabitEntry[]) => void;
  showToast: (msg: string) => void;
  t: (key: TKey, params?: Record<string, string | number>) => string;
}

/**
 * Health Connect integration: availability/permission status, the cached monthly stats,
 * background auto-sync (startup + foreground resume, 15 min throttle), connect/disconnect,
 * and importing workout history files (Hevy/COROS).
 */
export function useHealthConnect({
  ready,
  settingsOpen,
  settings,
  settingsRef,
  setSettings,
  upsertLocalEntries,
  showToast,
  t,
}: UseHealthConnectParams) {
  const [healthConnectAvailability, setHealthConnectAvailability] =
    useState<HealthConnectAvailability>('web_unsupported');
  const [healthConnectHasHistoryRead, setHealthConnectHasHistoryRead] = useState(false);
  const [healthConnectCache, setHealthConnectCache] = useState<HealthConnectCache>(
    createEmptyHealthConnectCache,
  );
  const [healthConnectSyncing, setHealthConnectSyncing] = useState(false);
  const [workoutImporting, setWorkoutImporting] = useState(false);
  const healthSyncRunningRef = useRef(false);
  const lastHealthAutoSyncMsRef = useRef(0);

  const refreshHealthConnectStatus = useCallback(async () => {
    const avail = await getHealthConnectAvailability();
    setHealthConnectAvailability(avail.status);
    if (avail.status !== 'available') {
      setHealthConnectHasHistoryRead(false);
      return { availability: avail.status, hasCoreRead: false };
    }
    const perm = await checkHealthConnectPermissions();
    setHealthConnectHasHistoryRead(Boolean(perm.hasHistoryRead));
    const curSettings = settingsRef.current;
    const prevHcState = curSettings.integrationStates?.healthConnect;
    if (!perm.hasCoreRead && prevHcState?.status === 'connected') {
      const next: AppSettings = {
        ...curSettings,
        integrationStates: {
          ...(curSettings.integrationStates ?? {}),
          healthConnect: {
            status: 'disconnected',
            lastSyncedAt: prevHcState?.lastSyncedAt ?? null,
          },
        },
      };
      settingsRef.current = next;
      setSettings(next);
      await saveSettings(next);
    }
    return {
      availability: avail.status,
      hasCoreRead: perm.hasCoreRead && prevHcState?.status === 'connected',
    };
  }, []);

  const syncHealthConnectNow = useCallback(
    async (options?: { days?: number; silent?: boolean }): Promise<{ ok: boolean; message?: string }> => {
      if (healthSyncRunningRef.current) {
        return { ok: true };
      }
      healthSyncRunningRef.current = true;
      setHealthConnectSyncing(true);
      try {
        const curSettings = settingsRef.current;
        const days = options?.days ?? 14;
        const endDateKey = getEffectiveDateKey(new Date(), curSettings.dayRolloverHour);
        const startDateKey = addDays(endDateKey, -Math.max(1, days - 1));
        const data = await readHealthConnectRange({ startDateKey, endDateKey });
        const nowIso = new Date().toISOString();

        const currentCache = await loadHealthConnectCache();
        const mergedCache = mergeHealthConnectCache(currentCache, data, nowIso, {
          startDateKey,
          endDateKey,
        });
        await saveHealthConnectCache(mergedCache);
        setHealthConnectCache(mergedCache);

        const [latestHabits, latestEntries] = await Promise.all([
          db.habits.toArray(),
          db.entries.toArray(),
        ]);
        const normalizedHabits = latestHabits.map(normalizeHabitRecord);
        const latestLang = settingsRef.current.language;
        const reconciled = reconcileHealthConnectEntries({
          habits: normalizedHabits,
          existingEntries: latestEntries,
          data,
          nowIso,
          lang: latestLang,
        });

        if (reconciled.entriesToUpsert.length > 0) {
          await db.entries.bulkPut(reconciled.entriesToUpsert);
          upsertLocalEntries(reconciled.entriesToUpsert);
        }

        const latestSettings = settingsRef.current;
        const nextSettings: AppSettings = {
          ...latestSettings,
          integrationStates: {
            ...(latestSettings.integrationStates ?? {}),
            healthConnect: {
              status: 'connected',
              lastSyncedAt: nowIso,
            },
          },
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        await saveSettings(nextSettings);
        lastHealthAutoSyncMsRef.current = Date.now();

        const dedupedCount = reconciled.dedupedWorkoutsCount;
        const daysWithActivity = new Set([
          ...(data.daily ?? []).map((d) => d.dateKey),
          ...(data.sleep ?? []).map((s) => s.dateKey),
          ...(data.workouts ?? []).map((w) => w.dateKey),
        ]).size;

        const msg =
          reconciled.entriesToUpsert.length > 0
            ? translate(latestLang, 'hcSyncUpdatedHabitsToast', {
                count: reconciled.entriesToUpsert.length,
              })
            : dedupedCount > 0 || daysWithActivity > 0
              ? translate(latestLang, 'hcSyncSummaryToast', {
                  workouts: dedupedCount,
                  days: daysWithActivity,
                })
              : translate(latestLang, 'hcSyncUpToDateToast');

        if (!options?.silent) {
          showToast(msg);
        } else if (reconciled.entriesToUpsert.length > 0) {
          showToast(msg);
        }
        return { ok: true, message: msg };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : translate(settingsRef.current.language, 'toastSyncFailed');
        // Back off auto-sync extra time when Health Connect reports rate-limit quota exhaustion.
        if (/quota|rate limit/i.test(message)) {
          lastHealthAutoSyncMsRef.current = Date.now() + 15 * 60 * 1000;
        } else {
          lastHealthAutoSyncMsRef.current = Date.now();
        }
        if (!options?.silent) {
          showToast(message);
        }
        return { ok: false, message };
      } finally {
        if (lastHealthAutoSyncMsRef.current < Date.now()) {
          lastHealthAutoSyncMsRef.current = Date.now();
        }
        healthSyncRunningRef.current = false;
        setHealthConnectSyncing(false);
      }
    },
    [upsertLocalEntries, showToast],
  );

  // Load cached Health Connect monthly stats + verify availability & run auto-sync on startup / foreground resume.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void (async () => {
      const cached = await loadHealthConnectCache();
      if (!cancelled) {
        setHealthConnectCache(cached);
      }
      const { availability, hasCoreRead } = await refreshHealthConnectStatus();
      if (cancelled) return;
      const lastSyncedIso = settingsRef.current.integrationStates?.healthConnect?.lastSyncedAt;
      const lastSyncedMs = lastSyncedIso ? Date.parse(lastSyncedIso) : NaN;
      const recentlySynced = Number.isFinite(lastSyncedMs) && Date.now() - lastSyncedMs < 15 * 60 * 1000;
      if (recentlySynced) {
        lastHealthAutoSyncMsRef.current = lastSyncedMs;
      }
      if (
        availability === 'available' &&
        hasCoreRead &&
        settingsRef.current.healthConnectAutoSync !== false &&
        !recentlySynced
      ) {
        void syncHealthConnectNow({ silent: true });
      }
    })();

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (
        settingsRef.current.healthConnectAutoSync === false ||
        Date.now() - lastHealthAutoSyncMsRef.current < 15 * 60 * 1000
      ) {
        return;
      }
      void (async () => {
        const { availability, hasCoreRead } = await refreshHealthConnectStatus();
        if (
          availability === 'available' &&
          hasCoreRead &&
          settingsRef.current.healthConnectAutoSync !== false &&
          Date.now() - lastHealthAutoSyncMsRef.current >= 15 * 60 * 1000
        ) {
          void syncHealthConnectNow({ silent: true });
        }
      })();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [ready, refreshHealthConnectStatus, syncHealthConnectNow]);

  useEffect(() => {
    if (settingsOpen) {
      void refreshHealthConnectStatus();
    }
  }, [settingsOpen, refreshHealthConnectStatus]);

  const handleConnectHealthConnect = useCallback(async (): Promise<{ ok: boolean; message?: string }> => {
    const avail = await getHealthConnectAvailability();
    setHealthConnectAvailability(avail.status);
    if (avail.status === 'web_unsupported') {
      return { ok: false, message: t('hcWebUnsupportedHint') };
    }
    if (avail.status === 'update_required') {
      return { ok: false, message: t('hcUpdateRequiredHint') };
    }
    if (avail.status !== 'available') {
      return { ok: false, message: t('hcUnavailableHint') };
    }
    const perm = await requestHealthConnectPermissions();
    setHealthConnectHasHistoryRead(Boolean(perm.hasHistoryRead));
    if (!perm.hasCoreRead) {
      return {
        ok: false,
        message:
          settings.language === 'vi'
            ? 'Bạn chưa cấp quyền đọc dữ liệu Health Connect.'
            : 'Health Connect read permission was not granted.',
      };
    }
    const nextSettings: AppSettings = {
      ...settingsRef.current,
      integrationStates: {
        ...(settingsRef.current.integrationStates ?? {}),
        healthConnect: {
          status: 'connected',
          lastSyncedAt: settingsRef.current.integrationStates?.healthConnect?.lastSyncedAt ?? null,
        },
      },
    };
    settingsRef.current = nextSettings;
    setSettings(nextSettings);
    await saveSettings(nextSettings);
    // Initial sync reads the past 30 days via lightweight session + daily aggregate queries.
    const syncRes = await syncHealthConnectNow({ days: 30, silent: false });
    return {
      ok: true,
      message: syncRes.message || t('hcConnectedToast'),
    };
  }, [settings.language, syncHealthConnectNow, t]);

  const handleDisconnectHealthConnect = useCallback(async () => {
    const cur = settingsRef.current;
    const prev = cur.integrationStates?.healthConnect;
    const nextSettings: AppSettings = {
      ...cur,
      integrationStates: {
        ...(cur.integrationStates ?? {}),
        healthConnect: {
          status: 'disconnected',
          lastSyncedAt: prev?.lastSyncedAt ?? null,
        },
      },
    };
    settingsRef.current = nextSettings;
    setSettings(nextSettings);
    await saveSettings(nextSettings);
    showToast(t('hcDisconnectedToast'));
  }, [showToast, t]);

  const handleOpenHealthConnectSettings = useCallback(async () => {
    try {
      await openHealthConnectSettings();
    } catch {
      // Ignore if unable to launch Android settings intent
    }
  }, []);

  const handleImportWorkoutHistoryFiles = useCallback(
    async (files: FileList): Promise<{ ok: boolean; message?: string }> => {
      if (!files || files.length === 0) return { ok: false };
      setWorkoutImporting(true);
      try {
        const imported = await parseBrowserWorkoutHistoryFiles(files);
        const curLang = settingsRef.current.language;
        if (imported.workouts.length === 0) {
          const emptyMsg = translate(curLang, 'workoutImportEmptyToast');
          showToast(emptyMsg);
          return { ok: false, message: emptyMsg };
        }

        const nowIso = new Date().toISOString();
        const currentCache = await loadHealthConnectCache();
        const mergedCache = mergeHealthConnectCache(
          currentCache,
          { workouts: imported.workouts, daily: [], sleep: [], stress: [] },
          nowIso,
        );
        await saveHealthConnectCache(mergedCache);
        setHealthConnectCache(mergedCache);

        const [latestHabits, latestEntries] = await Promise.all([
          db.habits.toArray(),
          db.entries.toArray(),
        ]);
        const normalizedHabits = latestHabits.map(normalizeHabitRecord);
        const reconciled = reconcileHealthConnectEntries({
          habits: normalizedHabits,
          existingEntries: latestEntries,
          data: {
            workouts: mergedCache.workouts,
            daily: mergedCache.daily,
            sleep: mergedCache.sleep,
            stress: [],
          },
          nowIso,
          lang: curLang,
        });

        if (reconciled.entriesToUpsert.length > 0) {
          await db.entries.bulkPut(reconciled.entriesToUpsert);
          upsertLocalEntries(reconciled.entriesToUpsert);
        }

        const msg = translate(curLang, 'workoutImportSuccessToast', {
          workouts: imported.workouts.length,
          hevy: imported.hevyCount,
          coros: imported.corosCount,
          entries: reconciled.entriesToUpsert.length,
        });
        showToast(msg);
        return { ok: true, message: msg };
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : translate(settingsRef.current.language, 'toastImportErr');
        showToast(msg);
        return { ok: false, message: msg };
      } finally {
        setWorkoutImporting(false);
      }
    },
    [showToast, upsertLocalEntries],
  );

  return {
    healthConnectAvailability,
    healthConnectHasHistoryRead,
    healthConnectCache,
    setHealthConnectCache,
    healthConnectSyncing,
    workoutImporting,
    syncHealthConnectNow,
    handleConnectHealthConnect,
    handleDisconnectHealthConnect,
    handleOpenHealthConnectSettings,
    handleImportWorkoutHistoryFiles,
  };
}
