import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  Calendar,
  CheckSquare,
  FileText,
  RefreshCw,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import { HabitDetailSheet } from '@/components/HabitDetailSheet';
import { HabitFormModal } from '@/components/HabitFormModal';
import { HabitsView } from '@/components/HabitsView';
import { JournalView } from '@/components/JournalView';
import { MoodPickerModal, WeightLogModal } from '@/components/MeasureModals';
import { MonthlyView } from '@/components/MonthlyView';
import { NewHabitPage } from '@/components/NewHabitPage';
import { QuitResetModal } from '@/components/QuitResetModal';
import { SettingsView } from '@/components/SettingsView';
import { StatsView } from '@/components/StatsView';
import { TaskFormModal } from '@/components/TaskFormModal';
import { TimerDrawer, formatClock, getTimerElapsedMs, getTimerElapsedSeconds } from '@/components/TimerDrawer';
import { TimerQuickModal } from '@/components/TimerQuickModal';
import { Button, ModalSheet } from '@/components/ui';
import {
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
  isHoursUnit,
  type SkipMode,
} from '@/lib/date';
import {
  DEFAULT_SETTINGS,
  clearAllLocalData,
  db,
  ensureSeedData,
  loadActiveTimer,
  loadSettings,
  restoreDemoData,
  saveActiveTimer,
  saveSettings,
} from '@/lib/db';
import { I18nContext, displayUnit, translate, type TKey } from '@/lib/i18n';
import {
  exportBackupPayload,
  getEffectiveServerBaseUrl,
  getLastSyncedAt,
  importBackupJsonText,
  syncWithServer,
} from '@/lib/sync';
import { cn, createId, findDuplicateHabit } from '@/lib/utils';
import type {
  ActiveTimerState,
  AppSettings,
  Habit,
  HabitDraft,
  HabitEntry,
  HabitList,
  HabitPriority,
  HabitType,
  NavTab,
  SyncStatusInfo,
} from '@/types/habit';

