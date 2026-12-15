import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  FileText,
  ListChecks,
  Pause,
  Repeat,
} from 'lucide-react';
import { HabitsView } from '@/components/HabitsView';
import { JournalNoteSheet, type JournalNoteSavePayload } from '@/components/JournalNoteSheet';
import { JournalView } from '@/components/JournalView';
import type { MeasureEntrySavePayload } from '@/components/measure';
import { MonthlyView } from '@/components/MonthlyView';
import { QuitResetModal } from '@/components/QuitResetModal';
import { TaskFormModal, type TaskSavePayload } from '@/components/TaskFormModal';
import { TimerDrawer, formatClock, getTimerElapsedMs, getTimerElapsedSeconds } from '@/components/TimerDrawer';
import { TimerQuickModal } from '@/components/TimerQuickModal';
import { AppSheet, AppSidebar, BottomNav, HelpBubbleProvider } from '@/components/app';
import { Button } from '@/components/ui';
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
import {
  addDays,
  buildHabitSkipsByDate,
  buildMeasureByDate,
  formatDateKey,
  formatFullDate,
  formatHoursVerbose,
  formatQuitSinceTimestamp,
  getEffectiveDateKey,
  getHabitStepAmount,
  getLatestMeasureOnOrBefore,
  getQuitElapsedMs,
  hasFractionalMinutes,
  isHabitQuitPaused,
  isHoursUnit,
  normalizeHabitGoalType,
  normalizeHabitRecord,
  resolveEntryTimestampIso,
  type SkipMode,
} from '@/lib/date';
import {
  DEFAULT_SETTINGS,
  clearAllLocalData,
  db,
  ensureSeedData,
  loadActiveTimer,
  loadDesktopSidebarOpen,
  loadHealthConnectCache,
  loadLastCountdownSeconds,
  loadSettings,
  saveActiveTimer,
  saveDesktopSidebarOpen,
  saveHealthConnectCache,
  saveLastCountdownSeconds,
  saveSettings,
} from '@/lib/db';
import {
  exitAndroidApp,
  initPlatformBackListeners,
  setRootBackHandler,
  useHasOpenSheet,
} from '@/lib/backStack';
import {
  getDefaultTaskDueDateKey,
  getOverdueTasks,
  groupHabitsByPeriod,
  isHabitCompletedInPeriod,
  isTaskCompleted,
  sortHabitsInGroup,
} from '@/lib/grouping';
import { findExistingJournalHabit, resolveQuitHabitSaveFields } from '@/lib/habitForm';
import { I18nContext, displayUnit, translate, type TKey } from '@/lib/i18n';
import { JOURNAL_FREE_NOTE_HABIT_ID, buildHabitTotalsByDateForHabit, createFreeNote, softDeleteFreeNote, updateFreeNote } from '@/lib/journalNotes';
import { initLayoutDebugMonitor, recordLayoutRender } from '@/lib/layoutDebug';
import { SHEET_CLOSE_SETTLE_MS, SORT_DELAY_MS, prefersReducedMotion } from '@/lib/motionTiming';
import {
  getExactAlarmStatus,
  getNotificationPermissionStatus,
  openExactAlarmSettings,
  registerNotificationListeners,
  requestNotificationPermission,
  sendTestNotification,
  syncNotifications,
  type AppNotificationPermission,
  type ExactAlarmStatus,
} from '@/lib/notifications';
import { countActiveNotificationRules } from '@/lib/notificationsPlan';
import { PageCoverProvider, useIsOverlayCovered, useIsPageCovered } from '@/lib/pageCover';
import {
  useDelayedCompletionMap,
  useGroupAutoCollapse,
  type GroupCollapseSyncItem,
} from '@/lib/useDelayedCompletionMap';
import {
  buildMoodCsv,
  buildWeightCsv,
  createMoodEntry,
  createWeightEntry,
  deleteAllMeasureEntriesForHabit,
  deleteWeightEntry,
  getLatestWeightEntry,
  normalizeMeasureEntriesWithHabits,
  updateMoodEntry,
  updateWeightEntry,
} from '@/lib/measureRecords';
import { addCustomMoodFactor, type AddMoodFactorResult } from '@/lib/mood';
import {
  SyncConflictError,
  changeServerSyncPin,
  exportBackupPayload,
  getEffectiveServerBaseUrl,
  getLastSyncedAt,
  importBackupJsonText,
  pullServerReplaceLocal,
  pushLocalOverwriteServer,
  syncWithServer,
} from '@/lib/sync';
import {
  computeNextTaskDueDate,
  formatTaskShortDayMonth,
  getQuickAddDefaultDueDateKey,
  normalizeTaskNote,
  normalizeTaskPriority,
  normalizeTaskRecurrence,
  normalizeTasksWithEntries,
  type TaskCalendarMode,
} from '@/lib/tasks';
import {
  applyThemeToEnvironment,
  getBrowserSystemPrefersDark,
  loadCachedThemeMode,
  resolveTheme,
  subscribeSystemTheme,
} from '@/lib/theme';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { cn, createId, findDuplicateHabit, getActiveHabits } from '@/lib/utils';
import type {
  ActiveTimerState,
  AppSettings,
  Habit,
  HabitDraft,
  HabitEntry,
  HabitList,
  NavTab,
  SyncStatusInfo,
  TaskPriority,
} from '@/types/habit';

function FloatingLiveTimerPill({
  activeTimer,
  timerDrawerOpen,
  isDesktop,
  desktopSidebarOpen,
  labelForClock,
  onOpen,
}: {
  activeTimer: ActiveTimerState | null;
  timerDrawerOpen: boolean;
  isDesktop: boolean;
  desktopSidebarOpen: boolean;
  labelForClock: (clock: string) => string;
  onOpen: () => void;
}) {
  const [tickMs, setTickMs] = useState(() => Date.now());
  const isRunning = Boolean(activeTimer?.startedAtMs);

  useEffect(() => {
    if (!isRunning || timerDrawerOpen) return;
    setTickMs(Date.now());
    let timeoutId: number | null = null;
    let cancelled = false;
    const schedule = () => {
      if (cancelled) return;
      const now = Date.now();
      const rem = 1000 - (now % 1000);
      timeoutId = window.setTimeout(() => {
        if (cancelled) return;
        setTickMs(Date.now());
        schedule();
      }, rem > 20 ? rem : 1000);
    };
    schedule();
    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [isRunning, timerDrawerOpen]);

  const nowVal = isRunning ? tickMs : Date.now();
  const elapsedMs = getTimerElapsedMs(activeTimer, nowVal);
  const elapsedSec = getTimerElapsedSeconds(activeTimer, nowVal);
  const isCountdownFinished =
    activeTimer?.mode === 'countdown' &&
    !activeTimer.startedAtMs &&
    elapsedMs >= Math.max(1000, activeTimer.targetSeconds * 1000);
  const show =
    !timerDrawerOpen &&
    Boolean(activeTimer) &&
    !isCountdownFinished &&
    (Boolean(activeTimer?.startedAtMs) || elapsedMs > 0);

  if (!show || !activeTimer) return null;

  const clock = formatClock(
    activeTimer.mode === 'countdown'
      ? Math.max(0, activeTimer.targetSeconds - elapsedSec)
      : elapsedSec,
  );
  const text = labelForClock(clock);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={text}
      className={cn(
        "fixed top-[max(0.875rem,env(safe-area-inset-top))] lg:top-[1.625rem] left-1/2 -translate-x-1/2 z-40 rounded-full bg-foreground text-background px-4 h-10 text-xs font-semibold inline-flex items-center gap-2 shadow-[0_8px_24px_rgba(0,0,0,0.22)] hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer tabular-nums after:content-[''] after:absolute after:inset-x-0 after:top-1/2 after:-translate-y-1/2 after:min-h-[44px]",
        isDesktop && desktopSidebarOpen && 'lg:left-[calc(50%+8rem)]',
      )}
    >
      <span className="w-3 h-3 flex items-center justify-center shrink-0" aria-hidden="true">
        {activeTimer.startedAtMs ? (
          <span className="w-2 h-2 rounded-full bg-background animate-timer-dot-pulse" />
        ) : (
          <Pause className="w-3 h-3 text-background fill-current" strokeWidth={2} />
        )}
      </span>
      <span className="whitespace-nowrap">{text}</span>
    </button>
  );
}

const ArchivedHabitsSheet = lazy(() =>
  import('@/components/ArchivedHabitsSheet').then((m) => ({
    default: m.ArchivedHabitsSheet,
  })),
);
const StatsView = lazy(() =>
  import('@/components/StatsView').then((m) => ({ default: m.StatsView })),
);
const SettingsView = lazy(() =>
  import('@/components/SettingsView').then((m) => ({ default: m.SettingsView })),
);
const HabitDetailSheet = lazy(() =>
  import('@/components/HabitDetailSheet').then((m) => ({ default: m.HabitDetailSheet })),
);
const CreateHabitSheet = lazy(() =>
  import('@/components/CreateHabitSheet').then((m) => ({ default: m.CreateHabitSheet })),
);
const HabitFormModal = lazy(() =>
  import('@/components/HabitFormModal').then((m) => ({ default: m.HabitFormModal })),
);
const MeasureEntrySheet = lazy(() =>
  import('@/components/measure/MeasureEntrySheet').then((m) => ({
    default: m.MeasureEntrySheet,
  })),
);

/**
 * Keeps a sheet mounted during Vaul's 500ms close transition so it slides down
 * smoothly instead of snapping out of the DOM, then unmounts to free memory.
 */
function useDelayedSheetMount(open: boolean, settleMs = SHEET_CLOSE_SETTLE_MS + 40): boolean {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (!mounted) return;
    const id = window.setTimeout(() => setMounted(false), settleMs);
    return () => window.clearTimeout(id);
  }, [open, mounted, settleMs]);
  return open || mounted;
}

function useHasEverOpened(open: boolean): boolean {
  const [ever, setEver] = useState(open);
  useEffect(() => {
    if (open && !ever) setEver(true);
  }, [open, ever]);
  return open || ever;
}

