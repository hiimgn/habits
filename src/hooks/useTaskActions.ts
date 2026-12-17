import type { TaskSavePayload } from '@/components/TaskFormModal';
import { getEffectiveDateKey } from '@/lib/date';
import { db } from '@/lib/db';
import type { TKey } from '@/lib/i18n';
import {
  computeNextTaskDueDate,
  formatTaskShortDayMonth,
  normalizeTaskNote,
  normalizeTaskPriority,
  normalizeTaskRecurrence,
} from '@/lib/tasks';
import { createId } from '@/lib/utils';
import type { AppSettings, Habit, HabitEntry, TaskPriority } from '@/types/habit';

export interface UseTaskActionsParams {
  habits: Habit[];
  entries: HabitEntry[];
  settings: AppSettings;
  selectedDateKey: string;
  reloadFromDb: () => Promise<void>;
  upsertLocalHabits: (updated: Habit[]) => void;
  showToast: (msg: string) => void;
  t: (key: TKey, params?: Record<string, string | number>) => string;
}

/** Task create / edit, quick add, toggle (with recurrence) and bulk delete of completed tasks. */
export function useTaskActions({
  habits,
  entries,
  settings,
  selectedDateKey,
  reloadFromDb,
  upsertLocalHabits,
  showToast,
  t,
}: UseTaskActionsParams) {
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

  return {
    handleSaveTask,
    handleQuickAddTask,
    handleToggleTask,
    handleDeleteCompletedTasks,
  };
}
