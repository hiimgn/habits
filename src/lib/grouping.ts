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
      const rank = (p?: string) => (p === 'high' ? 3 : p === 'medium' ? 2 : p === 'low' ? 1 : 0);
      const prioCmp = rank(b.priority) - rank(a.priority);
      if (prioCmp !== 0) return prioCmp;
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

export type DoneLookup<T extends Pick<Habit, 'id'>> =
  | ReadonlyMap<string, boolean>
  | Readonly<Record<string, boolean>>
  | ((habit: T) => boolean);

function resolveHabitDone<T extends Pick<Habit, 'id'>>(
  habit: T,
  isDoneById: DoneLookup<T>,
): boolean {
  if (typeof isDoneById === 'function') {
    return Boolean(isDoneById(habit));
  }
  if (isDoneById instanceof Map || (typeof (isDoneById as ReadonlyMap<string, boolean>).get === 'function')) {
    return Boolean((isDoneById as ReadonlyMap<string, boolean>).get(habit.id));
  }
  return Boolean((isDoneById as Readonly<Record<string, boolean>>)[habit.id]);
}

/**
 * Pure 3-tier display sort for habits within a period group ('day' | 'week' | 'month' | 'year' | 'custom'):
 * (a) incomplete positive/normal habits -> (b) completed positive/normal habits -> (c) negative ('Hạn chế') habits.
 * Preserves input order stably within each tier. Negative habits always remain in tier (c).
 */
export function sortHabitsInGroup<T extends Pick<Habit, 'id' | 'goalType'>>(
  habits: readonly T[],
  isDoneById: DoneLookup<T>,
): T[] {
  const tierIncomplete: T[] = [];
  const tierCompleted: T[] = [];
  const tierNegative: T[] = [];

  for (const habit of habits) {
    if (normalizeHabitGoalType(habit.goalType) === 'negative') {
      tierNegative.push(habit);
    } else if (resolveHabitDone(habit, isDoneById)) {
      tierCompleted.push(habit);
    } else {
      tierIncomplete.push(habit);
    }
  }

  return [...tierIncomplete, ...tierCompleted, ...tierNegative];
}

export interface RestrictOnlyGroupProgress {
  count: number;
  ratio: number;
}

/**
 * Return true iff the group is a period group ('day' | 'week' | 'month' | 'year' | 'custom')
 * with >= 1 active non-quit/non-task habit and ALL of them are negative ('Hạn chế').
 */
export function isRestrictOnlyGroup(
  groupKey: HabitGroupKey,
  habits: readonly Pick<Habit, 'type' | 'goalType'>[],
): boolean {
  if (groupKey === 'other') return false;
  const eligible = habits.filter((h) => h.type !== 'quit' && h.type !== 'task');
  return (
    eligible.length > 0 &&
    eligible.every((h) => normalizeHabitGoalType(h.goalType) === 'negative')
  );
}

/**
 * Compute average remaining budget ratio [0..1] for a period group containing ONLY negative ('Hạn chế') habits.
 * Returns null if the group has zero eligible habits or contains any positive/normal habit.
 * Each negative habit's remaining ratio is clamp((limit - used) / limit, 0, 1) over its own goalPeriod
 * (when limit === 0: 1 if used <= 0, 0 if used > 0).
 */
export function getRestrictOnlyGroupProgress(
  habits: readonly Habit[],
  entries: readonly HabitEntry[],
  selectedDateKey: string,
  snapshotsByHabitId?: ReadonlyMap<string, HabitCompletionSnapshot>,
): RestrictOnlyGroupProgress | null {
  const eligible = habits.filter(
    (habit) => habit.type !== 'quit' && habit.type !== 'task',
  );
  if (
    eligible.length === 0 ||
    eligible.some((habit) => normalizeHabitGoalType(habit.goalType) !== 'negative')
  ) {
    return null;
  }

  let ratioSum = 0;
  for (const habit of eligible) {
    const snapshot = snapshotsByHabitId?.get(habit.id);
    const totalsByDate =
      snapshot?.totalsByDate ??
      buildHabitTotalsByDateForHabit(
        { id: habit.id, type: habit.type, unit: habit.unit ?? '' },
        entries as HabitEntry[],
        snapshot?.dayRolloverHour ?? 0,
      );
    const used = getHabitPeriodTotal(habit, totalsByDate, selectedDateKey);
    const limit = Number.isFinite(habit.target) ? Math.max(0, habit.target) : 0;
    const remainingRatio =
      limit <= 0
        ? used <= 0
          ? 1
          : 0
        : Math.max(0, Math.min(1, (limit - used) / limit));
    ratioSum += remainingRatio;
  }

  return {
    count: eligible.length,
    ratio: Math.max(0, Math.min(1, ratioSum / eligible.length)),
  };
}

