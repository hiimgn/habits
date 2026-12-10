import {
  buildMeasureByDate,
  getEffectiveDateKey,
  getHabitPeriodBounds,
  getHabitPeriodTotal,
  isHabitGoalSatisfied,
  normalizeHabitGoalType,
} from '@/lib/date';
import { buildHabitTotalsByDateForHabit } from '@/lib/journalNotes';
import type { Habit, HabitEntry, HabitGoalPeriod } from '@/types/habit';

export type HabitGroupKey = HabitGoalPeriod | 'other';

export const HABIT_GROUP_ORDER: readonly HabitGroupKey[] = [
  'day',
  'week',
  'month',
  'year',
  'custom',
  'other',
] as const;

export interface HabitGroup<T = Habit> {
  key: HabitGroupKey;
  habits: T[];
}

export interface GroupProgress {
  completed: number;
  total: number;
  ratio: number;
}

export interface HabitCompletionSnapshot {
  totalsByDate?: Map<string, number>;
  measureByDate?: Map<string, number>;
  dayRolloverHour?: number;
}

/**
 * Resolve which home-screen group a non-task habit belongs to:
 * - 'quit' -> 'other'
 * - 'count' | 'timer' | 'journal' | 'weight' | 'mood' -> habit.goalPeriod if valid, otherwise 'day'
 */
export function getHabitGroupKey(habit: Pick<Habit, 'type' | 'goalPeriod'>): HabitGroupKey {
  if (habit.type === 'quit') {
    return 'other';
  }
  switch (habit.goalPeriod) {
    case 'week':
    case 'month':
    case 'year':
    case 'custom':
    case 'day':
      return habit.goalPeriod;
    default:
      return 'day';
  }
}

/**
 * Purely group active non-task habits by their goal period (or 'other' for quit habits).
 * - Excludes deleted, archived, and 'task' records.
 * - Preserves input order within each group.
 * - Omits empty groups.
 */
export function groupHabitsByPeriod<T extends Habit = Habit>(
  habits: readonly T[],
): HabitGroup<T>[] {
  const buckets: Record<HabitGroupKey, T[]> = {
    day: [],
    week: [],
    month: [],
    year: [],
    custom: [],
    other: [],
  };

  for (const habit of habits) {
    if (habit.deletedAt || habit.archived || habit.type === 'task') continue;
    buckets[getHabitGroupKey(habit)].push(habit);
  }

  return HABIT_GROUP_ORDER.filter((key) => buckets[key].length > 0).map((key) => ({
    key,
    habits: buckets[key],
  }));
}

/**
 * Evaluate whether a single habit satisfies its goal for the active period containing selectedDateKey:
 * - mood / weight: has at least 1 measurement logged inside [startKey, endKey] of the active goalPeriod
 * - quit: always false (never counted toward group progress)
 * - count / timer / journal: period total satisfies isHabitGoalSatisfied(habit, periodTotal)
 */
export function isHabitCompletedInPeriod(
  habit: Pick<
    Habit,
    'id' | 'type' | 'target' | 'goalType' | 'goalPeriod' | 'customPeriodDays' | 'createdAt'
  > & { unit?: string },
  entries: readonly HabitEntry[],
  selectedDateKey: string,
  snapshot?: HabitCompletionSnapshot,
): boolean {
  if (habit.type === 'quit') return false;
  if (habit.type === 'mood' || habit.type === 'weight') {
    const measureByDate = snapshot?.measureByDate ?? buildMeasureByDate(entries as HabitEntry[], habit.id);
    const { startKey, endKey, period } = getHabitPeriodBounds(habit, selectedDateKey);
    if (period === 'day') {
      return measureByDate.has(selectedDateKey);
    }
    for (const dk of measureByDate.keys()) {
      if (dk >= startKey && dk <= endKey) {
        return true;
      }
    }
    return false;
  }
  const totalsByDate =
    snapshot?.totalsByDate ??
    buildHabitTotalsByDateForHabit(
      { id: habit.id, type: habit.type, unit: habit.unit ?? '' },
      entries as HabitEntry[],
      snapshot?.dayRolloverHour ?? 0,
    );
  const periodTotal = getHabitPeriodTotal(habit, totalsByDate, selectedDateKey);
  return isHabitGoalSatisfied(habit, periodTotal);
}

/**
 * Compute completion progress (completed / total) for a group of habits across their active periods.
 * Excludes negative (Hạn chế), quit, and task habits from both numerator and denominator.
 */
export function getGroupProgress(
  habits: readonly Habit[],
  entries: readonly HabitEntry[],
  selectedDateKey: string,
  snapshotsByHabitId?: ReadonlyMap<string, HabitCompletionSnapshot>,
): GroupProgress {
  const eligible = habits.filter(
    (habit) =>
      habit.type !== 'quit' &&
      habit.type !== 'task' &&
      normalizeHabitGoalType(habit.goalType) !== 'negative',
  );
  const total = eligible.length;
  if (total === 0) {
    return { completed: 0, total: 0, ratio: 0 };
  }
  let completed = 0;
  for (const habit of eligible) {
    if (
      isHabitCompletedInPeriod(
        habit,
        entries,
        selectedDateKey,
        snapshotsByHabitId?.get(habit.id),
      )
    ) {
      completed += 1;
    }
  }
  return {
    completed,
    total,
    ratio: completed / total,
  };
}

/** Determine whether a task has been completed based on non-deleted progress entries. */
export function isTaskCompleted(entries: readonly HabitEntry[], taskId: string): boolean {
  let total = 0;
  for (const entry of entries) {
    if (!entry.deletedAt && entry.habitId === taskId && entry.kind === 'progress') {
      total += entry.value;
    }
  }
  return total >= 1;
}

export interface OverdueTasksOptions {
  now?: Date;
  dayRolloverHour?: number;
  /** Optional pre-computed effective todayKey (must come from getEffectiveDateKey). */
  todayKey?: string;
}

/**
 * Return overdue incomplete tasks sorted oldest due date first.
 * A task is overdue iff:
 * - active (not deleted, not archived, type === 'task')
 * - has a dueDateKey strictly earlier than todayKey (using app dayRolloverHour via getEffectiveDateKey)
 * - not yet completed
 */
export function getOverdueTasks<T extends Habit = Habit>(
  habits: readonly T[],
  entries: readonly HabitEntry[],
  options: OverdueTasksOptions = {},
): T[] {
  const effectiveTodayKey =
    options.todayKey ??
    getEffectiveDateKey(options.now ?? new Date(), options.dayRolloverHour ?? 0);

  return habits
    .filter((habit) => {
      if (habit.deletedAt || habit.archived || habit.type !== 'task') return false;
      if (!habit.dueDateKey) return false;
      if (habit.dueDateKey >= effectiveTodayKey) return false;
      return !isTaskCompleted(entries, habit.id);
    })
    .sort((a, b) => {
      const dueA = a.dueDateKey || '';
      const dueB = b.dueDateKey || '';
      if (dueA !== dueB) return dueA.localeCompare(dueB);
      return a.createdAt.localeCompare(b.createdAt);
    });
}

/**
 * Resolve default due date key when opening the Add Task modal from the date strip:
 * - If selectedDateKey is today or in the future (>= todayKey), keep selectedDateKey.
 * - If selectedDateKey is in the past (< todayKey), clamp to todayKey
 *   (computed via getEffectiveDateKey with settings.dayRolloverHour).
 */
export function getDefaultTaskDueDateKey(
  selectedDateKey: string,
  todayKey: string,
): string {
  if (!selectedDateKey) return todayKey;
  return selectedDateKey >= todayKey ? selectedDateKey : todayKey;
}
