import type { MutableRefObject } from 'react';
import { normalizeHabitGoalType } from '@/lib/date';
import { db } from '@/lib/db';
import { findExistingJournalHabit, resolveQuitHabitSaveFields } from '@/lib/habitForm';
import { displayHabitName, type TKey } from '@/lib/i18n';
import { requestNotificationPermission, type AppNotificationPermission } from '@/lib/notifications';
import { createId, findDuplicateHabit, getActiveHabits } from '@/lib/utils';
import type { ActiveTimerState, AppSettings, Habit, HabitDraft, HabitReminder } from '@/types/habit';

export interface UseHabitLifecycleParams {
  habits: Habit[];
  settings: AppSettings;
  settingsRef: MutableRefObject<AppSettings>;
  activeTimer: ActiveTimerState | null;
  notificationPermission: AppNotificationPermission;
  setNotificationPermission: (perm: AppNotificationPermission) => void;
  syncHealthConnectNow: (options?: { days?: number; silent?: boolean }) => Promise<unknown>;
  handleUpdateTimer: (next: ActiveTimerState | null) => void;
  reloadFromDb: () => Promise<void>;
  upsertLocalHabits: (updated: Habit[]) => void;
  showToast: (msg: string) => void;
  t: (key: TKey, params?: Record<string, string | number>) => string;
}

/** Habit create / edit (save), archive, delete and restore. */
export function useHabitLifecycle({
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
}: UseHabitLifecycleParams) {
  const handleSaveHabit = async (values: HabitDraft, existingId?: string): Promise<boolean> => {
    const duplicate = findDuplicateHabit(habits, values.name, existingId);
    if (duplicate) {
      showToast(t('duplicateHabitToast', { name: displayHabitName(duplicate.name, settings.language) }));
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
      showToast(t('toastUpdated', { name: displayHabitName(values.name, settings.language) }));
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
      showToast(t('toastAdded', { name: displayHabitName(values.name, settings.language) }));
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

  const handleArchiveHabit = async (habit: Habit) => {
    const nowIso = new Date().toISOString();
    const updated = { ...habit, archived: true, updatedAt: nowIso };
    await db.habits.put(updated);
    upsertLocalHabits([updated]);
    if (activeTimer?.habitId === habit.id) {
      handleUpdateTimer({ ...activeTimer, habitId: '' });
    }
    showToast(t('toastArchived', { name: displayHabitName(habit.name, settings.language) }));
  };

  const handleDeleteHabit = async (habit: Habit) => {
    const nowIso = new Date().toISOString();
    const updated = { ...habit, deletedAt: nowIso, updatedAt: nowIso };
    await db.habits.put(updated);
    upsertLocalHabits([updated]);
    if (activeTimer?.habitId === habit.id) {
      handleUpdateTimer({ ...activeTimer, habitId: '' });
    }
    showToast(t('toastDeleted', { name: displayHabitName(habit.name, settings.language) }));
  };

  const handleRestoreHabit = async (habit: Habit): Promise<boolean> => {
    const activeHabitsList = getActiveHabits(habits).filter((h) => h.id !== habit.id);
    const activeConflict = findDuplicateHabit(activeHabitsList, habit.name);
    if (activeConflict) {
      showToast(t('restoreDuplicateBlockedToast', { name: displayHabitName(activeConflict.name, settings.language) }));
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
    showToast(t('toastRestoredHabit', { name: displayHabitName(habit.name, settings.language) }));
    return true;
  };

  const handleUpdateHabitReminders = async (habit: Habit, reminders: HabitReminder[]) => {
    const nowIso = new Date().toISOString();
    const updated: Habit = {
      ...habit,
      reminders,
      updatedAt: nowIso,
    };
    await db.habits.put(updated);
    upsertLocalHabits([updated]);
    const hasEnabledReminder = reminders.some((r) => r.enabled);
    if (
      hasEnabledReminder &&
      settings.notificationsEnabled !== false &&
      notificationPermission === 'prompt'
    ) {
      void requestNotificationPermission().then((perm) => setNotificationPermission(perm));
    }
  };

  return {
    handleSaveHabit,
    handleArchiveHabit,
    handleDeleteHabit,
    handleRestoreHabit,
    handleUpdateHabitReminders,
  };
}