export function App() {
  recordLayoutRender('App');
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('habits');
  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...DEFAULT_SETTINGS,
    theme: loadCachedThemeMode(DEFAULT_SETTINGS.theme),
  }));
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    getBrowserSystemPrefersDark(),
  );
  const [habits, setHabits] = useState<Habit[]>([]);
  const [entries, setEntries] = useState<HabitEntry[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedDateKey, setSelectedDateKey] = useState(() =>
    getEffectiveDateKey(new Date(), DEFAULT_SETTINGS.dayRolloverHour),
  );

  // Modals & Drawers
  const [newHabitOpen, setNewHabitOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [formInitial, setFormInitial] = useState<HabitDraft | null>(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Habit | null>(null);
  const [taskDefaultDueKey, setTaskDefaultDueKey] = useState<string | null>(() =>
    getEffectiveDateKey(new Date(), DEFAULT_SETTINGS.dayRolloverHour),
  );
  const [detailHabitId, setDetailHabitId] = useState<string | null>(null);
  const [returnToDetailId, setReturnToDetailId] = useState<string | null>(null);
  const isDesktop = useIsDesktop();
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(() =>
    loadDesktopSidebarOpen(true),
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [navCreateMenuOpen, setNavCreateMenuOpen] = useState(false);
  const [calendarMode, setCalendarMode] = useState<TaskCalendarMode>('byDay');
  const [calendarSelectedDateKey, setCalendarSelectedDateKey] = useState(() =>
    getEffectiveDateKey(new Date(), DEFAULT_SETTINGS.dayRolloverHour),
  );
  const [pendingTimerRequest, setPendingTimerRequest] = useState<{
    habit: Habit;
    autoStart: boolean;
  } | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [timerQuickHabitId, setTimerQuickHabitId] = useState<string | null>(null);
  const [quitResetHabitId, setQuitResetHabitId] = useState<string | null>(null);
  const [moodEntryModal, setMoodEntryModal] = useState<{
    habitId: string;
    layer: 1 | 2;
    editingEntry: HabitEntry | null;
  } | null>(null);
  const [weightEntryModal, setWeightEntryModal] = useState<{
    habitId: string;
    layer: 1 | 2;
    editingEntry: HabitEntry | null;
  } | null>(null);
  const [journalNoteModal, setJournalNoteModal] = useState<{
    layer: 1 | 2;
    editingEntry: HabitEntry | null;
    defaultDateKey?: string;
  } | null>(null);
  const [timerDrawerOpen, setTimerDrawerOpen] = useState(false);
  const [activeTimer, setActiveTimer] = useState<ActiveTimerState | null>(() => loadActiveTimer());
  const hasOpenSheet = useHasOpenSheet();
  const lastRootBackRef = useRef<number>(0);

  const effectiveSidebarOpen = isDesktop ? desktopSidebarOpen : mobileSidebarOpen;
  const toggleSidebar = useCallback(() => {
    if (isDesktop) {
      setDesktopSidebarOpen((prev) => {
        const next = !prev;
        saveDesktopSidebarOpen(next);
        return next;
      });
    } else {
      setMobileSidebarOpen((prev) => !prev);
    }
  }, [isDesktop]);

  useEffect(() => {
    if (!isDesktop) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== 'b') return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (hasOpenSheet) return;
      event.preventDefault();
      toggleSidebar();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDesktop, hasOpenSheet, toggleSidebar]);

  const [syncStatus, setSyncStatus] = useState<SyncStatusInfo>({
    state: 'idle',
    message: '',
    lastSyncedAt: null,
  });
  const [syncConflict, setSyncConflict] = useState<SyncConflictError | null>(null);
  const [syncConflictBusy, setSyncConflictBusy] = useState(false);
  const syncConflictRef = useRef<SyncConflictError | null>(null);
  syncConflictRef.current = syncConflict;
  const [toast, setToast] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState(false);
  const toastHideTimerRef = useRef<number | null>(null);
  const toastUnmountTimerRef = useRef<number | null>(null);

  const todayKey = getEffectiveDateKey(new Date(nowMs), settings.dayRolloverHour);

  const t = useMemo(
    () => (key: TKey, params?: Record<string, string | number>) =>
      translate(settings.language, key, params),
    [settings.language],
  );

  const showToast = useCallback((msg: string) => {
    if (toastHideTimerRef.current !== null) {
      window.clearTimeout(toastHideTimerRef.current);
    }
    if (toastUnmountTimerRef.current !== null) {
      window.clearTimeout(toastUnmountTimerRef.current);
    }
    setToast(msg);
    window.requestAnimationFrame(() => {
      setToastVisible(true);
    });
    toastHideTimerRef.current = window.setTimeout(() => {
      toastHideTimerRef.current = null;
      setToastVisible(false);
      toastUnmountTimerRef.current = window.setTimeout(() => {
        toastUnmountTimerRef.current = null;
        setToast(null);
      }, 200);
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastHideTimerRef.current !== null) window.clearTimeout(toastHideTimerRef.current);
      if (toastUnmountTimerRef.current !== null) window.clearTimeout(toastUnmountTimerRef.current);
    };
  }, []);

  const upsertLocalHabits = useCallback((updated: Habit[]) => {
    if (updated.length === 0) return;
    setHabits((prev) => {
      const byId = new Map(updated.map((h) => [h.id, normalizeHabitRecord(h)]));
      const next = prev.map((h) => byId.get(h.id) ?? h);
      for (const h of updated) {
        if (!prev.some((p) => p.id === h.id)) {
          next.push(byId.get(h.id)!);
        }
      }
      return next;
    });
  }, []);

  const upsertLocalEntries = useCallback((updated: HabitEntry[]) => {
    if (updated.length === 0) return;
    setEntries((prev) => {
      const byId = new Map(updated.map((e) => [e.id, e]));
      const next = prev.map((e) => byId.get(e.id) ?? e);
      for (const e of updated) {
        if (!prev.some((p) => p.id === e.id)) {
          next.push(e);
        }
      }
      return next;
    });
  }, []);

  const reloadFromDb = useCallback(async () => {
    const [allHabits, allEntries, loadedSettings, lastSyncedAt] = await Promise.all([
      db.habits.toArray(),
      db.entries.toArray(),
      loadSettings(),
      getLastSyncedAt(),
    ]);
    const normalizedHabits = normalizeTasksWithEntries(
      allHabits.map(normalizeHabitRecord),
      allEntries,
      loadedSettings.dayRolloverHour,
    );
    setHabits(normalizedHabits);
    setEntries(normalizeMeasureEntriesWithHabits(allEntries, normalizedHabits));
    setSettings(loadedSettings);
    setSyncStatus((prev) => ({ ...prev, lastSyncedAt }));
  }, []);

  // Sync document language and title
  useEffect(() => {
    document.title = t('appTitle');
    document.documentElement.lang = settings.language;
  }, [settings.language, t]);

  const i18nContextValue = useMemo(
    () => ({ lang: settings.language, t }),
    [settings.language, t],
  );

  const prevActiveTabRef = useRef<NavTab>(activeTab);
  useEffect(() => {
    if (prevActiveTabRef.current !== activeTab) {
      prevActiveTabRef.current = activeTab;
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [activeTab]);

  useEffect(() => initLayoutDebugMonitor(), []);

  // Silently warm up lazy-loaded secondary sheet chunks during idle time after first paint
  // so opening any sheet is instantaneous with zero chunk fetch latency.
  useEffect(() => {
    if (!ready) return;
    const warm = () => {
      void import('@/components/HabitDetailSheet');
      void import('@/components/SettingsView');
      void import('@/components/CreateHabitSheet');
      void import('@/components/HabitFormModal');
      void import('@/components/StatsView');
      void import('@/components/ArchivedHabitsSheet');
      void import('@/components/measure/MeasureEntrySheet');
    };
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
    const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
    if (typeof ric === 'function') {
      const id = ric(warm, { timeout: 1500 });
      return () => cic?.(id);
    }
    const timer = window.setTimeout(warm, 800);
    return () => window.clearTimeout(timer);
  }, [ready]);

  useEffect(() => initPlatformBackListeners(), []);

  useEffect(() => {
    setRootBackHandler(() => {
      if (activeTab !== 'habits') {
        setActiveTab('habits');
        return;
      }
      const now = Date.now();
      if (now - lastRootBackRef.current < 2000) {
        exitAndroidApp();
        return;
      }
      lastRootBackRef.current = now;
      showToast(t('pressBackAgainToExit'));
    });
    return () => setRootBackHandler(null);
  }, [activeTab, showToast, t]);

  // Track OS dark/light preference live (Web matchMedia + Capacitor Android uiMode).
  useEffect(() => {
    return subscribeSystemTheme((prefersDark) => {
      setSystemPrefersDark(prefersDark);
    });
  }, []);

  const resolvedTheme = resolveTheme(settings.theme, systemPrefersDark);

  // Apply resolved theme to document, theme-color meta tag, and Android status/navigation bars.
  useEffect(() => {
    applyThemeToEnvironment(resolvedTheme, settings.theme);
  }, [resolvedTheme, settings.theme]);

  // Initial seed + load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loadedSettings = DEFAULT_SETTINGS;
      try {
        await ensureSeedData();
        const [allHabits, allEntries, nextSettings, lastSyncedAt] = await Promise.all([
          db.habits.toArray(),
          db.entries.toArray(),
          loadSettings(),
          getLastSyncedAt(),
        ]);
        if (cancelled) return;
        loadedSettings = nextSettings;
        const normalizedHabits = normalizeTasksWithEntries(
          allHabits.map(normalizeHabitRecord),
          allEntries,
          nextSettings.dayRolloverHour,
        );
        setHabits(normalizedHabits);
        setEntries(normalizeMeasureEntriesWithHabits(allEntries, normalizedHabits));
        setSettings(nextSettings);
        const effToday = getEffectiveDateKey(new Date(), nextSettings.dayRolloverHour);
        setSelectedDateKey(effToday);
        setCalendarSelectedDateKey(effToday);
        setTaskDefaultDueKey(effToday);
        setSyncStatus((prev) => ({ ...prev, lastSyncedAt }));
      } catch (err) {
        console.error('Initial local DB load failed:', err);
      } finally {
        if (!cancelled) {
          setReady(true);
        }
      }

      if (
        !cancelled &&
        loadedSettings.autoSync &&
        getEffectiveServerBaseUrl(loadedSettings.serverUrl) !== null
      ) {
        try {
          const res = await syncWithServer(loadedSettings, false);
          if (!cancelled) {
            await reloadFromDb();
            setSyncStatus({
              state: 'success',
              message: translate(loadedSettings.language, 'toastAutoSynced', {
                pulled: res.pulled,
              }),
              lastSyncedAt: res.syncedAt,
            });
          }
        } catch (err) {
          if (!cancelled && err instanceof SyncConflictError) {
            setSyncConflict(err);
          }
          // Otherwise silently stay offline when away from dorm LAN.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadFromDb]);

  // Android keeps the app alive in the background, so also auto-sync when it returns to the foreground.
  const lastLanResumeSyncMsRef = useRef(0);
  useEffect(() => {
    if (!ready) return;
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

  // Aligned 1-minute tick for >= 1 day Quit counters; 1s live clocks are isolated in leaf components
  // (FloatingLiveTimerPill, TimerDrawer clocks, and LiveQuitSubtitle in HabitCard).
  useEffect(() => {
    const activeQuitHabits = getActiveHabits(habits, 'habits').filter((h) => h.type === 'quit');
    if (activeQuitHabits.length === 0) return;

    const ONE_MINUTE_MS = 60_000;
    let timerId: number | null = null;
    let cancelled = false;

    const computeNextDelayMs = (currentNowMs: number): number | null => {
      let minDelay: number | null = null;
      for (const h of activeQuitHabits) {
        if (isHabitQuitPaused(h, currentNowMs) || !h.quitStartedAt) continue;
        const elapsedMs = getQuitElapsedMs(h, currentNowMs);
        const untilNextMin = ONE_MINUTE_MS - (elapsedMs % ONE_MINUTE_MS) + 25;
        minDelay = minDelay === null ? untilNextMin : Math.min(minDelay, untilNextMin);
      }
      return minDelay === null ? null : Math.max(1000, Math.min(ONE_MINUTE_MS + 100, minDelay));
    };

    const scheduleNext = () => {
      if (cancelled) return;
      const delay = computeNextDelayMs(Date.now());
      if (delay === null) return;
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        setNowMs(Date.now());
        scheduleNext();
      }, delay);
    };

    scheduleNext();

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible' || cancelled) return;
      if (timerId !== null) window.clearTimeout(timerId);
      setNowMs(Date.now());
      scheduleNext();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [habits]);

  // Keep todayKey in sync across dayRolloverHour boundaries even without active timers or Quit habits.
  useEffect(() => {
    let cancelled = false;
    let timerId: number | null = null;

    const scheduleRolloverTick = () => {
      if (cancelled) return;
      const now = new Date();
      const rolloverHour = Math.max(0, Math.min(23, Math.floor(settings.dayRolloverHour || 0)));
      const nextRollover = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        rolloverHour,
        0,
        0,
        50,
      );
      if (nextRollover.getTime() <= now.getTime()) {
        nextRollover.setDate(nextRollover.getDate() + 1);
      }
      const delayMs = Math.max(1000, nextRollover.getTime() - now.getTime());
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        setNowMs(Date.now());
        scheduleRolloverTick();
      }, delayMs);
    };

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible' || cancelled) return;
      setNowMs(Date.now());
      if (timerId !== null) window.clearTimeout(timerId);
      scheduleRolloverTick();
    };

    scheduleRolloverTick();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [settings.dayRolloverHour]);

  // Automatically finalize any scheduled quit resumes once their target timestamp is reached.
  const finalizingResumeIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!ready) return;
    const currentNowMs = Date.now();
    let nextResumeMs: number | null = null;
    const dueHabits = habits.filter((h) => {
      if (h.deletedAt || h.archived || h.type !== 'quit') return false;
      if (!h.quitPausedAt || !h.quitScheduledResumeAt) return false;
      const resumeMs = new Date(h.quitScheduledResumeAt).getTime();
      if (!Number.isFinite(resumeMs)) return false;
      if (currentNowMs >= resumeMs) {
        return !finalizingResumeIdsRef.current.has(h.id);
      }
      nextResumeMs = nextResumeMs === null ? resumeMs : Math.min(nextResumeMs, resumeMs);
      return false;
    });

    let timeoutId: number | null = null;
    if (dueHabits.length === 0) {
      if (nextResumeMs !== null) {
        const delayMs = Math.max(50, nextResumeMs - currentNowMs + 25);
        timeoutId = window.setTimeout(() => setNowMs(Date.now()), delayMs);
      }
      return () => {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
      };
    }

    dueHabits.forEach((h) => finalizingResumeIdsRef.current.add(h.id));
    (async () => {
      let changed = false;
      try {
        await db.transaction('rw', db.habits, db.entries, async () => {
          for (const candidate of dueHabits) {
            const fresh = await db.habits.get(candidate.id);
            if (!fresh || fresh.deletedAt || !fresh.quitPausedAt || !fresh.quitScheduledResumeAt) {
              continue;
            }
            const resumeMs = new Date(fresh.quitScheduledResumeAt).getTime();
            if (!Number.isFinite(resumeMs) || Date.now() < resumeMs) continue;

            const pauseStartMs = new Date(fresh.quitPausedAt).getTime();
            const addedPauseMs = Number.isFinite(pauseStartMs)
              ? Math.max(0, resumeMs - pauseStartMs)
              : 0;
            const nowIso = new Date().toISOString();
            const atDateKey = formatDateKey(new Date(resumeMs));
            const existingResume = await db.entries
              .where('habitId')
              .equals(fresh.id)
              .filter(
                (e) =>
                  !e.deletedAt &&
                  e.kind === 'resume' &&
                  e.occurredAt === fresh.quitScheduledResumeAt,
              )
              .first();

            if (!existingResume) {
              await db.entries.put({
                id: createId(),
                habitId: fresh.id,
                dateKey: atDateKey,
                kind: 'resume',
                value: 0,
                note: (fresh.quitScheduledResumeNote || '').trim(),
                occurredAt: fresh.quitScheduledResumeAt,
                updatedAt: nowIso,
                deletedAt: null,
              });
            }
            await db.habits.put({
              ...fresh,
              quitPausedAt: null,
              quitScheduledResumeAt: null,
              quitScheduledResumeNote: undefined,
              quitPausedMs: Math.max(0, fresh.quitPausedMs || 0) + addedPauseMs,
              updatedAt: nowIso,
            });
            changed = true;
          }
        });
        if (changed) {
          await reloadFromDb();
        }
      } finally {
        dueHabits.forEach((h) => finalizingResumeIdsRef.current.delete(h.id));
      }
    })();
    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [ready, habits, reloadFromDb]);

  const [notificationPermission, setNotificationPermission] =
    useState<AppNotificationPermission>('prompt');
  const [exactAlarmStatus, setExactAlarmStatus] =
    useState<ExactAlarmStatus>('not_applicable');

  const refreshNotificationPermission = useCallback(async () => {
    const [perm, exact] = await Promise.all([
      getNotificationPermissionStatus(),
      getExactAlarmStatus(),
    ]);
    setNotificationPermission(perm);
    setExactAlarmStatus(exact);
    return perm;
  }, []);

  useEffect(() => {
    void refreshNotificationPermission();
    const handleVis = () => {
      if (document.visibilityState === 'visible') {
        void refreshNotificationPermission();
      }
    };
    document.addEventListener('visibilitychange', handleVis);
    return () => document.removeEventListener('visibilitychange', handleVis);
  }, [refreshNotificationPermission]);

  useEffect(() => {
    if (settingsOpen) {
      void refreshNotificationPermission();
    }
  }, [settingsOpen, refreshNotificationPermission]);

  const activeReminderCount = useMemo(
    () => countActiveNotificationRules(habits),
    [habits],
  );

  // Keep real OS/browser notifications synced with habit reminders, quit milestones, and running countdowns.
  useEffect(() => {
    if (!ready) return;
    void syncNotifications({
      habits,
      activeTimer,
      notificationsEnabled: settings.notificationsEnabled !== false,
      lang: settings.language,
    }).then((res) => {
      setNotificationPermission(res.permission);
    });
  }, [
    ready,
    habits,
    activeTimer?.habitId,
    activeTimer?.mode,
    activeTimer?.startedAtMs,
    activeTimer?.targetSeconds,
    activeTimer?.accumulatedSeconds,
    settings.notificationsEnabled,
    settings.language,
    notificationPermission,
  ]);

  // Handle tapping a notification (open that habit) and foreground receipt (show subtle toast).
  const habitsRef = useRef<Habit[]>(habits);
  habitsRef.current = habits;
  useEffect(() => {
    return registerNotificationListeners({
      onTapHabit: ({ habitId }) => {
        if (!habitId) return;
        const target = habitsRef.current.find((h) => h.id === habitId && !h.deletedAt);
        if (!target) return;
        setActiveTab('habits');
        setDetailHabitId(target.id);
      },
      onForegroundReceive: ({ title, body }) => {
        showToast(body ? `${title} · ${body}` : title);
      },
    });
  }, [showToast]);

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
  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;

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

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    await saveSettings(next);
    if (patch.dayRolloverHour !== undefined) {
      setSelectedDateKey(getEffectiveDateKey(new Date(), next.dayRolloverHour));
    }
  };

  const handleToggleNotifications = async (enabled: boolean) => {
    let nextPerm = notificationPermission;
    if (enabled && nextPerm === 'prompt') {
      nextPerm = await requestNotificationPermission();
      setNotificationPermission(nextPerm);
    }
    await handleUpdateSettings({ notificationsEnabled: enabled });
    if (enabled && nextPerm === 'denied') {
      showToast(t('toastNotificationPermissionDenied'));
    }
  };

  const handleRequestNotificationPermission = async () => {
    const perm = await requestNotificationPermission();
    setNotificationPermission(perm);
    const exact = await getExactAlarmStatus();
    setExactAlarmStatus(exact);
    if (perm === 'granted') {
      await syncNotifications(
        {
          habits,
          activeTimer,
          notificationsEnabled: settings.notificationsEnabled !== false,
          lang: settings.language,
        },
        { force: true },
      );
    } else if (perm === 'denied') {
      showToast(t('toastNotificationPermissionDenied'));
    }
  };

  const handleOpenExactAlarmSettings = async () => {
    const status = await openExactAlarmSettings();
    setExactAlarmStatus(status);
  };

  const handleSendTestNotification = async () => {
    const res = await sendTestNotification(settings.language);
    setNotificationPermission(res.permission);
    if (res.ok) {
      showToast(t('toastNotificationTestSent'));
    } else {
      showToast(t('toastNotificationPermissionDenied'));
    }
  };

  const handleUpdateTimer = useCallback((next: ActiveTimerState | null) => {
    setActiveTimer(next);
    saveActiveTimer(next);
  }, []);

  const buildFreshTimerForHabit = useCallback((h: Habit, autoStart: boolean): ActiveTimerState => {
    const mode = h.timerDefaultMode || 'stopwatch';
    const fallbackCountdown = loadLastCountdownSeconds(15 * 60);
    const targetSeconds =
      h.timerDefaultCountdownSeconds ??
      (h.type === 'timer'
        ? Math.max(
            60,
            Math.round(
              isHoursUnit(h.unit)
                ? Math.max(1 / 60, h.target || 1) * 3600
                : Math.max(1, h.target) * 60,
            ),
          )
        : fallbackCountdown);
    if (mode === 'countdown') {
      saveLastCountdownSeconds(targetSeconds);
    }
    const now = Date.now();
    return {
      habitId: h.id,
      mode,
      targetSeconds,
      startedAtMs: autoStart ? now : null,
      accumulatedSeconds: 0,
      accumulatedMs: 0,
      laps: [],
      events: autoStart ? [{ id: createId(), kind: 'start', atMs: now }] : [],
    };
  }, []);

  const hasActiveTimerSession = useCallback(
    (timer: ActiveTimerState | null, currentMs: number): boolean => {
      if (!timer) return false;
      const elapsed = getTimerElapsedMs(timer, currentMs);
      if (timer.startedAtMs) return true;
      if (elapsed <= 0) return false;
      if (timer.mode === 'countdown' && elapsed >= Math.max(1000, timer.targetSeconds * 1000)) {
        return false;
      }
      return true;
    },
    [],
  );

  const requestStartTimerForHabit = useCallback(
    (h: Habit, autoStart: boolean) => {
      const activeNow = hasActiveTimerSession(activeTimer, Date.now());
      if (activeNow) {
        if (!autoStart && activeTimer?.habitId === h.id) {
          setTimerDrawerOpen(true);
          return;
        }
        setPendingTimerRequest({ habit: h, autoStart });
        return;
      }
      handleUpdateTimer(buildFreshTimerForHabit(h, autoStart));
      setTimerDrawerOpen(true);
    },
    [activeTimer, buildFreshTimerForHabit, handleUpdateTimer, hasActiveTimerSession],
  );

  // Auto-finish countdown cleanly when sheet is closed so floating pill hides automatically.
  useEffect(() => {
    if (timerDrawerOpen || !activeTimer || activeTimer.mode !== 'countdown' || !activeTimer.startedAtMs) {
      return;
    }
    const targetMs = Math.max(1000, activeTimer.targetSeconds * 1000);
    const elapsed = getTimerElapsedMs(activeTimer, Date.now());
    const finish = () => {
      handleUpdateTimer({
        ...activeTimer,
        startedAtMs: null,
        accumulatedSeconds: activeTimer.targetSeconds,
        accumulatedMs: targetMs,
        events: [
          ...(activeTimer.events ?? []),
          { id: createId(), kind: 'pause', atMs: Date.now() },
        ],
      });
    };
    if (elapsed >= targetMs) {
      finish();
      return;
    }
    const timeoutId = window.setTimeout(finish, Math.max(0, targetMs - elapsed));
    return () => window.clearTimeout(timeoutId);
  }, [timerDrawerOpen, activeTimer, handleUpdateTimer]);

  const handleManualSync = async (
    forceFull = false,
    options?: { ignoreConflict?: boolean },
  ) => {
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
    await changeServerSyncPin(settingsRef.current, currentPin, newPin);
    await handleUpdateSettings({ syncPin: newPin.trim() });
    showToast(t('omvPinUpdatedToast'));
  };

  const handleCreateCustomList = async (name: string): Promise<HabitList> => {
    const created: HabitList = { id: createId(), name: name.trim() };
    await handleUpdateSettings({
      customLists: [...(settings.customLists || []), created],
    });
    return created;
  };

  const nonTaskHabits = useMemo(
    () => habits.filter((h) => !h.deletedAt && h.type !== 'task'),
    [habits],
  );

  const handleOpenExistingHabit = useCallback((habit: Habit) => {
    setFormOpen(false);
    setEditingHabit(null);
    setFormInitial(null);
    setReturnToDetailId(null);
    setNewHabitOpen(false);
    setStatsOpen(false);
    setSettingsOpen(false);
    setActiveTab('habits');
    setDetailHabitId(habit.id);
  }, []);

  const handleSaveHabit = async (values: HabitDraft, existingId?: string): Promise<boolean> => {
    const duplicate = findDuplicateHabit(habits, values.name, existingId);
    if (duplicate) {
      showToast(t('duplicateHabitToast', { name: duplicate.name }));
      return false;
    }
    if (values.type === 'journal') {
      const existingJournal = findExistingJournalHabit(habits, existingId);
      if (existingJournal) {
        showToast(
          existingJournal.archived
            ? t('singleJournalArchivedError')
            : t('singleJournalActiveError'),
        );
        return false;
      }
    }

    const nowIso = new Date().toISOString();
    if (existingId) {
      const existing = habits.find((h) => h.id === existingId);
      if (!existing) return false;
      const quitFields = resolveQuitHabitSaveFields(values, existing, nowIso);
      const updated: Habit = {
        ...existing,
        ...values,
        ...quitFields,
        moodFactors:
          values.type === 'mood'
            ? values.moodFactors ?? existing.moodFactors
            : existing.moodFactors,
        updatedAt: nowIso,
      };
      await db.habits.put(updated);
      showToast(t('toastUpdated', { name: values.name }));
    } else {
      const maxOrder = habits.reduce((m, h) => Math.max(m, h.sortOrder), -1);
      const quitFields = resolveQuitHabitSaveFields(values, null, nowIso);
      const created: Habit = {
        id: createId(),
        name: values.name,
        type: values.type,
        section: quitFields.section,
        target: values.target,
        unit: values.unit,
        unitPlural: values.unitPlural,
        weeklyDays: values.weeklyDays,
        dayScheduleMode: values.dayScheduleMode ?? 'everyDay',
        daysPerWeek: values.daysPerWeek,
        goalType: normalizeHabitGoalType(values.goalType),
        goalPeriod: values.goalPeriod ?? 'day',
        customPeriodDays: values.customPeriodDays,
        description: values.description ?? '',
        listId: values.listId ?? 'default',
        stepAmount: values.stepAmount ?? 1,
        timerDefaultMode: values.timerDefaultMode ?? 'stopwatch',
        timerDefaultCountdownSeconds: values.timerDefaultCountdownSeconds ?? 900,
        reminders: values.reminders ?? [],
        quitStartedAt: quitFields.quitStartedAt,
        quitMilestonesEnabled: quitFields.quitMilestonesEnabled,
        quitMilestones: quitFields.quitMilestones,
        weightGoalEnabled: values.type === 'weight' ? Boolean(values.weightGoalEnabled) : undefined,
        weightGoalKg:
          values.type === 'weight'
            ? values.weightGoalEnabled
              ? values.weightGoalKg ?? null
              : null
            : undefined,
        moodFactors: values.type === 'mood' ? values.moodFactors : undefined,
        healthAutoSource:
          values.type === 'count' || values.type === 'timer'
            ? values.healthAutoSource
            : undefined,
        sortOrder: maxOrder + 1,
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };
      await db.habits.put(created);
      showToast(t('toastAdded', { name: values.name }));
    }
    await reloadFromDb();
    const linkedToHealth =
      Boolean(values.healthAutoSource) && values.healthAutoSource !== 'none';
    if (
      linkedToHealth &&
      settingsRef.current.integrationStates?.healthConnect?.status === 'connected'
    ) {
      void syncHealthConnectNow({ days: 14, silent: true });
    }
    const hasEnabledReminder = Boolean(values.reminders?.some((r) => r.enabled));
    if (
      hasEnabledReminder &&
      settings.notificationsEnabled !== false &&
      notificationPermission === 'prompt'
    ) {
      void requestNotificationPermission().then((perm) => setNotificationPermission(perm));
    }
    return true;
  };

  const handleSaveTask = async (payload: TaskSavePayload, existingId?: string) => {
    const nowIso = new Date().toISOString();
    const cleanName = payload.name.trim();
    if (!cleanName) return;
    const cleanPriority = normalizeTaskPriority(payload.priority);
    const cleanRecurrence = payload.dueDateKey
      ? normalizeTaskRecurrence(payload.taskRecurrence)
      : 'none';
    const cleanNote = normalizeTaskNote(payload.note).trim();

    if (existingId) {
      const existing = habits.find((h) => h.id === existingId);
      if (!existing) return;
      await db.habits.put({
        ...existing,
        name: cleanName,
        dueDateKey: payload.dueDateKey,
        priority: cleanPriority,
        taskRecurrence: cleanRecurrence,
        note: cleanNote,
        updatedAt: nowIso,
      });
      showToast(t('toastUpdated', { name: cleanName }));
    } else {
      const maxOrder = habits.reduce((m, h) => Math.max(m, h.sortOrder), -1);
      await db.habits.put({
        id: createId(),
        name: cleanName,
        type: 'task',
        section: 'other',
        target: 1,
        unit: 'task',
        weeklyDays: [0, 1, 2, 3, 4, 5, 6],
        quitStartedAt: null,
        dueDateKey: payload.dueDateKey,
        priority: cleanPriority,
        taskRecurrence: cleanRecurrence,
        note: cleanNote,
        completedAt: null,
        completedDateKey: null,
        sortOrder: maxOrder + 1,
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      });
      showToast(t('toastAdded', { name: cleanName }));
    }
    await reloadFromDb();
  };

  const handleQuickAddTask = async (
    rawName: string,
    dueDateKey: string | null,
    priority: TaskPriority = 'none',
  ) => {
    const cleanName = rawName.trim();
    if (!cleanName) return;
    const nowIso = new Date().toISOString();
    const maxOrder = habits.reduce((m, h) => Math.max(m, h.sortOrder), -1);
    await db.habits.put({
      id: createId(),
      name: cleanName,
      type: 'task',
      section: 'other',
      target: 1,
      unit: 'task',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      quitStartedAt: null,
      dueDateKey,
      priority: normalizeTaskPriority(priority),
      note: '',
      completedAt: null,
      completedDateKey: null,
      sortOrder: maxOrder + 1,
      archived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    });
    await reloadFromDb();
  };

  const handleToggleTask = async (task: Habit, dateKey = selectedDateKey) => {
    const now = new Date();
    const nowIso = now.toISOString();
    const effectiveCompletedDateKey = getEffectiveDateKey(now, settings.dayRolloverHour);
    const progressEntries = entries.filter(
      (e) => !e.deletedAt && e.habitId === task.id && e.kind === 'progress',
    );
    const done = progressEntries.reduce((s, e) => s + e.value, 0) >= 1;

    const recurrence = task.dueDateKey ? normalizeTaskRecurrence(task.taskRecurrence) : 'none';
    const nextDueDateKey =
      !done && recurrence !== 'none'
        ? computeNextTaskDueDate(task.dueDateKey, recurrence, effectiveCompletedDateKey)
        : null;

    await db.transaction('rw', db.habits, db.entries, async () => {
      if (done) {
        if (progressEntries.length > 0) {
          await db.entries.bulkPut(
            progressEntries.map((e) => ({ ...e, deletedAt: nowIso, updatedAt: nowIso })),
          );
        }
        await db.habits.put({
          ...task,
          completedAt: null,
          completedDateKey: null,
          updatedAt: nowIso,
        });
      } else {
        await db.entries.put({
          id: createId(),
          habitId: task.id,
          dateKey: dateKey || effectiveCompletedDateKey,
          kind: 'progress',
          value: 1,
          note: '',
          occurredAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
        });
        await db.habits.put({
          ...task,
          completedAt: nowIso,
          completedDateKey: effectiveCompletedDateKey,
          updatedAt: nowIso,
        });
        if (nextDueDateKey) {
          const maxOrder = habits.reduce((m, h) => Math.max(m, h.sortOrder), -1);
          await db.habits.put({
            id: createId(),
            name: task.name,
            type: 'task',
            section: 'other',
            target: 1,
            unit: 'task',
            weeklyDays: [0, 1, 2, 3, 4, 5, 6],
            quitStartedAt: null,
            dueDateKey: nextDueDateKey,
            priority: normalizeTaskPriority(task.priority),
            taskRecurrence: recurrence,
            note: normalizeTaskNote(task.note),
            completedAt: null,
            completedDateKey: null,
            sortOrder: maxOrder + 1,
            archived: false,
            createdAt: nowIso,
            updatedAt: nowIso,
            deletedAt: null,
          });
        }
      }
    });
    await reloadFromDb();
    if (nextDueDateKey) {
      showToast(
        t('toastTaskNextScheduled', {
          date: formatTaskShortDayMonth(nextDueDateKey, settings.language),
        }),
      );
    }
  };

  const handleDeleteCompletedTasks = async (taskIds: string[]) => {
    if (taskIds.length === 0) return;
    const idSet = new Set(taskIds);
    const nowIso = new Date().toISOString();
    const updates = habits
      .filter((h) => idSet.has(h.id) && !h.deletedAt && h.type === 'task')
      .map((h) => ({ ...h, deletedAt: nowIso, updatedAt: nowIso }));
    if (updates.length === 0) return;
    await db.habits.bulkPut(updates);
    upsertLocalHabits(updates);
  };

  const handleArchiveHabit = async (habit: Habit) => {
    const nowIso = new Date().toISOString();
    const updated = { ...habit, archived: true, updatedAt: nowIso };
    await db.habits.put(updated);
    upsertLocalHabits([updated]);
    if (activeTimer?.habitId === habit.id) {
      handleUpdateTimer({ ...activeTimer, habitId: '' });
    }
    showToast(t('toastArchived', { name: habit.name }));
  };

  const handleDeleteHabit = async (habit: Habit) => {
    const nowIso = new Date().toISOString();
    const updated = { ...habit, deletedAt: nowIso, updatedAt: nowIso };
    await db.habits.put(updated);
    upsertLocalHabits([updated]);
    if (activeTimer?.habitId === habit.id) {
      handleUpdateTimer({ ...activeTimer, habitId: '' });
    }
    showToast(t('toastDeleted', { name: habit.name }));
  };

  const handleRestoreHabit = async (habit: Habit): Promise<boolean> => {
    const activeHabitsList = getActiveHabits(habits).filter((h) => h.id !== habit.id);
    const activeConflict = findDuplicateHabit(activeHabitsList, habit.name);
    if (activeConflict) {
      showToast(t('restoreDuplicateBlockedToast', { name: activeConflict.name }));
      return false;
    }
    if (habit.type === 'journal' && findExistingJournalHabit(activeHabitsList)) {
      showToast(t('restoreJournalBlockedToast'));
      return false;
    }
    const nowIso = new Date().toISOString();
    const updated = { ...habit, archived: false, updatedAt: nowIso };
    await db.habits.put(updated);
    upsertLocalHabits([updated]);
    showToast(t('toastRestoredHabit', { name: habit.name }));
    return true;
  };

  const addProgressEntry = async (
    habit: Habit,
    dateKey: string,
    value: number,
    note = '',
    opts?: { occurredAt?: string; hasTime?: boolean },
  ) => {
    const nowIso = new Date().toISOString();
    const entry: HabitEntry = {
      id: createId(),
      habitId: habit.id,
      dateKey,
      kind: 'progress',
      value,
      note,
      hasTime: opts?.hasTime,
      occurredAt: opts?.occurredAt ?? nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    await db.entries.put(entry);
    upsertLocalEntries([entry]);
  };

  const toggleDayProgress = async (habit: Habit, dateKey: string) => {
    if (
      habit.type === 'quit' ||
      habit.type === 'mood' ||
      habit.type === 'weight' ||
      habit.type === 'task' ||
      habit.type === 'journal'
    ) {
      return;
    }
    const nowIso = new Date().toISOString();
    const dayEntries = entries.filter(
      (e) => !e.deletedAt && e.habitId === habit.id && e.dateKey === dateKey && e.kind === 'progress',
    );
    const currentTotal = dayEntries.reduce((s, e) => s + e.value, 0);
    const stepAmt = getHabitStepAmount(habit);
    const isHoursHabit = isHoursUnit(habit.unit);
    const effectiveTarget = habit.target > 0 ? habit.target : 1;

    if (
      habit.type === 'count' &&
      habit.target <= 1 &&
      (stepAmt === 1 || (isHoursHabit && habit.target < 1 && (habit.stepAmount ?? 1) <= 1)) &&
      (habit.goalType || 'positive') === 'positive' &&
      (habit.goalPeriod || 'day') === 'day'
    ) {
      if (isHoursHabit && habit.target > 0 && habit.target < 1 && stepAmt < habit.target - 1e-6) {
        await addProgressEntry(habit, dateKey, stepAmt);
        return;
      }
      if (currentTotal >= effectiveTarget - 1e-6) {
        const deleted = dayEntries.map((e) => ({ ...e, deletedAt: nowIso, updatedAt: nowIso }));
        await db.entries.bulkPut(deleted);
        upsertLocalEntries(deleted);
      } else {
        await addProgressEntry(habit, dateKey, habit.target > 0 ? habit.target : 1);
      }
      return;
    }

    if (habit.type === 'count') {
      await addProgressEntry(habit, dateKey, stepAmt);
      return;
    }

    if (currentTotal >= effectiveTarget - 1e-6 && (stepAmt === 1 || (isHoursHabit && (habit.stepAmount ?? 1) <= 1))) {
      const deleted = dayEntries.map((e) => ({ ...e, deletedAt: nowIso, updatedAt: nowIso }));
      await db.entries.bulkPut(deleted);
      upsertLocalEntries(deleted);
    } else {
      const addVal =
        (habit.stepAmount ?? 1) > 1
          ? stepAmt
          : isHoursHabit
            ? Math.min(0.5, effectiveTarget)
            : Math.min(30, effectiveTarget);
      await addProgressEntry(habit, dateKey, addVal);
    }
  };

  const handleQuickAction = async (habit: Habit) => {
    if (habit.type === 'quit') {
      if (selectedDateKey !== todayKey) {
        showToast(t('quitResetTodayOnly'));
        return;
      }
      setQuitResetHabitId(habit.id);
      return;
    }

    if (selectedDateKey > todayKey) {
      showToast(t('cannotLogFuture'));
      return;
    }

    if (habit.type === 'count') {
      await toggleDayProgress(habit, selectedDateKey);
      return;
    }
    if (habit.type === 'journal') {
      setJournalNoteModal({
        layer: 1,
        editingEntry: null,
        defaultDateKey: selectedDateKey,
      });
      return;
    }
    if (habit.type === 'timer') {
      if (activeTimer?.startedAtMs && activeTimer.habitId === habit.id && selectedDateKey === todayKey) {
        setTimerDrawerOpen(true);
        return;
      }
      setTimerQuickHabitId(habit.id);
      return;
    }
    if (habit.type === 'mood') {
      setMoodEntryModal({ habitId: habit.id, layer: 1, editingEntry: null });
      return;
    }
    if (habit.type === 'weight') {
      setWeightEntryModal({ habitId: habit.id, layer: 1, editingEntry: null });
    }
  };

  const handleSaveWeightEntry = async (habit: Habit, payload: MeasureEntrySavePayload) => {
    if (payload.existingEntry) {
      const updated = updateWeightEntry(payload.existingEntry, {
        value: payload.value,
        timestamp: payload.timestamp,
        dayRolloverHour: settings.dayRolloverHour,
        note: payload.note,
      });
      await db.entries.put(updated);
    } else {
      const created = createWeightEntry({
        id: createId(),
        habitId: habit.id,
        value: payload.value,
        timestamp: payload.timestamp,
        dayRolloverHour: settings.dayRolloverHour,
        note: payload.note,
      });
      await db.entries.put(created);
    }
    await reloadFromDb();
  };

  const handleSaveMoodEntry = async (habit: Habit, payload: MeasureEntrySavePayload) => {
    if (payload.existingEntry) {
      const updated = updateMoodEntry(payload.existingEntry, {
        value: payload.value,
        factorIds: payload.factorIds ?? [],
        timestamp: payload.timestamp,
        dayRolloverHour: settings.dayRolloverHour,
        note: payload.note,
      });
      await db.entries.put(updated);
    } else {
      const created = createMoodEntry({
        id: createId(),
        habitId: habit.id,
        value: payload.value,
        factorIds: payload.factorIds ?? [],
        timestamp: payload.timestamp,
        dayRolloverHour: settings.dayRolloverHour,
        note: payload.note,
      });
      await db.entries.put(created);
    }
    await reloadFromDb();
  };

  const handleDeleteMeasureEntry = async (entry: HabitEntry) => {
    await db.entries.put(deleteWeightEntry(entry));
    await reloadFromDb();
  };

  const handleDeleteAllMeasureEntries = async (habit: Habit) => {
    const updates = deleteAllMeasureEntriesForHabit(entries, habit.id);
    if (updates.length > 0) {
      await db.entries.bulkPut(updates);
      await reloadFromDb();
    }
  };

  const handleExportWeightCsv = (habit: Habit, weightEntries: HabitEntry[]) => {
    const csv = buildWeightCsv(weightEntries, {
      unit: habit.unit || 'kg',
      lang: settings.language,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weight-${formatDateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportMoodCsv = (habit: Habit, moodEntries: HabitEntry[]) => {
    const csv = buildMoodCsv(moodEntries, habit, {
      lang: settings.language,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mood-${formatDateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddMoodFactor = async (
    habit: Habit,
    rawLabel: string,
  ): Promise<AddMoodFactorResult> => {
    const latestHabit = habits.find((h) => h.id === habit.id) || habit;
    const res = addCustomMoodFactor(latestHabit.moodFactors, rawLabel);
    if (!res.ok) return res;
    const nowIso = new Date().toISOString();
    await db.habits.put({
      ...latestHabit,
      moodFactors: res.nextMoodFactors,
      updatedAt: nowIso,
    });
    await reloadFromDb();
    return res;
  };

  const subtractProgressFromDay = async (habit: Habit, dateKey: string, amount: number) => {
    let remaining = Math.max(0, amount);
    if (remaining <= 0) return;
    const nowIso = new Date().toISOString();
    const dayProgress = entries
      .filter(
        (e) =>
          !e.deletedAt &&
          e.habitId === habit.id &&
          e.dateKey === dateKey &&
          e.kind === 'progress',
      )
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

    const updates: HabitEntry[] = [];
    for (const entry of dayProgress) {
      if (remaining <= 0) break;
      if (entry.value <= remaining) {
        updates.push({ ...entry, deletedAt: nowIso, updatedAt: nowIso });
        remaining -= entry.value;
      } else {
        updates.push({
          ...entry,
          value: entry.value - remaining,
          updatedAt: nowIso,
        });
        remaining = 0;
      }
    }
    if (updates.length > 0) {
      await db.entries.bulkPut(updates);
      await reloadFromDb();
    }
  };

  const handleAdjustDayProgress = async (habit: Habit, dateKey: string, delta: number) => {
    if (habit.type === 'journal' || dateKey > todayKey || delta === 0) return;
    if (delta > 0) {
      await addProgressEntry(habit, dateKey, delta);
    } else {
      await subtractProgressFromDay(habit, dateKey, Math.abs(delta));
    }
  };

  const handleSetDayTotal = async (
    habit: Habit,
    dateKey: string,
    newTotal: number,
    note = '',
  ) => {
    if (habit.type === 'journal' || dateKey > todayKey) return;
    const safeTarget = Math.max(0, newTotal);
    const currentTotal = entries
      .filter(
        (e) =>
          !e.deletedAt &&
          e.habitId === habit.id &&
          e.dateKey === dateKey &&
          e.kind === 'progress',
      )
      .reduce((s, e) => s + e.value, 0);

    if (safeTarget > currentTotal) {
      await addProgressEntry(habit, dateKey, safeTarget - currentTotal, note);
    } else if (safeTarget < currentTotal) {
      await subtractProgressFromDay(habit, dateKey, currentTotal - safeTarget);
      if (note.trim()) {
        await handleAddNote(habit.id, dateKey, note.trim());
      }
    } else if (note.trim()) {
      await handleAddNote(habit.id, dateKey, note.trim());
    }
  };

  const handleUpdateEntry = async (entryId: string, value: number, note: string) => {
    const existing = entries.find((e) => e.id === entryId);
    if (!existing) return;
    const now = new Date();
    const nowIso = now.toISOString();
    if (existing.kind === 'note') {
      if (existing.habitId === JOURNAL_FREE_NOTE_HABIT_ID) {
        await db.entries.put(updateFreeNote(existing, note, now));
      } else {
        const trimmed = note.trim();
        await db.entries.put(
          trimmed
            ? { ...existing, value: 0, note: trimmed, updatedAt: nowIso }
            : { ...existing, note: '', updatedAt: nowIso, deletedAt: nowIso },
        );
      }
      await reloadFromDb();
      return;
    }
    const syncedMeasureFields =
      existing.kind === 'measure'
        ? (() => {
            const iso = resolveEntryTimestampIso(existing) || nowIso;
            return { timestamp: iso, occurredAt: iso };
          })()
        : {};
    await db.entries.put({
      ...existing,
      ...syncedMeasureFields,
      value,
      note,
      updatedAt: nowIso,
    });
    await reloadFromDb();
  };

  const handleConfirmQuitReset = async (habit: Habit, elapsedSeconds: number, note: string) => {
    const nowIso = new Date().toISOString();
    const resetEntry: HabitEntry = {
      id: createId(),
      habitId: habit.id,
      dateKey: todayKey,
      kind: 'reset',
      value: elapsedSeconds,
      note,
      previousQuitStart: habit.quitStartedAt,
      occurredAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    await db.transaction('rw', db.habits, db.entries, async () => {
      await db.entries.put(resetEntry);
      await db.habits.put({
        ...habit,
        quitStartedAt: nowIso,
        quitPausedAt: null,
        quitPausedMs: 0,
        quitScheduledResumeAt: null,
        quitScheduledResumeNote: undefined,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastResetQuit', { name: habit.name }));
  };

  const handleQuitResetAt = async (habit: Habit, atIso: string, note: string) => {
    const nowIso = new Date().toISOString();
    const atMs = new Date(atIso).getTime();
    const safeAtMs = Number.isFinite(atMs) ? atMs : Date.now();
    const safeAtIso = new Date(safeAtMs).toISOString();
    const atDateKey = formatDateKey(new Date(safeAtMs));
    const elapsedSeconds = Math.floor(getQuitElapsedMs(habit, safeAtMs) / 1000);

    await db.transaction('rw', db.habits, db.entries, async () => {
      if (habit.quitStartedAt) {
        await db.entries.put({
          id: createId(),
          habitId: habit.id,
          dateKey: atDateKey,
          kind: 'reset',
          value: elapsedSeconds,
          note: note.trim(),
          previousQuitStart: habit.quitStartedAt,
          occurredAt: safeAtIso,
          updatedAt: nowIso,
          deletedAt: null,
        });
      } else if (note.trim()) {
        await db.entries.put({
          id: createId(),
          habitId: habit.id,
          dateKey: atDateKey,
          kind: 'note',
          value: 0,
          note: note.trim(),
          occurredAt: safeAtIso,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }
      await db.habits.put({
        ...habit,
        quitStartedAt: safeAtIso,
        quitPausedAt: null,
        quitPausedMs: 0,
        quitScheduledResumeAt: null,
        quitScheduledResumeNote: undefined,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastResetQuit', { name: habit.name }));
  };

  const handleQuitPauseAt = async (habit: Habit, atIso: string, note: string) => {
    const nowIso = new Date().toISOString();
    const atMs = new Date(atIso).getTime();
    const safeAtMs = Number.isFinite(atMs) ? atMs : Date.now();
    const safeAtIso = new Date(safeAtMs).toISOString();
    const atDateKey = formatDateKey(new Date(safeAtMs));
    const elapsedSeconds = Math.floor(getQuitElapsedMs(habit, safeAtMs) / 1000);

    await db.transaction('rw', db.habits, db.entries, async () => {
      await db.entries.put({
        id: createId(),
        habitId: habit.id,
        dateKey: atDateKey,
        kind: 'pause',
        value: elapsedSeconds,
        note: note.trim(),
        occurredAt: safeAtIso,
        updatedAt: nowIso,
        deletedAt: null,
      });
      await db.habits.put({
        ...habit,
        quitPausedAt: safeAtIso,
        quitScheduledResumeAt: null,
        quitScheduledResumeNote: undefined,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastPausedQuit', { name: habit.name }));
  };

  const handleQuitResumeAt = async (habit: Habit, atIso: string, note: string) => {
    const nowMsVal = Date.now();
    const nowIso = new Date(nowMsVal).toISOString();
    const atMs = new Date(atIso).getTime();
    const safeAtMs = Number.isFinite(atMs) ? atMs : nowMsVal;
    const safeAtIso = new Date(safeAtMs).toISOString();
    const trimmedNote = note.trim();

    if (safeAtMs > nowMsVal) {
      await db.habits.put({
        ...habit,
        quitScheduledResumeAt: safeAtIso,
        quitScheduledResumeNote: trimmedNote || undefined,
        updatedAt: nowIso,
      });
      await reloadFromDb();
      showToast(
        t('toastScheduledResumeQuit', {
          name: habit.name,
          time: formatQuitSinceTimestamp(safeAtIso, settings.language),
        }),
      );
      return;
    }

    const atDateKey = formatDateKey(new Date(safeAtMs));
    const pauseStartMs = habit.quitPausedAt ? new Date(habit.quitPausedAt).getTime() : safeAtMs;
    const addedPauseMs = Number.isFinite(pauseStartMs) ? Math.max(0, safeAtMs - pauseStartMs) : 0;

    await db.transaction('rw', db.habits, db.entries, async () => {
      await db.entries.put({
        id: createId(),
        habitId: habit.id,
        dateKey: atDateKey,
        kind: 'resume',
        value: 0,
        note: trimmedNote,
        occurredAt: safeAtIso,
        updatedAt: nowIso,
        deletedAt: null,
      });
      await db.habits.put({
        ...habit,
        quitPausedAt: null,
        quitScheduledResumeAt: null,
        quitScheduledResumeNote: undefined,
        quitPausedMs: Math.max(0, habit.quitPausedMs || 0) + addedPauseMs,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastResumedQuit', { name: habit.name }));
  };

  const handleCancelScheduledQuitResume = async (habit: Habit) => {
    const nowIso = new Date().toISOString();
    await db.habits.put({
      ...habit,
      quitScheduledResumeAt: null,
      quitScheduledResumeNote: undefined,
      updatedAt: nowIso,
    });
    await reloadFromDb();
    showToast(t('toastCancelledScheduledResume', { name: habit.name }));
  };

  const handleUpdateQuitStart = async (
    habit: Habit,
    newIso: string,
    afterPolicy: 'delete' | 'keep' = 'keep',
  ) => {
    const nowIso = new Date().toISOString();
    const oldIso = habit.quitStartedAt;
    const newMsRaw = new Date(newIso).getTime();
    const safeNewMs = Number.isFinite(newMsRaw) ? newMsRaw : Date.now();
    const safeNewIso = new Date(safeNewMs).toISOString();
    const newDateKey = formatDateKey(new Date(safeNewIso));

    const matchingReset = oldIso
      ? entries.find(
          (e) =>
            !e.deletedAt &&
            e.habitId === habit.id &&
            e.kind === 'reset' &&
            e.occurredAt === oldIso,
        )
      : undefined;

    const laterQuitEntries = entries.filter((e) => {
      if (e.deletedAt || e.habitId !== habit.id) return false;
      if (e.kind !== 'reset' && e.kind !== 'pause' && e.kind !== 'resume') return false;
      if (matchingReset && e.id === matchingReset.id) return false;
      const tMs = new Date(e.occurredAt).getTime();
      return Number.isFinite(tMs) && tMs > safeNewMs;
    });

    const earlierResets = entries
      .filter((e) => {
        if (e.deletedAt || e.habitId !== habit.id || e.kind !== 'reset') return false;
        if (matchingReset && e.id === matchingReset.id) return false;
        const tMs = new Date(e.occurredAt).getTime();
        return Number.isFinite(tMs) && tMs <= safeNewMs;
      })
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

    const pauseMs = habit.quitPausedAt ? new Date(habit.quitPausedAt).getTime() : NaN;
    const invalidPause = Number.isFinite(pauseMs) && pauseMs < safeNewMs;

    await db.transaction('rw', db.habits, db.entries, async () => {
      if (afterPolicy === 'delete' && laterQuitEntries.length > 0) {
        for (const entry of laterQuitEntries) {
          await db.entries.put({
            ...entry,
            deletedAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      if (matchingReset) {
        if (afterPolicy === 'delete') {
          const latestEarlierReset = earlierResets[0];
          const prevStartIso =
            latestEarlierReset?.occurredAt ||
            (matchingReset.previousQuitStart &&
            new Date(matchingReset.previousQuitStart).getTime() < safeNewMs
              ? matchingReset.previousQuitStart
              : null);

          if (!prevStartIso) {
            await db.entries.put({
              ...matchingReset,
              deletedAt: nowIso,
              updatedAt: nowIso,
            });
          } else {
            const prevMs = new Date(prevStartIso).getTime();
            const nextVal = Number.isFinite(prevMs)
              ? Math.max(0, Math.floor((safeNewMs - prevMs) / 1000))
              : matchingReset.value;
            await db.entries.put({
              ...matchingReset,
              dateKey: newDateKey,
              occurredAt: safeNewIso,
              previousQuitStart: prevStartIso,
              value: nextVal,
              updatedAt: nowIso,
            });
          }
        } else {
          await db.entries.put({
            ...matchingReset,
            dateKey: newDateKey,
            occurredAt: safeNewIso,
            updatedAt: nowIso,
          });
        }
      }

      const clearPauseForDelete =
        afterPolicy === 'delete' &&
        (laterQuitEntries.some((e) => e.kind === 'pause' || e.kind === 'resume') ||
          (Number.isFinite(pauseMs) && pauseMs > safeNewMs));

      await db.habits.put({
        ...habit,
        quitStartedAt: safeNewIso,
        quitPausedAt: invalidPause || clearPauseForDelete ? null : habit.quitPausedAt,
        quitPausedMs: invalidPause || clearPauseForDelete ? 0 : habit.quitPausedMs,
        quitScheduledResumeAt:
          invalidPause || clearPauseForDelete ? null : habit.quitScheduledResumeAt,
        quitScheduledResumeNote:
          invalidPause || clearPauseForDelete ? undefined : habit.quitScheduledResumeNote,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastUpdated', { name: habit.name }));
  };

  const handleDeleteQuitStart = async (habit: Habit) => {
    const nowIso = new Date().toISOString();
    const oldIso = habit.quitStartedAt;
    const matchingReset = oldIso
      ? entries.find(
          (e) =>
            !e.deletedAt &&
            e.habitId === habit.id &&
            e.kind === 'reset' &&
            e.occurredAt === oldIso,
        )
      : undefined;

    await db.transaction('rw', db.habits, db.entries, async () => {
      if (matchingReset) {
        await db.entries.put({
          ...matchingReset,
          deletedAt: nowIso,
          updatedAt: nowIso,
        });
      }
      await db.habits.put({
        ...habit,
        quitStartedAt: null,
        quitPausedAt: null,
        quitPausedMs: 0,
        quitScheduledResumeAt: null,
        quitScheduledResumeNote: undefined,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastUpdated', { name: habit.name }));
  };

  const handleAddNote = async (habitId: string, dateKey: string, note: string) => {
    const trimmed = note.trim();
    if (!trimmed) return;
    const targetHabit = habits.find((h) => h.id === habitId);
    if (habitId === JOURNAL_FREE_NOTE_HABIT_ID || targetHabit?.type === 'journal') {
      const entry = createFreeNote({
        id: createId(),
        note: trimmed,
        dateKey,
        dayRolloverHour: settings.dayRolloverHour,
      });
      await db.entries.put(entry);
      upsertLocalEntries([entry]);
      showToast(t('toastSavedNote'));
      return;
    }
    const nowIso = new Date().toISOString();
    const entry: HabitEntry = {
      id: createId(),
      habitId,
      dateKey,
      kind: 'note',
      value: 0,
      note: trimmed,
      occurredAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    await db.entries.put(entry);
    upsertLocalEntries([entry]);
    showToast(t('toastSavedNote'));
  };

  const handleDeleteEntry = async (entryId: string) => {
    const existing = entries.find((e) => e.id === entryId);
    if (!existing) return;
    const nowIso = new Date().toISOString();
    const deleted = { ...existing, deletedAt: nowIso, updatedAt: nowIso };
    await db.entries.put(deleted);
    upsertLocalEntries([deleted]);
  };

  const handleSaveFreeNote = async (payload: JournalNoteSavePayload) => {
    const now = new Date();
    if (payload.entryId) {
      const existing = entries.find((e) => e.id === payload.entryId);
      if (!existing) return;
      const updated = updateFreeNote(
        existing,
        {
          note: payload.note,
          occurredAt: payload.occurredAt,
          dateKey: payload.dateKey,
          hasTime: payload.hasTime,
        },
        now,
      );
      await db.entries.put(updated);
      upsertLocalEntries([updated]);
    } else {
      const created = createFreeNote({
        id: createId(),
        note: payload.note,
        dateKey: payload.dateKey,
        dayRolloverHour: settings.dayRolloverHour,
        occurredAt: payload.occurredAt,
        hasTime: payload.hasTime,
        now,
      });
      await db.entries.put(created);
      upsertLocalEntries([created]);
    }
  };

  const handleDeleteFreeNote = async (entry: HabitEntry) => {
    const deleted = softDeleteFreeNote(entry);
    await db.entries.put(deleted);
    upsertLocalEntries([deleted]);
  };

  const handleSkipDay = async (
    habit: Habit,
    dateKey: string,
    mode: SkipMode,
    note: string,
  ) => {
    if (dateKey > todayKey) return;
    const nowIso = new Date().toISOString();
    const existingSkips = entries.filter(
      (e) => !e.deletedAt && e.habitId === habit.id && e.dateKey === dateKey && e.kind === 'skip',
    );
    const updates: HabitEntry[] = existingSkips.map((e) => ({
      ...e,
      deletedAt: nowIso,
      updatedAt: nowIso,
    }));
    updates.push({
      id: createId(),
      habitId: habit.id,
      dateKey,
      kind: 'skip',
      value: mode === 'preserve' ? 1 : 0,
      note: note.trim(),
      occurredAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    });
    await db.entries.bulkPut(updates);
    upsertLocalEntries(updates);
    showToast(t('toastSkippedDay', { date: formatFullDate(dateKey, settings.language) }));
  };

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

  const detailHabit = habits.find((h) => h.id === detailHabitId) || null;
  const timerQuickHabit = habits.find((h) => h.id === timerQuickHabitId) || null;
  const quitResetHabit = habits.find((h) => h.id === quitResetHabitId) || null;
  const moodHabit = moodEntryModal
    ? habits.find((h) => h.id === moodEntryModal.habitId) || null
    : null;
  const weightHabit = weightEntryModal
    ? habits.find((h) => h.id === weightEntryModal.habitId) || null
    : null;

  const archivedMounted = useDelayedSheetMount(archivedOpen);
  const statsMounted = useDelayedSheetMount(statsOpen);
  const settingsMounted = useDelayedSheetMount(settingsOpen);
  const detailMounted = useDelayedSheetMount(Boolean(detailHabit));
  const createHabitMounted = useDelayedSheetMount(newHabitOpen);
  const formEverOpened = useHasEverOpened(formOpen);
  const measureEverOpened = useHasEverOpened(
    Boolean((moodEntryModal && moodHabit) || (weightEntryModal && weightHabit)),
  );

  const weightLastValue = weightHabit
    ? getLatestWeightEntry(entries, weightHabit.id)?.value ??
      getLatestMeasureOnOrBefore(buildMeasureByDate(entries, weightHabit.id), todayKey)?.value
    : undefined;

  const timerQuickCurrentVal = timerQuickHabit
    ? entries
        .filter(
          (e) =>
            !e.deletedAt &&
            e.habitId === timerQuickHabit.id &&
            e.dateKey === selectedDateKey &&
            e.kind === 'progress',
        )
        .reduce((s, e) => s + e.value, 0)
    : 0;

  const activeTimerElapsedMs = getTimerElapsedMs(activeTimer, Date.now());
  const isCountdownFinished =
    activeTimer?.mode === 'countdown' &&
    !activeTimer.startedAtMs &&
    activeTimerElapsedMs >= Math.max(1000, activeTimer.targetSeconds * 1000);
  const showLiveTimerBanner =
    !timerDrawerOpen &&
    Boolean(activeTimer) &&
    !isCountdownFinished &&
    (Boolean(activeTimer?.startedAtMs) || activeTimerElapsedMs > 0);

  const hasOverdueTasks = useMemo(
    () => getOverdueTasks(habits, entries, { todayKey }).length > 0,
    [habits, entries, todayKey],
  );

  const handleBottomNavAction = () => {
    if (activeTab === 'habits') {
      setNavCreateMenuOpen((v) => !v);
      return;
    }
    if (activeTab === 'calendar') {
      setTaskDefaultDueKey(
        getQuickAddDefaultDueDateKey(calendarMode, calendarSelectedDateKey, todayKey),
      );
      setEditingTask(null);
      setTaskFormOpen(true);
      return;
    }
    // activeTab === 'journal'
    setJournalNoteModal({
      layer: 1,
      editingEntry: null,
      defaultDateKey: todayKey,
    });
  };

  const bottomNavActionAria =
    activeTab === 'calendar'
      ? t('taskAddLabel')
      : activeTab === 'journal'
        ? t('journalWriteNoteBtn')
        : navCreateMenuOpen
          ? t('fabCloseMenu')
          : t('fabOpenMenu');

  return (
    <I18nContext.Provider value={i18nContextValue}>
      <HelpBubbleProvider>
        <PageCoverProvider isTabCovered={activeTab !== 'habits'}>
        {!ready ? (
        <div className="min-h-dvh flex items-center justify-center bg-[var(--bg-app)] text-[var(--text-muted)] text-xs">
          {t('loadingOffline')}
        </div>
      ) : (
        <div
          data-timer-pill={showLiveTimerBanner ? 'open' : 'closed'}
          className="group/app min-h-dvh bg-[var(--bg-app)] text-[var(--text-primary)] flex"
        >
          {/* Unified Notion/shadcn Sidebar: docked collapsible on desktop, slide-out overlay on mobile */}
          <AppSidebar
            open={effectiveSidebarOpen}
            isDesktop={isDesktop}
            viewMode={settings.viewMode}
            syncStatus={syncStatus}
            integrationStates={settings.integrationStates}
            onClose={() => setMobileSidebarOpen(false)}
            onChangeViewMode={(viewMode) => void handleUpdateSettings({ viewMode })}
            onOpenStats={() => setStatsOpen(true)}
            onOpenArchived={() => setArchivedOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onManualSync={() => handleManualSync(false)}
          />

          <div className="flex-1 min-w-0 flex flex-col relative">
            {/* Fixed Floating Running Timer Pill (overlay, zero layout shift, token colors for Light & Dark) */}
            <FloatingLiveTimerPill
              activeTimer={activeTimer}
              timerDrawerOpen={timerDrawerOpen}
              isDesktop={isDesktop}
              desktopSidebarOpen={desktopSidebarOpen}
              labelForClock={(clock) => t('timerPillLabel', { clock })}
              onOpen={() => setTimerDrawerOpen(true)}
            />

            {/* Main Content Container: strictly the 3 top-level tabs */}
            <main className="flex-1 w-full max-w-md lg:max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-1 lg:py-4">
              <HabitsTabStage
                active={activeTab === 'habits'}
                habits={habits}
                entries={entries}
                settings={settings}
                selectedDateKey={selectedDateKey}
                todayKey={todayKey}
                nowMs={nowMs}
                activeTimer={activeTimer}
                sidebarOpen={effectiveSidebarOpen}
                onOpenSidebar={toggleSidebar}
                onSelectDateKey={setSelectedDateKey}
                onUpdateSettings={handleUpdateSettings}
                onOpenTimer={() => setTimerDrawerOpen(true)}
                onSelectHabit={(h) => setDetailHabitId(h.id)}
                onQuickAction={handleQuickAction}
                onRefresh={async () => {
                  if (getEffectiveServerBaseUrl(settings.serverUrl) !== null) {
                    try {
                      await handleManualSync(false);
                    } catch {
                      // Stay offline gracefully on refresh
                    }
                  } else {
                    await reloadFromDb();
                  }
                }}
              />
              <CalendarTabStage
                active={activeTab === 'calendar'}
                habits={habits}
                entries={entries}
                todayKey={todayKey}
                dayRolloverHour={settings.dayRolloverHour}
                mode={calendarMode}
                selectedDateKey={calendarSelectedDateKey}
                onModeChange={setCalendarMode}
                sidebarOpen={effectiveSidebarOpen}
                onOpenSidebar={toggleSidebar}
                onSelectedDateChange={setCalendarSelectedDateKey}
                onEditTask={(task) => {
                  setEditingTask(task);
                  setTaskFormOpen(true);
                }}
                onToggleTask={(task) => handleToggleTask(task, calendarSelectedDateKey)}
                onQuickAddTask={handleQuickAddTask}
                onDeleteCompletedTasks={handleDeleteCompletedTasks}
              />
              {activeTab === 'journal' ? (
                <JournalView
                  habits={habits}
                  entries={entries}
                  todayKey={todayKey}
                  dayRolloverHour={settings.dayRolloverHour}
                  nowMs={nowMs}
                  sidebarOpen={effectiveSidebarOpen}
                  onOpenSidebar={toggleSidebar}
                  onOpenCompose={() =>
                    setJournalNoteModal({
                      layer: 1,
                      editingEntry: null,
                      defaultDateKey: todayKey,
                    })
                  }
                  onOpenEditNote={(entry) =>
                    setJournalNoteModal({
                      layer: 1,
                      editingEntry: entry,
                    })
                  }
                  onOpenJournalHabit={(h) => setDetailHabitId(h.id)}
                />
              ) : null}
            </main>

            {/* Unified Floating Bottom Navigation Pill (3 tabs + circular "+") */}
            <BottomNav
              items={[
                { id: 'habits', label: t('navTabHabits'), icon: CheckSquare },
                { id: 'journal', label: t('navTabJournal'), icon: FileText },
                {
                  id: 'calendar',
                  label: t('navTabCalendar'),
                  icon: Calendar,
                  badgeDot: hasOverdueTasks,
                  badgeAriaLabel: hasOverdueTasks ? t('calendarOverdueBadgeAria') : undefined,
                },
              ]}
              activeId={activeTab}
              hidden={hasOpenSheet || (!isDesktop && mobileSidebarOpen)}
              className={cn(
                'lg:transition-[padding-left] lg:duration-200 lg:ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:lg:transition-none',
                isDesktop && desktopSidebarOpen && 'lg:pl-64',
              )}
            onSelect={(id) => {
              setNavCreateMenuOpen(false);
              setActiveTab(id);
            }}
            onActionClick={handleBottomNavAction}
            actionAriaLabel={bottomNavActionAria}
            actionMenuOpen={activeTab === 'habits' && navCreateMenuOpen}
            onCloseActionMenu={() => setNavCreateMenuOpen(false)}
            actionMenuContent={
              activeTab === 'habits' ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setNavCreateMenuOpen(false);
                      setTaskDefaultDueKey(getDefaultTaskDueDateKey(selectedDateKey, todayKey));
                      setEditingTask(null);
                      setTaskFormOpen(true);
                    }}
                    className="menu-stagger-item w-full min-h-[40px] h-10 px-3 rounded-xl flex items-center gap-2 text-sm font-medium whitespace-nowrap text-foreground hover:bg-foreground/10 active:bg-foreground/15 transition-colors cursor-pointer"
                  >
                    <ListChecks className="w-4 h-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    <span>{t('speedDialTask')}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setNavCreateMenuOpen(false);
                      setNewHabitOpen(true);
                    }}
                    className="menu-stagger-item w-full min-h-[40px] h-10 px-3 rounded-xl flex items-center gap-2 text-sm font-medium whitespace-nowrap text-foreground hover:bg-foreground/10 active:bg-foreground/15 transition-colors cursor-pointer"
                  >
                    <Repeat className="w-4 h-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    <span>{t('speedDialHabit')}</span>
                  </button>
                </>
              ) : undefined
            }
          />
          </div>

          {/* Sheets & Modals */}
          <Suspense fallback={null}>
            {archivedMounted ? (
              <ArchivedHabitsSheet
                open={archivedOpen}
                habits={habits}
                entries={entries}
                todayKey={todayKey}
                nowMs={nowMs}
                dayRolloverHour={settings.dayRolloverHour}
                onClose={() => setArchivedOpen(false)}
                onRestoreHabit={handleRestoreHabit}
                onDeleteHabit={handleDeleteHabit}
              />
            ) : null}
            {statsMounted ? (
              <StatsView
                open={statsOpen}
                habits={habits}
                entries={entries}
                todayKey={todayKey}
                dayRolloverHour={settings.dayRolloverHour}
                nowMs={nowMs}
                healthCache={healthConnectCache}
                healthConnected={settings.integrationStates?.healthConnect?.status === 'connected'}
                onClose={() => setStatsOpen(false)}
                onSelectHabit={(h) => {
                  setStatsOpen(false);
                  setDetailHabitId(h.id);
                }}
                onCellQuickToggle={toggleDayProgress}
                onShowToast={showToast}
              />
            ) : null}

            {settingsMounted ? (
              <SettingsView
                open={settingsOpen}
                onClose={() => setSettingsOpen(false)}
                settings={settings}
                syncStatus={syncStatus}
                habitCount={habits.filter((h) => !h.deletedAt).length}
                entryCount={entries.filter((e) => !e.deletedAt).length}
                activeReminderCount={activeReminderCount}
                notificationPermission={notificationPermission}
                exactAlarmStatus={exactAlarmStatus}
                healthConnectAvailability={healthConnectAvailability}
                healthConnectHasHistoryRead={healthConnectHasHistoryRead}
                healthConnectSyncing={healthConnectSyncing}
                workoutImporting={workoutImporting}
                onUpdateSettings={handleUpdateSettings}
                onToggleNotifications={handleToggleNotifications}
                onRequestNotificationPermission={handleRequestNotificationPermission}
                onOpenExactAlarmSettings={handleOpenExactAlarmSettings}
                onSendTestNotification={handleSendTestNotification}
                onConnectHealthConnect={handleConnectHealthConnect}
                onDisconnectHealthConnect={handleDisconnectHealthConnect}
                onSyncHealthConnect={(days = 30) => syncHealthConnectNow({ days, silent: false })}
                onOpenHealthConnectSettings={handleOpenHealthConnectSettings}
                onImportWorkoutHistoryFiles={handleImportWorkoutHistoryFiles}
                onManualSync={handleManualSync}
                onPushOverwriteServer={handlePushOverwriteServer}
                onPullReplaceLocal={handlePullReplaceLocal}
                onChangeServerPin={handleChangeServerPin}
                onExportJson={handleExportJson}
                onImportJsonFile={handleImportJsonFile}
                onClearAllData={async () => {
                  await clearAllLocalData(true);
                  handleUpdateTimer(null);
                  setHealthConnectCache(createEmptyHealthConnectCache());
                  await reloadFromDb();
                  showToast(t('toastCleared'));
                }}
              />
            ) : null}

            {detailMounted ? (
              <HabitDetailSheet
                habit={detailHabit}
                entries={entries}
                initialDateKey={selectedDateKey}
                todayKey={todayKey}
                nowMs={nowMs}
                dayRolloverHour={settings.dayRolloverHour}
                onClose={() => setDetailHabitId(null)}
                onEditHabit={(h) => {
                  setReturnToDetailId(h.id);
                  setDetailHabitId(null);
                  setEditingHabit(h);
                  setFormOpen(true);
                }}
                onArchiveHabit={handleArchiveHabit}
                onDeleteHabit={handleDeleteHabit}
                onAdjustDayProgress={handleAdjustDayProgress}
                onSetDayTotal={handleSetDayTotal}
                onUpdateEntry={handleUpdateEntry}
                onDeleteEntry={handleDeleteEntry}
                onAddNote={(h, dk, note) => handleAddNote(h.id, dk, note)}
                onSkipDay={handleSkipDay}
                onOpenTimer={(h) => requestStartTimerForHabit(h, false)}
                onQuitResetAt={handleQuitResetAt}
                onQuitPauseAt={handleQuitPauseAt}
                onQuitResumeAt={handleQuitResumeAt}
                onCancelScheduledQuitResume={handleCancelScheduledQuitResume}
                onUpdateQuitStart={handleUpdateQuitStart}
                onDeleteQuitStart={handleDeleteQuitStart}
                onOpenWeightEntry={(h, entry) => {
                  setWeightEntryModal({ habitId: h.id, layer: 2, editingEntry: entry });
                }}
                onDeleteAllWeightEntries={handleDeleteAllMeasureEntries}
                onExportWeightCsv={handleExportWeightCsv}
                onOpenMoodEntry={(h, entry) => {
                  setMoodEntryModal({ habitId: h.id, layer: 2, editingEntry: entry });
                }}
                onDeleteAllMoodEntries={handleDeleteAllMeasureEntries}
                onExportMoodCsv={handleExportMoodCsv}
                onOpenJournalNote={() =>
                  setJournalNoteModal({
                    layer: 2,
                    editingEntry: null,
                    defaultDateKey: todayKey,
                  })
                }
                onOpenJournalTab={() => {
                  setDetailHabitId(null);
                  setActiveTab('journal');
                }}
              />
            ) : null}

            {createHabitMounted ? (
              <CreateHabitSheet
                open={newHabitOpen}
                existingHabits={nonTaskHabits}
                customLists={settings.customLists || []}
                onClose={() => setNewHabitOpen(false)}
                onCreateCustomList={handleCreateCustomList}
                onRestoreHabit={handleRestoreHabit}
                onSave={async (values) => {
                  const saved = await handleSaveHabit(values);
                  if (!saved) return false;
                  setNewHabitOpen(false);
                  setActiveTab('habits');
                  return true;
                }}
              />
            ) : null}

            {formEverOpened ? (
              <HabitFormModal
                open={formOpen}
                closeIcon={returnToDetailId ? 'back' : 'close'}
                editingHabit={editingHabit}
                initialValues={formInitial}
                existingHabits={nonTaskHabits}
                customLists={settings.customLists || []}
                onCreateCustomList={handleCreateCustomList}
                onClose={() => {
                  setFormOpen(false);
                  setEditingHabit(null);
                  setFormInitial(null);
                  if (returnToDetailId) {
                    const stillExists = getActiveHabits(habits).some(
                      (h) => h.id === returnToDetailId,
                    );
                    if (stillExists) {
                      setDetailHabitId(returnToDetailId);
                    }
                    setReturnToDetailId(null);
                  }
                }}
                onOpenExistingHabit={handleOpenExistingHabit}
                onRestoreHabit={handleRestoreHabit}
                onArchiveHabit={async (h) => {
                  setReturnToDetailId(null);
                  await handleArchiveHabit(h);
                }}
                onSave={handleSaveHabit}
                onDelete={async (h) => {
                  setReturnToDetailId(null);
                  await handleDeleteHabit(h);
                }}
              />
            ) : null}

            {measureEverOpened ? (
              <>
                <MeasureEntrySheet
                  open={Boolean(moodEntryModal && moodHabit)}
                  habit={moodHabit}
                  layer={moodEntryModal?.layer ?? 1}
                  todayKey={todayKey}
                  editingEntry={moodEntryModal?.editingEntry ?? null}
                  onClose={() => setMoodEntryModal(null)}
                  onSave={async (payload) => {
                    if (!moodHabit) return;
                    await handleSaveMoodEntry(moodHabit, payload);
                  }}
                  onDelete={handleDeleteMeasureEntry}
                  onAddMoodFactor={handleAddMoodFactor}
                />

                <MeasureEntrySheet
                  open={Boolean(weightEntryModal && weightHabit)}
                  habit={weightHabit}
                  layer={weightEntryModal?.layer ?? 1}
                  todayKey={todayKey}
                  latestValue={weightLastValue}
                  editingEntry={weightEntryModal?.editingEntry ?? null}
                  onClose={() => setWeightEntryModal(null)}
                  onSave={async (payload) => {
                    if (!weightHabit) return;
                    await handleSaveWeightEntry(weightHabit, payload);
                  }}
                  onDelete={handleDeleteMeasureEntry}
                />
              </>
            ) : null}
          </Suspense>

          <JournalNoteSheet
            open={Boolean(journalNoteModal)}
            layer={journalNoteModal?.layer ?? 1}
            todayKey={todayKey}
            dayRolloverHour={settings.dayRolloverHour}
            editingEntry={journalNoteModal?.editingEntry ?? null}
            defaultDateKey={journalNoteModal?.defaultDateKey}
            onClose={() => setJournalNoteModal(null)}
            onSave={handleSaveFreeNote}
            onDelete={handleDeleteFreeNote}
          />

          <TaskFormModal
            open={taskFormOpen}
            editingTask={editingTask}
            defaultDueDateKey={taskDefaultDueKey}
            todayKey={todayKey}
            onClose={() => {
              setTaskFormOpen(false);
              setEditingTask(null);
            }}
            onSave={handleSaveTask}
            onDelete={handleDeleteHabit}
          />

          <TimerQuickModal
            habit={timerQuickHabit}
            selectedDateKey={selectedDateKey}
            currentValue={timerQuickCurrentVal}
            onClose={() => setTimerQuickHabitId(null)}
            onLogMinutes={(h, mins, note) =>
              addProgressEntry(
                h,
                selectedDateKey,
                isHoursUnit(h.unit) ? mins / 60 : mins,
                note,
              )
            }
            onStartTimer={(h) => requestStartTimerForHabit(h, true)}
          />

          {/* Second-timer confirmation sheet */}
          <AppSheet
            open={Boolean(pendingTimerRequest)}
            onClose={() => setPendingTimerRequest(null)}
            size="compact"
            title={t('timerReplaceConfirmTitle')}
            maxWidthClass="max-w-sm"
            footer={
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => setPendingTimerRequest(null)}
                >
                  {t('cancel')}
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => {
                    if (!pendingTimerRequest) return;
                    const { habit, autoStart } = pendingTimerRequest;
                    setPendingTimerRequest(null);
                    handleUpdateTimer(buildFreshTimerForHabit(habit, autoStart));
                    setTimerDrawerOpen(true);
                  }}
                >
                  {t('timerReplaceConfirmBtn')}
                </Button>
              </div>
            }
          >
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t('timerReplaceConfirmDesc')}
            </p>
          </AppSheet>

          <AppSheet
            open={Boolean(syncConflict)}
            onClose={() => {
              if (!syncConflictBusy) setSyncConflict(null);
            }}
            size="compact"
            title={t('syncConflictTitle')}
            titleHelpText={
              syncConflict
                ? syncConflict.reason === 'server_replaced'
                  ? t('syncConflictReplacedDesc')
                  : t('syncConflictFirstDesc')
                : undefined
            }
            maxWidthClass="max-w-md"
            footer={
              <div className="space-y-2">
                <Button
                  variant="primary"
                  size="md"
                  disabled={syncConflictBusy}
                  onClick={async () => {
                    setSyncConflictBusy(true);
                    try {
                      await handlePullReplaceLocal();
                    } finally {
                      setSyncConflictBusy(false);
                    }
                  }}
                  className="rounded-lg w-full"
                >
                  {t('syncConflictUseServerBtn')}
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  disabled={syncConflictBusy}
                  onClick={async () => {
                    setSyncConflictBusy(true);
                    try {
                      await handleManualSync(true, { ignoreConflict: true });
                    } finally {
                      setSyncConflictBusy(false);
                    }
                  }}
                  className="rounded-lg w-full"
                >
                  {t('syncConflictMergeBtn')}
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  disabled={syncConflictBusy}
                  onClick={async () => {
                    setSyncConflictBusy(true);
                    try {
                      await handlePushOverwriteServer();
                    } finally {
                      setSyncConflictBusy(false);
                    }
                  }}
                  className="rounded-lg w-full"
                >
                  {t('syncConflictUseLocalBtn')}
                </Button>
              </div>
            }
          >
            {syncConflict ? (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/50 divide-y divide-[var(--border-subtle)] text-xs">
                <div className="px-3 py-2.5 font-medium text-[var(--text-primary)] tabular-nums">
                  {t('syncConflictLocalSummary', {
                    habits: syncConflict.localHabitCount,
                    entries: syncConflict.localEntryCount,
                  })}
                </div>
                <div className="px-3 py-2.5 font-medium text-[var(--text-primary)] tabular-nums">
                  {t('syncConflictServerSummary', {
                    habits: syncConflict.serverHabitCount,
                    entries: syncConflict.serverEntryCount,
                  })}
                </div>
              </div>
            ) : null}
          </AppSheet>

          <QuitResetModal
            habit={quitResetHabit}
            nowMs={nowMs}
            onClose={() => setQuitResetHabitId(null)}
            onConfirmReset={handleConfirmQuitReset}
          />

          <TimerDrawer
            open={timerDrawerOpen}
            habits={habits}
            timer={activeTimer}
            todayKey={todayKey}
            onClose={() => setTimerDrawerOpen(false)}
            onUpdateTimer={handleUpdateTimer}
            onCommitActivity={async ({
              habitId,
              value,
              dateKey,
              includeTime,
              hour,
              minute,
              note,
            }) => {
              const h = habits.find(
                (item) => item.id === habitId && !item.deletedAt && !item.archived,
              );
              if (!h) return;
              const [y, m, d] = dateKey.split('-').map(Number);
              const dt = includeTime
                ? new Date(y, (m || 1) - 1, d || 1, hour, minute, 0, 0)
                : new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
              await addProgressEntry(h, dateKey, value, note, {
                occurredAt: dt.toISOString(),
                hasTime: includeTime,
              });
              setSelectedDateKey(dateKey);
              setDetailHabitId(h.id);
              const isHours = isHoursUnit(h.unit);
              const toastAmount =
                isHours && (hasFractionalMinutes(value) || value < 1)
                  ? formatHoursVerbose(value, settings.language)
                  : `${value}`;
              const toastUnit =
                isHours && (hasFractionalMinutes(value) || value < 1)
                  ? ''
                  : displayUnit(h.unit, settings.language);
              showToast(
                t('toastTimerCommitted', {
                  mins: toastAmount,
                  unit: toastUnit,
                  name: h.name,
                }).replace(/\s{2,}/g, ' '),
              );
            }}
          />

          {/* Toast Notification */}
          {toast ? (
            <div
              role="status"
              aria-live="polite"
              className={cn(
                'pointer-events-none fixed left-1/2 -translate-x-1/2 z-[90] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--pill-bg)] text-[var(--pill-fg)] px-4 py-2 text-xs font-semibold text-center leading-snug shadow-xl transition-[top,opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                showLiveTimerBanner ? 'top-14' : 'top-4',
                toastVisible
                  ? 'opacity-100 translate-y-0 scale-100'
                  : 'opacity-0 -translate-y-2.5 scale-95',
              )}
            >
              {toast}
            </div>
          ) : null}
        </div>
      )}
        </PageCoverProvider>
      </HelpBubbleProvider>
    </I18nContext.Provider>
  );
}

interface HabitsTabStageProps {
  active: boolean;
  habits: Habit[];
  entries: HabitEntry[];
  settings: AppSettings;
  selectedDateKey: string;
  todayKey: string;
  nowMs: number;
  activeTimer: ActiveTimerState | null;
  sidebarOpen?: boolean;
  onOpenSidebar: () => void;
  onSelectDateKey: (dateKey: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenTimer: () => void;
  onSelectHabit: (habit: Habit) => void;
  onQuickAction: (habit: Habit) => void;
  onRefresh: () => Promise<void>;
}

/**
 * Keeps DelayedCompletionController and GroupAutoCollapseController alive across tab switches
 * (`journal` / `calendar` -> `habits`) while rendering `<HabitsView />` only when active.
 */
function HabitsTabStage({
  active,
  habits,
  entries,
  settings,
  selectedDateKey,
  todayKey,
  nowMs,
  activeTimer,
  sidebarOpen = false,
  onOpenSidebar,
  onSelectDateKey,
  onUpdateSettings,
  onOpenTimer,
  onSelectHabit,
  onQuickAction,
  onRefresh,
}: HabitsTabStageProps) {
  const isPageCovered = useIsPageCovered();
  const activeHabits = useMemo(() => getActiveHabits(habits), [habits]);
  const nonTaskHabits = useMemo(
    () => activeHabits.filter((h) => h.type !== 'task'),
    [activeHabits],
  );

  const habitSnapshots = useMemo(() => {
    const map = new Map<
      string,
      { isCompleted: boolean; skipToday: SkipMode | undefined }
    >();
    for (const h of nonTaskHabits) {
      const totalsByDate = buildHabitTotalsByDateForHabit(h, entries, settings.dayRolloverHour);
      const measureByDate = buildMeasureByDate(entries, h.id);
      const skipToday = buildHabitSkipsByDate(entries, h.id).get(selectedDateKey);
      const isCompleted = isHabitCompletedInPeriod(h, entries, selectedDateKey, {
        totalsByDate,
        measureByDate,
        dayRolloverHour: settings.dayRolloverHour,
      });
      map.set(h.id, { isCompleted, skipToday });
    }
    return map;
  }, [nonTaskHabits, entries, selectedDateKey, settings.dayRolloverHour]);

  const realDoneById = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const h of nonTaskHabits) {
      if (h.type !== 'quit' && normalizeHabitGoalType(h.goalType) !== 'negative') {
        map.set(h.id, Boolean(habitSnapshots.get(h.id)?.isCompleted));
      }
    }
    return map;
  }, [nonTaskHabits, habitSnapshots]);

  const delayedContextKey = `${selectedDateKey}|${todayKey}`;
  const delayedDoneById = useDelayedCompletionMap(
    realDoneById,
    delayedContextKey,
    isPageCovered,
    SORT_DELAY_MS,
  );

  const groupCollapseInput = useMemo(() => {
    const groupedRaw = groupHabitsByPeriod(nonTaskHabits);
    const groups: GroupCollapseSyncItem[] = [];
    for (const { key, habits: groupHabits } of groupedRaw) {
      if (key === 'other') continue;
      const baseOrdered = [...groupHabits].sort((a, b) => a.sortOrder - b.sortOrder);
      const sortedHabits = sortHabitsInGroup(baseOrdered, delayedDoneById);
      const visibleHabits =
        settings.completedBehavior === 'hide'
          ? sortedHabits.filter((h) => {
              const snap = habitSnapshots.get(h.id);
              return !snap?.isCompleted && !snap?.skipToday;
            })
          : sortedHabits;
      if (visibleHabits.length === 0) continue;

      const normalHabits = baseOrdered.filter(
        (h) => normalizeHabitGoalType(h.goalType) !== 'negative',
      );
      const hasNormalHabits = normalHabits.length > 0;
      const delayedGroupDone =
        hasNormalHabits && normalHabits.every((h) => Boolean(delayedDoneById.get(h.id)));
      const realGroupDone =
        hasNormalHabits && normalHabits.every((h) => Boolean(realDoneById.get(h.id)));
      groups.push({
        key,
        hasNormalHabits,
        delayedGroupDone,
        realGroupDone,
        orderSignature: visibleHabits.map((h) => h.id).join(','),
      });
    }
    return {
      dayKey: todayKey,
      contextKey: delayedContextKey,
      isPageCovered,
      reducedMotion: prefersReducedMotion(),
      groups,
    };
  }, [
    nonTaskHabits,
    delayedDoneById,
    realDoneById,
    habitSnapshots,
    settings.completedBehavior,
    todayKey,
    delayedContextKey,
    isPageCovered,
  ]);

  const { collapseRecords, toggleGroupCollapsed } = useGroupAutoCollapse(groupCollapseInput);

  if (!active) return null;

  return (
    <HabitsView
      habits={habits}
      entries={entries}
      settings={settings}
      selectedDateKey={selectedDateKey}
      todayKey={todayKey}
      delayedDoneById={delayedDoneById}
      collapseRecords={collapseRecords}
      onToggleGroupCollapsed={toggleGroupCollapsed}
      nowMs={nowMs}
      activeTimer={activeTimer}
      sidebarOpen={sidebarOpen}
      onOpenSidebar={onOpenSidebar}
      onSelectDateKey={onSelectDateKey}
      onUpdateSettings={onUpdateSettings}
      onOpenTimer={onOpenTimer}
      onSelectHabit={onSelectHabit}
      onQuickAction={onQuickAction}
      onRefresh={onRefresh}
    />
  );
}

interface CalendarTabStageProps {
  active: boolean;
  habits: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  dayRolloverHour: number;
  mode: TaskCalendarMode;
  selectedDateKey: string;
  onModeChange: (next: TaskCalendarMode) => void;
  sidebarOpen?: boolean;
  onOpenSidebar: () => void;
  onSelectedDateChange: (dateKey: string) => void;
  onEditTask: (task: Habit) => void;
  onToggleTask: (task: Habit) => void;
  onQuickAddTask: (
    name: string,
    dueDateKey: string | null,
    priority: TaskPriority,
  ) => Promise<void> | void;
  onDeleteCompletedTasks: (taskIds: string[]) => Promise<void> | void;
}

/**
 * Keeps Calendar task `DelayedCompletionController` alive across tab switches
 * (`habits` / `journal` <-> `calendar`) and overlay sheets while rendering
 * `<MonthlyView />` only when active.
 */
function CalendarTabStage({
  active,
  habits,
  entries,
  todayKey,
  dayRolloverHour,
  mode,
  selectedDateKey,
  onModeChange,
  sidebarOpen = false,
  onOpenSidebar,
  onSelectedDateChange,
  onEditTask,
  onToggleTask,
  onQuickAddTask,
  onDeleteCompletedTasks,
}: CalendarTabStageProps) {
  const isOverlayCovered = useIsOverlayCovered();
  const isCalendarCovered = !active || isOverlayCovered;

  const activeTasks = useMemo(() => getActiveHabits(habits, 'tasks'), [habits]);
  const realDoneById = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const task of activeTasks) {
      map.set(task.id, isTaskCompleted(entries, task.id));
    }
    return map;
  }, [activeTasks, entries]);

  const delayedContextKey = `${mode}|${selectedDateKey}|${todayKey}`;
  const delayedDoneById = useDelayedCompletionMap(
    realDoneById,
    delayedContextKey,
    isCalendarCovered,
    SORT_DELAY_MS,
  );

  if (!active) return null;

  return (
    <MonthlyView
      habits={habits}
      entries={entries}
      todayKey={todayKey}
      dayRolloverHour={dayRolloverHour}
      mode={mode}
      onModeChange={onModeChange}
      delayedDoneById={delayedDoneById}
      sidebarOpen={sidebarOpen}
      onOpenSidebar={onOpenSidebar}
      onSelectedDateChange={onSelectedDateChange}
      onEditTask={onEditTask}
      onToggleTask={onToggleTask}
      onQuickAddTask={onQuickAddTask}
      onDeleteCompletedTasks={onDeleteCompletedTasks}
    />
  );
}

export default App;
