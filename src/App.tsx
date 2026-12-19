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
import { JournalNoteSheet } from '@/components/JournalNoteSheet';
import { JournalView } from '@/components/JournalView';
import { MonthlyView } from '@/components/MonthlyView';
import { QuitResetModal } from '@/components/QuitResetModal';
import { TaskFormModal } from '@/components/TaskFormModal';
import { DetailRemindersSheet } from '@/components/habit-detail/DetailRemindersSheet';
import { HabitQuickActionsSheet } from '@/components/habit-detail/HabitQuickActionsSheet';
import { TimerDrawer, formatClock, getTimerElapsedMs, getTimerElapsedSeconds } from '@/components/TimerDrawer';
import { TimerQuickModal } from '@/components/TimerQuickModal';
import { AppSheet, AppSidebar, BottomNav, HelpBubbleProvider } from '@/components/app';
import { Button } from '@/components/ui';
import {
  buildHabitSkipsByDate,
  buildMeasureByDate,
  formatHoursVerbose,
  getEffectiveDateKey,
  getLatestMeasureOnOrBefore,
  hasFractionalMinutes,
  isHoursUnit,
  normalizeHabitGoalType,
  normalizeHabitRecord,
  type SkipMode,
} from '@/lib/date';
import {
  DEFAULT_SETTINGS,
  clearAllLocalData,
  db,
  ensureSeedData,
  loadActiveTimer,
  loadDesktopSidebarOpen,
  loadSettings,
  saveDesktopSidebarOpen,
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
import { I18nContext, displayHabitName, displayUnit, translate, type TKey } from '@/lib/i18n';
import { buildHabitTotalsByDateForHabit } from '@/lib/journalNotes';
import { initLayoutDebugMonitor, recordLayoutRender } from '@/lib/layoutDebug';
import { SHEET_CLOSE_SETTLE_MS, SORT_DELAY_MS, prefersReducedMotion } from '@/lib/motionTiming';
import { PageCoverProvider, useIsOverlayCovered, useIsPageCovered } from '@/lib/pageCover';
import {
  useDelayedCompletionMap,
  useGroupAutoCollapse,
  type GroupCollapseSyncItem,
} from '@/lib/useDelayedCompletionMap';
import {
  getLatestWeightEntry,
  normalizeMeasureEntriesWithHabits,
} from '@/lib/measureRecords';
import { IS_STANDALONE } from '@/lib/buildMode';
import {
  SyncConflictError,
  getEffectiveServerBaseUrl,
  getLastSyncedAt,
  syncWithServer,
} from '@/lib/sync';
import {
  getQuickAddDefaultDueDateKey,
  normalizeTasksWithEntries,
  type TaskCalendarMode,
} from '@/lib/tasks';
import { loadCachedThemeMode } from '@/lib/theme';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { createEmptyHealthConnectCache } from '@/integrations';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useClockTicks } from '@/hooks/useClockTicks';
import { useHabitNotifications } from '@/hooks/useHabitNotifications';
import { useLanSync } from '@/hooks/useLanSync';
import { useHealthConnect } from '@/hooks/useHealthConnect';
import { useBackupActions } from '@/hooks/useBackupActions';
import { useMeasureActions } from '@/hooks/useMeasureActions';
import { useNoteActions } from '@/hooks/useNoteActions';
import { useQuitActions } from '@/hooks/useQuitActions';
import { useTaskActions } from '@/hooks/useTaskActions';
import { useTimerActions } from '@/hooks/useTimerActions';
import { useHabitLifecycle } from '@/hooks/useHabitLifecycle';
import { useProgressActions } from '@/hooks/useProgressActions';
import { useToast } from '@/hooks/useToast';
import { cn, createId, getActiveHabits } from '@/lib/utils';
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
  const [quickActionsHabitId, setQuickActionsHabitId] = useState<string | null>(null);
  const [quickRemindersHabitId, setQuickRemindersHabitId] = useState<string | null>(null);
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
  const { toast, toastVisible, showToast } = useToast();

  const todayKey = getEffectiveDateKey(new Date(nowMs), settings.dayRolloverHour);

  const t = useMemo(
    () => (key: TKey, params?: Record<string, string | number>) =>
      translate(settings.language, key, params),
    [settings.language],
  );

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
      IS_STANDALONE ? null : getLastSyncedAt(),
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

  // OS dark/light tracking + applying the resolved theme (document, theme-color, Android bars).
  useAppTheme(settings.theme);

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
          IS_STANDALONE ? null : getLastSyncedAt(),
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
        !IS_STANDALONE &&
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

  useClockTicks({
    ready,
    habits,
    dayRolloverHour: settings.dayRolloverHour,
    setNowMs,
    reloadFromDb,
  });

  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;

  const {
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
  } = useHealthConnect({
    ready,
    settingsOpen,
    settings,
    settingsRef,
    setSettings,
    upsertLocalEntries,
    showToast,
    t,
  });

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    await saveSettings(next);
    if (patch.dayRolloverHour !== undefined) {
      setSelectedDateKey(getEffectiveDateKey(new Date(), next.dayRolloverHour));
    }
  };

  const {
    notificationPermission,
    setNotificationPermission,
    exactAlarmStatus,
    activeReminderCount,
    handleToggleNotifications,
    handleRequestNotificationPermission,
    handleOpenExactAlarmSettings,
    handleSendTestNotification,
  } = useHabitNotifications({
    ready,
    habits,
    activeTimer,
    settings,
    settingsOpen,
    showToast,
    t,
    handleUpdateSettings,
    setActiveTab,
    setDetailHabitId,
  });

  const {
    handleUpdateTimer,
    buildFreshTimerForHabit,
    requestStartTimerForHabit,
  } = useTimerActions({
    activeTimer,
    setActiveTimer,
    timerDrawerOpen,
    setTimerDrawerOpen,
    setPendingTimerRequest,
  });

  const {
    handleManualSync,
    handlePushOverwriteServer,
    handlePullReplaceLocal,
    handleChangeServerPin,
  } = useLanSync({
    ready,
    reloadFromDb,
    settingsRef,
    setSyncStatus,
    setSyncConflict,
    syncConflictRef,
    showToast,
    t,
    handleUpdateSettings,
  });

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

  const {
    handleSaveHabit,
    handleArchiveHabit,
    handleDeleteHabit,
    handleRestoreHabit,
    handleUpdateHabitReminders,
  } = useHabitLifecycle({
    habits,
    settings,
    settingsRef,
    activeTimer,
    notificationPermission,
    setNotificationPermission,
    syncHealthConnectNow,
    handleUpdateTimer,
    reloadFromDb,
    upsertLocalHabits,
    showToast,
    t,
  });

  const {
    handleSaveTask,
    handleQuickAddTask,
    handleToggleTask,
    handleDeleteCompletedTasks,
  } = useTaskActions({
    habits,
    entries,
    settings,
    selectedDateKey,
    reloadFromDb,
    upsertLocalHabits,
    showToast,
    t,
  });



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

  const {
    handleSaveWeightEntry,
    handleSaveMoodEntry,
    handleDeleteMeasureEntry,
    handleDeleteAllMeasureEntries,
    handleExportWeightCsv,
    handleExportMoodCsv,
    handleAddMoodFactor,
  } = useMeasureActions({
    habits,
    entries,
    settings,
    reloadFromDb,
  });


  const {
    handleConfirmQuitReset,
    handleQuitResetAt,
    handleQuitPauseAt,
    handleQuitResumeAt,
    handleCancelScheduledQuitResume,
    handleUpdateQuitStart,
    handleDeleteQuitStart,
  } = useQuitActions({
    entries,
    settings,
    todayKey,
    reloadFromDb,
    showToast,
    t,
  });

  const {
    handleAddNote,
    handleDeleteEntry,
    handleSaveFreeNote,
    handleDeleteFreeNote,
  } = useNoteActions({
    habits,
    entries,
    settings,
    upsertLocalEntries,
    showToast,
    t,
  });

  const {
    addProgressEntry,
    toggleDayProgress,
    handleAdjustDayProgress,
    handleSetDayTotal,
    handleUpdateEntry,
  } = useProgressActions({
    entries,
    settings,
    todayKey,
    reloadFromDb,
    upsertLocalEntries,
    handleAddNote,
    showToast,
    t,
  });

  const {
    handleExportJson,
    handleImportJsonFile,
  } = useBackupActions({
    reloadFromDb,
    setHealthConnectCache,
    showToast,
    t,
  });

  const detailHabit = habits.find((h) => h.id === detailHabitId) || null;
  const quickActionsHabit = habits.find((h) => h.id === quickActionsHabitId && !h.deletedAt && !h.archived) || null;
  const quickRemindersHabit = habits.find((h) => h.id === quickRemindersHabitId && !h.deletedAt && !h.archived) || null;

  const quickActionsGroupInfo = useMemo(() => {
    if (!quickActionsHabit) return { index: -1, siblings: [] as Habit[] };
    const grouped = groupHabitsByPeriod(getActiveHabits(habits).filter((h) => h.type !== 'task'));
    for (const g of grouped) {
      const idx = g.habits.findIndex((h) => h.id === quickActionsHabit.id);
      if (idx >= 0) {
        const siblings = [...g.habits].sort((a, b) => a.sortOrder - b.sortOrder);
        return {
          index: siblings.findIndex((h) => h.id === quickActionsHabit.id),
          siblings,
        };
      }
    }
    return { index: -1, siblings: [] as Habit[] };
  }, [quickActionsHabit, habits]);

  const handleMoveHabit = useCallback(
    async (habit: Habit, direction: 'up' | 'down') => {
      const grouped = groupHabitsByPeriod(getActiveHabits(habits).filter((h) => h.type !== 'task'));
      let siblings: Habit[] = [];
      for (const g of grouped) {
        if (g.habits.some((h) => h.id === habit.id)) {
          siblings = [...g.habits].sort((a, b) => a.sortOrder - b.sortOrder);
          break;
        }
      }
      const idx = siblings.findIndex((h) => h.id === habit.id);
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;
      const reordered = [...siblings];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(swapIdx, 0, moved);
      const nowIso = new Date().toISOString();
      const updates: Habit[] = reordered.map((h, i) => ({
        ...h,
        sortOrder: i,
        updatedAt: nowIso,
      }));
      await db.habits.bulkPut(updates);
      upsertLocalHabits(updates);
    },
    [habits, upsertLocalHabits],
  );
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
                onLongPressHabit={(h) => setQuickActionsHabitId(h.id)}
                onRefresh={async () => {
                  if (!IS_STANDALONE && getEffectiveServerBaseUrl(settings.serverUrl) !== null) {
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
                onUpdateHabitReminders={handleUpdateHabitReminders}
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
                healthConnectConnected={
                  settings.integrationStates?.healthConnect?.status === 'connected'
                }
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
                healthConnectConnected={
                  settings.integrationStates?.healthConnect?.status === 'connected'
                }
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

          {!IS_STANDALONE ? (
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
          ) : null}

          <QuitResetModal
            habit={quitResetHabit}
            nowMs={nowMs}
            onClose={() => setQuitResetHabitId(null)}
            onConfirmReset={handleConfirmQuitReset}
          />

          <HabitQuickActionsSheet
            habit={quickActionsHabit}
            canMoveUp={quickActionsGroupInfo.index > 0}
            canMoveDown={
              quickActionsGroupInfo.index >= 0 &&
              quickActionsGroupInfo.index < quickActionsGroupInfo.siblings.length - 1
            }
            onClose={() => setQuickActionsHabitId(null)}
            onMove={(h, dir) => {
              void handleMoveHabit(h, dir);
            }}
            onOpenReminders={(h) => setQuickRemindersHabitId(h.id)}
            onEdit={(h) => {
              setEditingHabit(h);
              setFormOpen(true);
            }}
            onArchive={(h) => {
              void handleArchiveHabit(h);
            }}
            onDelete={(h) => {
              void handleDeleteHabit(h);
            }}
          />

          {quickRemindersHabit ? (
            <DetailRemindersSheet
              open={Boolean(quickRemindersHabit)}
              habit={quickRemindersHabit}
              onClose={() => setQuickRemindersHabitId(null)}
              onUpdateHabitReminders={handleUpdateHabitReminders}
            />
          ) : null}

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
                  name: displayHabitName(h.name, settings.language),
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
  onLongPressHabit?: (habit: Habit) => void;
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
  onLongPressHabit,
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
      onLongPressHabit={onLongPressHabit}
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