export function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('habits');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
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
  const [taskDefaultDueKey, setTaskDefaultDueKey] = useState(() =>
    getEffectiveDateKey(new Date(), DEFAULT_SETTINGS.dayRolloverHour),
  );
  const [detailHabitId, setDetailHabitId] = useState<string | null>(null);
  const [timerQuickHabitId, setTimerQuickHabitId] = useState<string | null>(null);
  const [quitResetHabitId, setQuitResetHabitId] = useState<string | null>(null);
  const [moodHabitId, setMoodHabitId] = useState<string | null>(null);
  const [weightHabitId, setWeightHabitId] = useState<string | null>(null);
  const [journalQuickHabitId, setJournalQuickHabitId] = useState<string | null>(null);
  const [journalQuickNote, setJournalQuickNote] = useState('');
  const [measureModalDateKey, setMeasureModalDateKey] = useState(() =>
    getEffectiveDateKey(new Date(), DEFAULT_SETTINGS.dayRolloverHour),
  );
  const [timerDrawerOpen, setTimerDrawerOpen] = useState(false);
  const [activeTimer, setActiveTimer] = useState<ActiveTimerState | null>(() => loadActiveTimer());

  const [syncStatus, setSyncStatus] = useState<SyncStatusInfo>({
    state: 'idle',
    message: '',
    lastSyncedAt: null,
  });
  const [toast, setToast] = useState<string | null>(null);

  const todayKey = getEffectiveDateKey(new Date(nowMs), settings.dayRolloverHour);

  const t = useMemo(
    () => (key: TKey, params?: Record<string, string | number>) =>
      translate(settings.language, key, params),
    [settings.language],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  const reloadFromDb = useCallback(async () => {
    const [allHabits, allEntries, loadedSettings, lastSyncedAt] = await Promise.all([
      db.habits.toArray(),
      db.entries.toArray(),
      loadSettings(),
      getLastSyncedAt(),
    ]);
    setHabits(allHabits);
    setEntries(allEntries);
    setSettings(loadedSettings);
    setSyncStatus((prev) => ({ ...prev, lastSyncedAt }));
  }, []);

  // Sync document language and title
  useEffect(() => {
    document.title = t('appTitle');
    document.documentElement.lang = settings.language;
  }, [settings.language, t]);

  // Apply theme attribute cleanly for OLED / Dark / Light modes.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        settings.theme === 'light' ? '#ffffff' : settings.theme === 'dark' ? '#09090b' : '#000000',
      );
    }
  }, [settings.theme]);

  // Initial seed + load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensureSeedData();
      const [allHabits, allEntries, loadedSettings, lastSyncedAt] = await Promise.all([
        db.habits.toArray(),
        db.entries.toArray(),
        loadSettings(),
        getLastSyncedAt(),
      ]);
      if (cancelled) return;
      setHabits(allHabits);
      setEntries(allEntries);
      setSettings(loadedSettings);
      const effToday = getEffectiveDateKey(new Date(), loadedSettings.dayRolloverHour);
      setSelectedDateKey(effToday);
      setTaskDefaultDueKey(effToday);
      setSyncStatus((prev) => ({ ...prev, lastSyncedAt }));
      setReady(true);

      if (loadedSettings.autoSync && getEffectiveServerBaseUrl(loadedSettings.serverUrl) !== null) {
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
        } catch {
          // Silently stay offline when away from dorm LAN.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadFromDb]);

  // 1-second live tick for quit counters & active timers.
  useEffect(() => {
    const hasQuit = habits.some((h) => !h.deletedAt && !h.archived && h.type === 'quit');
    if (!hasQuit && !activeTimer?.startedAtMs) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [habits, activeTimer?.startedAtMs]);

  // Automatically finalize any scheduled quit resumes once their target timestamp is reached.
  const finalizingResumeIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!ready) return;
    const dueHabits = habits.filter((h) => {
      if (h.deletedAt || h.type !== 'quit') return false;
      if (!h.quitPausedAt || !h.quitScheduledResumeAt) return false;
      const resumeMs = new Date(h.quitScheduledResumeAt).getTime();
      return Number.isFinite(resumeMs) && nowMs >= resumeMs && !finalizingResumeIdsRef.current.has(h.id);
    });
    if (dueHabits.length === 0) return;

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
  }, [ready, habits, nowMs, reloadFromDb]);

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    await saveSettings(next);
    if (patch.dayRolloverHour !== undefined) {
      setSelectedDateKey(getEffectiveDateKey(new Date(), next.dayRolloverHour));
    }
  };

  const handleUpdateTimer = (next: ActiveTimerState | null) => {
    setActiveTimer(next);
    saveActiveTimer(next);
  };

  const handleManualSync = async (forceFull = false) => {
    setSyncStatus((prev) => ({ ...prev, state: 'syncing', message: t('toastSyncing') }));
    try {
      const res = await syncWithServer(settings, forceFull);
      await reloadFromDb();
      const msg = t('toastSyncDone', { pushed: res.pushed, pulled: res.pulled });
      setSyncStatus({ state: 'success', message: msg, lastSyncedAt: res.syncedAt });
      showToast(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('toastSyncFailed');
      setSyncStatus((prev) => ({ ...prev, state: 'error', message: msg }));
      showToast(msg);
    }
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
    setNewHabitOpen(false);
    setActiveTab('habits');
    setDetailHabitId(habit.id);
  }, []);

  const handleSaveHabit = async (values: HabitDraft, existingId?: string): Promise<boolean> => {
    const duplicate = findDuplicateHabit(habits, values.name, existingId);
    if (duplicate) {
      showToast(t('duplicateHabitToast', { name: duplicate.name }));
      return false;
    }

    const nowIso = new Date().toISOString();
    if (existingId) {
      const existing = habits.find((h) => h.id === existingId);
      if (!existing) return false;
      const updated: Habit = {
        ...existing,
        ...values,
        quitStartedAt:
          values.type === 'quit'
            ? values.quitStartedAt || existing.quitStartedAt || nowIso
            : null,
        quitMilestonesEnabled:
          values.type === 'quit'
            ? values.quitMilestonesEnabled ?? existing.quitMilestonesEnabled ?? true
            : undefined,
        quitMilestones:
          values.type === 'quit'
            ? values.quitMilestones ?? existing.quitMilestones
            : undefined,
        updatedAt: nowIso,
      };
      await db.habits.put(updated);
      showToast(t('toastUpdated', { name: values.name }));
    } else {
      const maxOrder = habits.reduce((m, h) => Math.max(m, h.sortOrder), -1);
      const created: Habit = {
        id: createId(),
        name: values.name,
        type: values.type,
        section: values.section,
        target: values.target,
        unit: values.unit,
        unitPlural: values.unitPlural,
        weeklyDays: values.weeklyDays,
        dayScheduleMode: values.dayScheduleMode ?? 'everyDay',
        daysPerWeek: values.daysPerWeek,
        color: values.color ?? null,
        goalType: values.goalType ?? 'positive',
        goalPeriod: values.goalPeriod ?? 'day',
        customPeriodDays: values.customPeriodDays,
        description: values.description ?? '',
        listId: values.listId ?? 'default',
        priority: values.priority ?? 'none',
        stepAmount: values.stepAmount ?? 1,
        timerDefaultMode: values.timerDefaultMode ?? 'stopwatch',
        timerDefaultCountdownSeconds: values.timerDefaultCountdownSeconds ?? 900,
        reminders: values.reminders ?? [],
        quitStartedAt: values.type === 'quit' ? values.quitStartedAt || nowIso : null,
        quitMilestonesEnabled:
          values.type === 'quit' ? values.quitMilestonesEnabled ?? true : undefined,
        quitMilestones: values.type === 'quit' ? values.quitMilestones : undefined,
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
    return true;
  };

  const handleUpdateHabitPriority = async (habit: Habit, priority: HabitPriority) => {
    if ((habit.priority ?? 'none') === priority) return;
    const nowIso = new Date().toISOString();
    await db.habits.put({
      ...habit,
      priority,
      updatedAt: nowIso,
    });
    await reloadFromDb();
  };

  const handleSaveTask = async (name: string, dueDateKey: string | null, existingId?: string) => {
    const nowIso = new Date().toISOString();
    if (existingId) {
      const existing = habits.find((h) => h.id === existingId);
      if (!existing) return;
      await db.habits.put({ ...existing, name, dueDateKey, updatedAt: nowIso });
      showToast(t('toastUpdated', { name }));
    } else {
      const maxOrder = habits.reduce((m, h) => Math.max(m, h.sortOrder), -1);
      await db.habits.put({
        id: createId(),
        name,
        type: 'task',
        section: 'other',
        target: 1,
        unit: 'task',
        weeklyDays: [0, 1, 2, 3, 4, 5, 6],
        quitStartedAt: null,
        dueDateKey,
        sortOrder: maxOrder + 1,
        archived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      });
      showToast(t('toastAdded', { name }));
    }
    await reloadFromDb();
  };

  const handleToggleTask = async (task: Habit, dateKey = selectedDateKey) => {
    const nowIso = new Date().toISOString();
    const progressEntries = entries.filter(
      (e) => !e.deletedAt && e.habitId === task.id && e.kind === 'progress',
    );
    const done = progressEntries.reduce((s, e) => s + e.value, 0) >= 1;
    if (done) {
      await db.entries.bulkPut(
        progressEntries.map((e) => ({ ...e, deletedAt: nowIso, updatedAt: nowIso })),
      );
      await reloadFromDb();
    } else {
      await addProgressEntry(task, dateKey, 1);
    }
  };

  const addMeasureEntry = async (
    habit: Habit,
    dateKey: string,
    value: number,
    note = '',
  ) => {
    const nowIso = new Date().toISOString();
    await db.entries.put({
      id: createId(),
      habitId: habit.id,
      dateKey,
      kind: 'measure',
      value,
      note,
      occurredAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    });
    await reloadFromDb();
  };

  const handleDeleteHabit = async (habit: Habit) => {
    const nowIso = new Date().toISOString();
    await db.habits.put({ ...habit, deletedAt: nowIso, updatedAt: nowIso });
    await reloadFromDb();
    showToast(t('toastDeleted', { name: habit.name }));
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
    await reloadFromDb();
  };

  const toggleDayProgress = async (habit: Habit, dateKey: string) => {
    if (
      habit.type === 'quit' ||
      habit.type === 'mood' ||
      habit.type === 'weight' ||
      habit.type === 'task'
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
        await db.entries.bulkPut(
          dayEntries.map((e) => ({ ...e, deletedAt: nowIso, updatedAt: nowIso })),
        );
      } else {
        await addProgressEntry(habit, dateKey, habit.target > 0 ? habit.target : 1);
      }
      await reloadFromDb();
      return;
    }

    if (habit.type === 'count' || habit.type === 'journal') {
      await addProgressEntry(habit, dateKey, stepAmt);
      return;
    }

    if (currentTotal >= effectiveTarget - 1e-6 && (stepAmt === 1 || (isHoursHabit && (habit.stepAmount ?? 1) <= 1))) {
      await db.entries.bulkPut(
        dayEntries.map((e) => ({ ...e, deletedAt: nowIso, updatedAt: nowIso })),
      );
      await reloadFromDb();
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
      setJournalQuickNote('');
      setJournalQuickHabitId(habit.id);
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
      setMeasureModalDateKey(selectedDateKey);
      setMoodHabitId(habit.id);
      return;
    }
    if (habit.type === 'weight') {
      setMeasureModalDateKey(selectedDateKey);
      setWeightHabitId(habit.id);
    }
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
    if (dateKey > todayKey || delta === 0) return;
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
    if (dateKey > todayKey) return;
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
    const nowIso = new Date().toISOString();
    await db.entries.put({ ...existing, value, note, updatedAt: nowIso });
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
    const nowIso = new Date().toISOString();
    const targetHabit = habits.find((h) => h.id === habitId);
    const trimmed = note.trim();
    const itemsToPut: HabitEntry[] = [
      {
        id: createId(),
        habitId,
        dateKey,
        kind: 'note',
        value: 0,
        note,
        occurredAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      },
    ];
    if (targetHabit?.type === 'journal' && trimmed) {
      const unitLower = (targetHabit.unit || '').trim().toLowerCase();
      const autoAmount =
        unitLower === 'từ' || unitLower === 'word' || unitLower === 'words'
          ? Math.max(1, trimmed.split(/\s+/).length)
          : 1;
      itemsToPut.push({
        id: createId(),
        habitId,
        dateKey,
        kind: 'progress',
        value: autoAmount,
        note: trimmed,
        occurredAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      });
    }
    await db.entries.bulkPut(itemsToPut);
    await reloadFromDb();
    showToast(t('toastSavedNote'));
  };

  const handleDeleteEntry = async (entryId: string) => {
    const existing = entries.find((e) => e.id === entryId);
    if (!existing) return;
    const nowIso = new Date().toISOString();
    await db.entries.put({ ...existing, deletedAt: nowIso, updatedAt: nowIso });
    await reloadFromDb();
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
    await reloadFromDb();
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
      showToast(t('toastImported', { habits: res.mergedHabits, entries: res.mergedEntries }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('toastImportErr'));
    }
  };

  const detailHabit = habits.find((h) => h.id === detailHabitId) || null;
  const timerQuickHabit = habits.find((h) => h.id === timerQuickHabitId) || null;
  const quitResetHabit = habits.find((h) => h.id === quitResetHabitId) || null;
  const moodHabit = habits.find((h) => h.id === moodHabitId) || null;
  const weightHabit = habits.find((h) => h.id === weightHabitId) || null;
  const journalQuickHabit = habits.find((h) => h.id === journalQuickHabitId) || null;

  const moodCurrentValue = moodHabit
    ? buildMeasureByDate(entries, moodHabit.id).get(measureModalDateKey)
    : undefined;
  const weightLastValue = weightHabit
    ? getLatestMeasureOnOrBefore(buildMeasureByDate(entries, weightHabit.id), measureModalDateKey)?.value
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

  const activeTimerElapsedMs = getTimerElapsedMs(activeTimer, nowMs);
  const activeTimerElapsedSec = getTimerElapsedSeconds(activeTimer, nowMs);
  const showLiveTimerBanner =
    !timerDrawerOpen &&
    Boolean(activeTimer) &&
    (Boolean(activeTimer?.startedAtMs) || activeTimerElapsedMs > 0);
  const activeTimerHabit = activeTimer?.habitId
    ? habits.find((h) => h.id === activeTimer.habitId) || null
    : null;
  const bannerDisplayClock = activeTimer
    ? formatClock(
        activeTimer.mode === 'countdown'
          ? Math.max(0, activeTimer.targetSeconds - activeTimerElapsedSec)
          : activeTimerElapsedSec,
      )
    : '00:00';

  return (
    <I18nContext.Provider value={{ lang: settings.language, t }}>
      {!ready ? (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)] text-[var(--text-muted)] text-xs">
          {t('loadingOffline')}
        </div>
      ) : (
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col lg:flex-row">
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:border-r lg:border-[var(--border-subtle)] lg:bg-[var(--bg-inset)] lg:sticky lg:top-0 lg:h-screen p-4 justify-between">
            <div className="space-y-6">
              <div className="flex items-center justify-between px-2 pt-1">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] flex items-center justify-center font-bold text-sm shrink-0 shadow-xs">
                    H
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold tracking-tight leading-none truncate">
                      {t('appTitle')}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">
                      {t('monochromeSubtitle')}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTimerDrawerOpen(true)}
                  title={t('openTimer')}
                  aria-label={t('openTimer')}
                  className="h-8 w-8 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer relative shrink-0"
                >
                  <Timer className="w-4 h-4" />
                  {activeTimer?.startedAtMs ? (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--pill-bg)] animate-ping" />
                  ) : null}
                </button>
              </div>

              <nav className="space-y-1">
                {(
                  [
                    { id: 'habits', label: t('navHabits'), icon: CheckSquare },
                    { id: 'calendar', label: t('navMonthly'), icon: Calendar },
                    { id: 'stats', label: t('navStats'), icon: BarChart2 },
                    { id: 'journal', label: t('navJournal'), icon: FileText },
                    { id: 'settings', label: t('navSettings'), icon: SlidersHorizontal },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const isCurrent = active && !newHabitOpen && !detailHabit;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setNewHabitOpen(false);
                        setDetailHabitId(null);
                        setActiveTab(item.id);
                      }}
                      className={cn(
                        'w-full flex items-center gap-3 px-3.5 py-2 rounded-full text-[13px] transition-colors cursor-pointer whitespace-nowrap',
                        isCurrent
                          ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold border border-[var(--border-subtle)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] font-medium border border-transparent',
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-muted)]">{t('sidebarNasStatus')}</span>
                <span className="text-[var(--text-secondary)] font-medium">
                  {syncStatus.state === 'syncing'
                    ? t('sidebarSyncing')
                    : syncStatus.lastSyncedAt
                      ? t('sidebarSynced')
                      : t('sidebarOffline')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleManualSync(false)}
                className="w-full h-8 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)]/70 transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={cn('w-3.5 h-3.5', syncStatus.state === 'syncing' && 'animate-spin')}
                />
                {t('sidebarSyncBtn')}
              </button>
            </div>
          </aside>

          {/* Right Column: Live Timer Banner + Main Content Container */}
          <div className="flex-1 min-w-0 flex flex-col">
            {showLiveTimerBanner ? (
              <div className="sticky top-0 z-30 w-full bg-[var(--bg-app)]/95 backdrop-blur-md border-b border-[var(--border-subtle)] py-1.5 px-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => setTimerDrawerOpen(true)}
                  className="rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] px-4 py-1 text-xs font-semibold inline-flex items-center gap-2 shadow-sm hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer tabular-nums"
                >
                  <span
                    className={cn(
                      'w-2 h-2 rounded-full bg-[var(--pill-fg)]',
                      activeTimer?.startedAtMs ? 'animate-pulse' : 'opacity-50',
                    )}
                  />
                  <span>
                    {activeTimerHabit
                      ? t('timerBannerLabel', {
                          name: activeTimerHabit.name,
                          clock: bannerDisplayClock,
                        })
                      : t('timerBannerUnnamed', { clock: bannerDisplayClock })}
                  </span>
                  {!activeTimer?.startedAtMs ? (
                    <span className="opacity-75 font-medium">· {t('timerBannerPaused')}</span>
                  ) : null}
                </button>
              </div>
            ) : null}

            {/* Main Content Container */}
            <main className="flex-1 w-full max-w-md lg:max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-1 lg:py-5">
            {newHabitOpen ? (
              <NewHabitPage
                existingHabits={nonTaskHabits}
                onBack={() => setNewHabitOpen(false)}
                onOpenExistingHabit={handleOpenExistingHabit}
                onPickSuggestion={(draft) => {
                  setFormInitial(draft);
                  setEditingHabit(null);
                  setFormOpen(true);
                }}
                onCustomHabit={(prefillName?: string, trackingType?: HabitType) => {
                  const chosenType = trackingType || 'count';
                  const defaultDraft: HabitDraft =
                    chosenType === 'timer'
                      ? {
                          name: prefillName || '',
                          type: 'timer',
                          section: 'daily',
                          target: 30,
                          unit: settings.language === 'vi' ? 'phút' : 'minutes',
                          weeklyDays: [0, 1, 2, 3, 4, 5, 6],
                          color: null,
                          goalType: 'positive',
                          goalPeriod: 'day',
                          stepAmount: 1,
                          priority: 'none',
                          listId: 'default',
                          timerDefaultMode: 'stopwatch',
                          timerDefaultCountdownSeconds: 1800,
                          reminders: [],
                        }
                      : chosenType === 'quit'
                        ? {
                            name: prefillName || '',
                            type: 'quit',
                            section: 'daily',
                            target: 0,
                            unit: settings.language === 'vi' ? 'ngày' : 'days',
                            weeklyDays: [0, 1, 2, 3, 4, 5, 6],
                            color: null,
                            goalType: 'positive',
                            goalPeriod: 'day',
                            stepAmount: 1,
                            priority: 'none',
                            listId: 'default',
                            timerDefaultMode: 'stopwatch',
                            timerDefaultCountdownSeconds: 900,
                            reminders: [],
                          }
                        : chosenType === 'weight'
                          ? {
                              name: prefillName || '',
                              type: 'weight',
                              section: 'other',
                              target: 0,
                              unit: 'kg',
                              weeklyDays: [0, 1, 2, 3, 4, 5, 6],
                              color: null,
                              goalType: 'positive',
                              goalPeriod: 'day',
                              stepAmount: 1,
                              priority: 'none',
                              listId: 'default',
                              timerDefaultMode: 'stopwatch',
                              timerDefaultCountdownSeconds: 900,
                              reminders: [],
                            }
                          : {
                              name: prefillName || '',
                              type: chosenType,
                              section: 'daily',
                              target: 1,
                              unit: settings.language === 'vi' ? 'lần' : 'times',
                              weeklyDays: [0, 1, 2, 3, 4, 5, 6],
                              color: null,
                              goalType: 'positive',
                              goalPeriod: 'day',
                              stepAmount: 1,
                              priority: 'none',
                              listId: 'default',
                              timerDefaultMode: 'stopwatch',
                              timerDefaultCountdownSeconds: 900,
                              reminders: [],
                            };
                  setFormInitial(defaultDraft);
                  setEditingHabit(null);
                  setFormOpen(true);
                }}
              />
            ) : detailHabit ? (
              <HabitDetailSheet
                habit={detailHabit}
                entries={entries}
                initialDateKey={selectedDateKey}
                todayKey={todayKey}
                nowMs={nowMs}
                dayRolloverHour={settings.dayRolloverHour}
                onClose={() => setDetailHabitId(null)}
                onEditHabit={(h) => {
                  setEditingHabit(h);
                  setFormOpen(true);
                }}
                onUpdatePriority={handleUpdateHabitPriority}
                onDeleteHabit={handleDeleteHabit}
                onAdjustDayProgress={handleAdjustDayProgress}
                onSetDayTotal={handleSetDayTotal}
                onUpdateEntry={handleUpdateEntry}
                onDeleteEntry={handleDeleteEntry}
                onAddNote={(h, dk, note) => handleAddNote(h.id, dk, note)}
                onSkipDay={handleSkipDay}
                onOpenTimer={(h) => {
                  const hasRunningOrPaused =
                    Boolean(activeTimer?.startedAtMs) || getTimerElapsedMs(activeTimer, nowMs) > 0;
                  if (!activeTimer || (!hasRunningOrPaused && activeTimer.habitId !== h.id)) {
                    handleUpdateTimer({
                      habitId: h.id,
                      mode: h.timerDefaultMode || 'stopwatch',
                      targetSeconds:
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
                          : 15 * 60),
                      startedAtMs: null,
                      accumulatedSeconds: 0,
                      accumulatedMs: 0,
                      laps: [],
                      events: [],
                    });
                  }
                  setTimerDrawerOpen(true);
                }}
                onQuitResetAt={handleQuitResetAt}
                onQuitPauseAt={handleQuitPauseAt}
                onQuitResumeAt={handleQuitResumeAt}
                onCancelScheduledQuitResume={handleCancelScheduledQuitResume}
                onUpdateQuitStart={handleUpdateQuitStart}
                onDeleteQuitStart={handleDeleteQuitStart}
                onOpenMeasureModal={(h, dk) => {
                  setMeasureModalDateKey(dk);
                  if (h.type === 'mood') setMoodHabitId(h.id);
                  if (h.type === 'weight') setWeightHabitId(h.id);
                }}
              />
            ) : activeTab === 'habits' ? (
              <HabitsView
                habits={habits}
                entries={entries}
                settings={settings}
                selectedDateKey={selectedDateKey}
                todayKey={todayKey}
                nowMs={nowMs}
                activeTimer={activeTimer}
                syncStatus={syncStatus}
                onSelectDateKey={setSelectedDateKey}
                onUpdateSettings={handleUpdateSettings}
                onOpenStats={() => setActiveTab('stats')}
                onOpenTimer={() => setTimerDrawerOpen(true)}
                onCreateTask={() => {
                  setTaskDefaultDueKey(selectedDateKey);
                  setEditingTask(null);
                  setTaskFormOpen(true);
                }}
                onOpenNewHabit={() => setNewHabitOpen(true)}
                onToggleTask={(task) => handleToggleTask(task, selectedDateKey)}
                onEditTask={(task) => {
                  setEditingTask(task);
                  setTaskFormOpen(true);
                }}
                onSelectHabit={(h) => setDetailHabitId(h.id)}
                onQuickAction={handleQuickAction}
                onManualSync={() => handleManualSync(false)}
              />
            ) : activeTab === 'journal' ? (
              <JournalView
                habits={habits}
                entries={entries}
                todayKey={todayKey}
                onAddNote={handleAddNote}
                onDeleteEntry={handleDeleteEntry}
              />
            ) : activeTab === 'calendar' ? (
              <MonthlyView
                habits={habits}
                entries={entries}
                todayKey={todayKey}
                onEditTask={(task) => {
                  setEditingTask(task);
                  setTaskFormOpen(true);
                }}
                onToggleTask={(task, dk) => handleToggleTask(task, dk)}
                onAddTask={(dk) => {
                  setTaskDefaultDueKey(dk);
                  setEditingTask(null);
                  setTaskFormOpen(true);
                }}
              />
            ) : activeTab === 'stats' ? (
              <StatsView
                habits={habits}
                entries={entries}
                todayKey={todayKey}
                onBack={() => setActiveTab('habits')}
                onSelectHabit={(h) => setDetailHabitId(h.id)}
                onCellQuickToggle={toggleDayProgress}
                onShowToast={showToast}
              />
            ) : (
              <SettingsView
                settings={settings}
                syncStatus={syncStatus}
                habitCount={habits.filter((h) => !h.deletedAt).length}
                entryCount={entries.filter((e) => !e.deletedAt).length}
                onUpdateSettings={handleUpdateSettings}
                onManualSync={handleManualSync}
                onExportJson={handleExportJson}
                onImportJsonFile={handleImportJsonFile}
                onClearAllData={async () => {
                  await clearAllLocalData(true);
                  await reloadFromDb();
                  showToast(t('toastCleared'));
                }}
                onRestoreDemoData={async () => {
                  await restoreDemoData();
                  await reloadFromDb();
                  showToast(t('toastRestored'));
                }}
              />
            )}
          </main>
          </div>

          {/* Mobile Bottom 4-Icon Navigation Bar */}
          <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)]/70 bg-[var(--bg-app)]/95 backdrop-blur-md">
            <div className="max-w-md mx-auto grid grid-cols-4 h-16">
              {(
                [
                  { id: 'habits', label: t('habits'), icon: CheckSquare },
                  { id: 'journal', label: t('journalTitle'), icon: FileText },
                  { id: 'calendar', label: t('calendarTitle'), icon: Calendar },
                  { id: 'settings', label: t('settingsTitle'), icon: SlidersHorizontal },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active =
                  activeTab === item.id || (item.id === 'habits' && activeTab === 'stats');
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.label}
                    onClick={() => {
                      setNewHabitOpen(false);
                      setDetailHabitId(null);
                      setActiveTab(item.id);
                    }}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer',
                      active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                    )}
                  >
                    <Icon className={cn('w-5 h-5', active && 'stroke-[2.4]')} />
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Modals & Drawers */}
          <HabitFormModal
            open={formOpen}
            editingHabit={editingHabit}
            initialValues={formInitial}
            existingHabits={nonTaskHabits}
            customLists={settings.customLists || []}
            onCreateCustomList={handleCreateCustomList}
            onClose={() => {
              setFormOpen(false);
              setEditingHabit(null);
              setFormInitial(null);
            }}
            onOpenExistingHabit={handleOpenExistingHabit}
            onSave={async (values, existingId) => {
              const saved = await handleSaveHabit(values, existingId);
              if (!saved) return false;
              if (newHabitOpen) {
                setNewHabitOpen(false);
                setActiveTab('habits');
              }
              return true;
            }}
            onDelete={handleDeleteHabit}
          />

          <ModalSheet
            open={Boolean(journalQuickHabit)}
            onClose={() => setJournalQuickHabitId(null)}
            title={journalQuickHabit ? journalQuickHabit.name : t('journalQuickLogTitle')}
            subtitle={t('journalQuickLogTitle')}
            maxWidthClass="max-w-md"
            hideCloseButton
          >
            {journalQuickHabit ? (
              <form
                className="space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const trimmed = journalQuickNote.trim();
                  if (!trimmed) return;
                  await handleAddNote(journalQuickHabit.id, selectedDateKey, trimmed);
                  setJournalQuickHabitId(null);
                  setJournalQuickNote('');
                }}
              >
                <textarea
                  autoFocus
                  rows={4}
                  value={journalQuickNote}
                  onChange={(e) => setJournalQuickNote(e.target.value)}
                  placeholder={t('journalQuickLogPlaceholder')}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)] resize-none"
                />
                <div className="flex gap-2 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setJournalQuickHabitId(null)}
                  >
                    {t('cancel')}
                  </Button>
                  <Button type="submit" variant="primary" className="flex-1">
                    {t('saveNote')}
                  </Button>
                </div>
              </form>
            ) : null}
          </ModalSheet>

          <TaskFormModal
            open={taskFormOpen}
            editingTask={editingTask}
            defaultDueDateKey={taskDefaultDueKey}
            onClose={() => {
              setTaskFormOpen(false);
              setEditingTask(null);
            }}
            onSave={handleSaveTask}
            onDelete={handleDeleteHabit}
          />

          <MoodPickerModal
            habit={moodHabit}
            selectedDateKey={measureModalDateKey}
            currentValue={moodCurrentValue}
            onClose={() => setMoodHabitId(null)}
            onSave={(h, val, note) => addMeasureEntry(h, measureModalDateKey, val, note)}
          />

          <WeightLogModal
            habit={weightHabit}
            selectedDateKey={measureModalDateKey}
            lastValue={weightLastValue}
            onClose={() => setWeightHabitId(null)}
            onSave={(h, kg, note) => addMeasureEntry(h, measureModalDateKey, kg, note)}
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
            onStartTimer={(h) => {
              const now = Date.now();
              handleUpdateTimer({
                habitId: h.id,
                mode: h.timerDefaultMode || 'stopwatch',
                targetSeconds:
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
                    : 15 * 60),
                startedAtMs: now,
                accumulatedSeconds: 0,
                accumulatedMs: 0,
                laps: [],
                events: [{ id: createId(), kind: 'start', atMs: now }],
              });
              setTimerDrawerOpen(true);
            }}
          />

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
              const h = habits.find((item) => item.id === habitId);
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
            <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-full border border-[var(--border-subtle)] bg-[var(--pill-bg)] text-[var(--pill-fg)] px-4 py-2 text-xs font-semibold shadow-xl whitespace-nowrap">
              {toast}
            </div>
          ) : null}
        </div>
      )}
    </I18nContext.Provider>
  );
}
export default App;