export type GroupCollapseSource = 'default' | 'auto' | 'manual';

export interface GroupCollapseRecord {
  collapsed: boolean;
  source: GroupCollapseSource;
  suppressAutoCollapse: boolean;
}

export function getEffectiveGroupCollapsed(
  record: GroupCollapseRecord | undefined,
  isRestrictOnly: boolean,
): boolean {
  if (record !== undefined) {
    return record.collapsed;
  }
  return isRestrictOnly;
}

export function resolveGroupCollapseOnManualToggle(
  record: GroupCollapseRecord | undefined,
  isRestrictOnly: boolean,
  isGroupDone = false,
): GroupCollapseRecord {
  const currentlyCollapsed = getEffectiveGroupCollapsed(record, isRestrictOnly);
  const nextCollapsed = !currentlyCollapsed;
  return {
    collapsed: nextCollapsed,
    source: 'manual',
    suppressAutoCollapse: nextCollapsed || isGroupDone,
  };
}

export function shouldAutoCollapseGroup(params: {
  hasNormalHabits: boolean;
  prevGroupDone: boolean;
  nextGroupDone: boolean;
  record: GroupCollapseRecord | undefined;
}): boolean {
  const { hasNormalHabits, prevGroupDone, nextGroupDone, record } = params;
  if (!hasNormalHabits) return false;
  if (prevGroupDone || !nextGroupDone) return false;
  if (record?.suppressAutoCollapse) return false;
  if (record?.collapsed) return false;
  return true;
}

export interface GroupCompletionTransitionResult {
  nextRecord?: GroupCollapseRecord;
  scheduleAutoCollapse: boolean;
  cancelAutoCollapse: boolean;
}

export function resolveGroupCollapseOnCompletionChange(params: {
  hasNormalHabits: boolean;
  prevGroupDone: boolean;
  nextGroupDone: boolean;
  record: GroupCollapseRecord | undefined;
}): GroupCompletionTransitionResult {
  const { hasNormalHabits, prevGroupDone, nextGroupDone, record } = params;

  if (!hasNormalHabits) {
    return {
      scheduleAutoCollapse: false,
      cancelAutoCollapse: true,
    };
  }

  // Group transitioned from done -> not-done (e.g., undo or new incomplete habit added)
  if (!nextGroupDone) {
    if (record?.collapsed && record.source === 'auto') {
      return {
        nextRecord: {
          collapsed: false,
          source: 'default',
          suppressAutoCollapse: false,
        },
        scheduleAutoCollapse: false,
        cancelAutoCollapse: true,
      };
    }
    if (record?.suppressAutoCollapse && !record.collapsed) {
      return {
        nextRecord: {
          ...record,
          suppressAutoCollapse: false,
        },
        scheduleAutoCollapse: false,
        cancelAutoCollapse: true,
      };
    }
    return {
      scheduleAutoCollapse: false,
      cancelAutoCollapse: true,
    };
  }

  // Group transitioned from not-done -> done
  if (shouldAutoCollapseGroup({ hasNormalHabits, prevGroupDone, nextGroupDone, record })) {
    return {
      scheduleAutoCollapse: true,
      cancelAutoCollapse: false,
    };
  }

  return {
    scheduleAutoCollapse: false,
    cancelAutoCollapse: false,
  };
}

/**
 * Determine whether a HabitCard name pill should step down 2 zinc tones (--bar-1 / --text-primary):
 * - Positive count/timer/journal habits when periodValue >= target.
 * - Negative ('Hạn chế') habits when target > 0 and periodValue >= target (exhausted or exceeded).
 * - Negative habits with target === 0 never dim.
 */
export function isHabitNamePillDimmed(
  habit: Pick<Habit, 'type' | 'target'> & { goalType?: Habit['goalType'] | string },
  periodValue: number,
): boolean {
  const goalType = normalizeHabitGoalType(habit.goalType);
  if (goalType === 'negative') {
    return habit.target > 0 && periodValue >= habit.target - 1e-6;
  }
  return (
    (habit.type === 'count' || habit.type === 'timer' || habit.type === 'journal') &&
    periodValue >= habit.target
  );
}


