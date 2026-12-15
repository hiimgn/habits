import { addDays, formatDateKey, getEffectiveDateKey, parseDateKey } from '@/lib/date';
import type { Lang } from '@/lib/i18n';
import { matchesJournalSearch } from '@/lib/journalNotes';
import type { Habit, HabitEntry, TaskPriority, TaskRecurrence } from '@/types/habit';

export const MAX_TASK_NOTE_LENGTH = 500;
export const TASK_COMPLETED_PAGE_SIZE = 50;

export type TaskCalendarMode = 'byDay' | 'all';

export type TaskDotPriority = 'high' | 'medium' | 'low' | 'none';

export const TASK_PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};

const VI_WEEKDAYS_BY_JS_DAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;
const EN_WEEKDAYS_BY_JS_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function normalizeTaskPriority(priority?: string | null): TaskPriority {
  if (priority === 'low' || priority === 'medium' || priority === 'high') {
    return priority;
  }
  return 'none';
}

export function normalizeTaskRecurrence(recurrence?: string | null): TaskRecurrence {
  if (
    recurrence === 'daily' ||
    recurrence === 'weekly' ||
    recurrence === 'monthly' ||
    recurrence === 'yearly'
  ) {
    return recurrence;
  }
  return 'none';
}

function addMonthsClamped(dateKey: string, months: number, anchorDay: number): string {
  const dt = parseDateKey(dateKey);
  const targetMonthIndex = dt.getFullYear() * 12 + dt.getMonth() + months;
  const nextYear = Math.floor(targetMonthIndex / 12);
  const nextMonth0 = ((targetMonthIndex % 12) + 12) % 12;
  const maxDayInMonth = new Date(nextYear, nextMonth0 + 1, 0).getDate();
  const clampedDay = Math.min(anchorDay, maxDayInMonth);
  return formatDateKey(new Date(nextYear, nextMonth0, clampedDay, 12, 0, 0, 0));
}

function stepRecurrenceOnce(
  dateKey: string,
  recurrence: Exclude<TaskRecurrence, 'none'>,
  anchorDay: number,
): string {
  switch (recurrence) {
    case 'daily':
      return addDays(dateKey, 1);
    case 'weekly':
      return addDays(dateKey, 7);
    case 'monthly':
      return addMonthsClamped(dateKey, 1, anchorDay);
    case 'yearly':
      return addMonthsClamped(dateKey, 12, anchorDay);
  }
}

/**
 * Compute the next due date for a recurring task after completion.
 * Preserves the original anchor day-of-month (clamped for shorter months/leap years)
 * and advances past `todayKey` if the completed task was overdue.
 */
export function computeNextTaskDueDate(
  currentDueDateKey: string | null | undefined,
  recurrence: TaskRecurrence | undefined,
  todayKey: string,
): string | null {
  const cleanRec = normalizeTaskRecurrence(recurrence);
  if (cleanRec === 'none') return null;

  const baseKey = currentDueDateKey || todayKey;
  const anchorDay = parseDateKey(baseKey).getDate();
  let nextKey = stepRecurrenceOnce(baseKey, cleanRec, anchorDay);
  for (let guard = 0; guard < 1200 && nextKey <= todayKey; guard += 1) {
    nextKey = stepRecurrenceOnce(nextKey, cleanRec, anchorDay);
  }
  return nextKey;
}

export function normalizeTaskNote(note?: string | null): string {
  if (typeof note !== 'string') return '';
  return note.length > MAX_TASK_NOTE_LENGTH ? note.slice(0, MAX_TASK_NOTE_LENGTH) : note;
}

function getSafeDateFromIso(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const dt = new Date(iso);
  return Number.isFinite(dt.getTime()) ? dt : null;
}

export function deriveLegacyCompletedDateKey(
  habit: Pick<Habit, 'dueDateKey' | 'createdAt' | 'updatedAt'>,
  dayRolloverHour = 0,
): string {
  if (habit.dueDateKey) {
    return habit.dueDateKey;
  }
  const createdDt = getSafeDateFromIso(habit.createdAt) ?? getSafeDateFromIso(habit.updatedAt);
  if (createdDt) {
    return getEffectiveDateKey(createdDt, dayRolloverHour);
  }
  return getEffectiveDateKey(new Date(), dayRolloverHour);
}

export interface NormalizeTaskOptions {
  completed?: boolean;
  completedEntryOccurredAt?: string | null;
  dayRolloverHour?: number;
}

/**
 * Pure, idempotent normalization for task records (`type === 'task'`).
 * Never alters `updatedAt` so sync conflict resolution remains intact.
 * For legacy completed tasks missing `completedDateKey`, derives it from `dueDateKey`
 * or falls back to effective date of `createdAt`.
 */
export function normalizeTaskRecord(
  habit: Habit,
  options: NormalizeTaskOptions = {},
): Habit {
  if (habit.type !== 'task') {
    return habit;
  }

  const nextPriority = normalizeTaskPriority(habit.priority);
  const nextRecurrence = habit.dueDateKey
    ? normalizeTaskRecurrence(habit.taskRecurrence)
    : 'none';
  const nextNote = normalizeTaskNote(habit.note);
  let nextCompletedDateKey: string | null = habit.completedDateKey ?? null;
  let nextCompletedAt: string | null = habit.completedAt ?? null;

  if (options.completed) {
    if (!nextCompletedDateKey) {
      nextCompletedDateKey = deriveLegacyCompletedDateKey(
        habit,
        options.dayRolloverHour ?? 0,
      );
    }
    if (!nextCompletedAt) {
      const occurredDt = getSafeDateFromIso(options.completedEntryOccurredAt);
      const updatedDt = getSafeDateFromIso(habit.updatedAt);
      const createdDt = getSafeDateFromIso(habit.createdAt);
      if (occurredDt) {
        nextCompletedAt = occurredDt.toISOString();
      } else if (updatedDt) {
        nextCompletedAt = updatedDt.toISOString();
      } else if (createdDt) {
        nextCompletedAt = createdDt.toISOString();
      } else {
        nextCompletedAt = parseDateKey(nextCompletedDateKey).toISOString();
      }
    }
  }

  if (
    habit.priority === nextPriority &&
    (habit.taskRecurrence ?? 'none') === nextRecurrence &&
    habit.note === nextNote &&
    habit.completedAt === nextCompletedAt &&
    habit.completedDateKey === nextCompletedDateKey
  ) {
    return habit;
  }

  return {
    ...habit,
    priority: nextPriority,
    taskRecurrence: nextRecurrence,
    note: nextNote,
    completedAt: nextCompletedAt,
    completedDateKey: nextCompletedDateKey,
  };
}

function getActiveTaskProgressMap(
  entries: readonly HabitEntry[],
): Map<string, { value: number; latestOccurredAt: string | null }> {
  const map = new Map<string, { value: number; latestOccurredAt: string | null }>();
  for (const entry of entries) {
    if (entry.deletedAt || entry.kind !== 'progress') continue;
    const prev = map.get(entry.habitId);
    const nextVal = (prev?.value ?? 0) + entry.value;
    let latestOccurredAt = prev?.latestOccurredAt ?? null;
    if (!latestOccurredAt || (entry.occurredAt && entry.occurredAt > latestOccurredAt)) {
      latestOccurredAt = entry.occurredAt || latestOccurredAt;
    }
    map.set(entry.habitId, { value: nextVal, latestOccurredAt });
  }
  return map;
}

/**
 * Normalize all task records in `habits` using active progress entries to backfill legacy
 * `completedDateKey` / `completedAt` without changing `updatedAt`.
 */
export function normalizeTasksWithEntries(
  habits: readonly Habit[],
  entries: readonly HabitEntry[],
  dayRolloverHour = 0,
): Habit[] {
  const progressByTaskId = getActiveTaskProgressMap(entries);
  let changed = false;
  const result = habits.map((habit) => {
    if (habit.type !== 'task') return habit;
    const progress = progressByTaskId.get(habit.id);
    const completed = (progress?.value ?? 0) >= 1;
    const next = normalizeTaskRecord(habit, {
      completed,
      completedEntryOccurredAt: progress?.latestOccurredAt ?? null,
      dayRolloverHour,
    });
    if (next !== habit) changed = true;
    return next;
  });
  return changed ? result : (habits as Habit[]);
}

export type TaskDoneLookup =
  | ReadonlyMap<string, boolean>
  | Readonly<Record<string, boolean>>
  | ((task: Habit) => boolean);

export interface TaskQueryOptions {
  entries?: readonly HabitEntry[];
  doneById?: TaskDoneLookup;
  dayRolloverHour?: number;
}

function resolveTaskDone(
  task: Habit,
  progressMap: Map<string, { value: number; latestOccurredAt: string | null }> | null,
  doneById?: TaskDoneLookup,
): boolean {
  if (doneById) {
    if (typeof doneById === 'function') {
      return Boolean(doneById(task));
    }
    if (typeof (doneById as ReadonlyMap<string, boolean>).get === 'function') {
      const map = doneById as ReadonlyMap<string, boolean>;
      if (map.has(task.id)) return Boolean(map.get(task.id));
    } else {
      const rec = doneById as Readonly<Record<string, boolean>>;
      if (task.id in rec) return Boolean(rec[task.id]);
    }
  }
  if (progressMap) {
    return (progressMap.get(task.id)?.value ?? 0) >= 1;
  }
  return Boolean(task.completedDateKey || task.completedAt);
}

export function getTaskCompletedDateKey(
  task: Pick<Habit, 'completedDateKey' | 'completedAt' | 'dueDateKey' | 'createdAt' | 'updatedAt'>,
  dayRolloverHour = 0,
): string {
  if (task.completedDateKey) return task.completedDateKey;
  const completedDt = getSafeDateFromIso(task.completedAt);
  if (completedDt) {
    return getEffectiveDateKey(completedDt, dayRolloverHour);
  }
  return deriveLegacyCompletedDateKey(task, dayRolloverHour);
}

function getTaskCompletedSortStamp(
  task: Pick<Habit, 'completedAt' | 'completedDateKey' | 'updatedAt' | 'createdAt'>,
): string {
  if (task.completedAt) return task.completedAt;
  if (task.completedDateKey) return `${task.completedDateKey}T23:59:59.999Z`;
  return task.updatedAt || task.createdAt || '';
}

function comparePriorityDesc(a: Habit, b: Habit): number {
  const rankA = TASK_PRIORITY_RANK[normalizeTaskPriority(a.priority)];
  const rankB = TASK_PRIORITY_RANK[normalizeTaskPriority(b.priority)];
  return rankB - rankA;
}

function compareOverdueTasks(a: Habit, b: Habit): number {
  const dueA = a.dueDateKey || '';
  const dueB = b.dueDateKey || '';
  if (dueA !== dueB) return dueA.localeCompare(dueB);
  const prioCmp = comparePriorityDesc(a, b);
  if (prioCmp !== 0) return prioCmp;
  const createdCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
  if (createdCmp !== 0) return createdCmp;
  return a.id.localeCompare(b.id);
}

function compareTodoTasks(a: Habit, b: Habit): number {
  const prioCmp = comparePriorityDesc(a, b);
  if (prioCmp !== 0) return prioCmp;
  const hasDueA = Boolean(a.dueDateKey);
  const hasDueB = Boolean(b.dueDateKey);
  if (hasDueA !== hasDueB) return hasDueA ? -1 : 1;
  if (a.dueDateKey && b.dueDateKey && a.dueDateKey !== b.dueDateKey) {
    return a.dueDateKey.localeCompare(b.dueDateKey);
  }
  const createdCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
  if (createdCmp !== 0) return createdCmp;
  return a.id.localeCompare(b.id);
}

function compareCompletedTasks(a: Habit, b: Habit): number {
  const stampA = getTaskCompletedSortStamp(a);
  const stampB = getTaskCompletedSortStamp(b);
  const msA = stampA ? Date.parse(stampA) : NaN;
  const msB = stampB ? Date.parse(stampB) : NaN;
  if (Number.isFinite(msA) && Number.isFinite(msB) && msA !== msB) {
    return msB - msA;
  }
  if (stampA !== stampB) return stampB.localeCompare(stampA);
  const createdCmp = (b.createdAt || '').localeCompare(a.createdAt || '');
  if (createdCmp !== 0) return createdCmp;
  return b.id.localeCompare(a.id);
}

export interface TaskUpcomingBucket {
  dateKey: string;
  tasks: Habit[];
}

export interface TaskGroupsResult {
  overdue: Habit[];
  todo: Habit[];
  today: Habit[];
  upcoming: TaskUpcomingBucket[];
  noDue: Habit[];
  completed: Habit[];
}

/**
 * Pure grouping & sorting for active Tasks on the Calendar tab.
 * Guarantees every active task appears in AT MOST ONE bucket (strictly disjoint):
 * - Excludes deleted, archived, and non-task records.
 * - Mode `'byDay'`:
 *   - `overdue`: incomplete & `dueDateKey < todayKey` (sorted oldest due asc, priority desc)
 *   - `todo`: incomplete & (`!dueDateKey` or (`dueDateKey >= todayKey && dueDateKey === selectedDateKey`))
 *   - `completed`: completed & (`dueDateKey === selectedDateKey` OR `completedDateKey === selectedDateKey`)
 * - Mode `'all'`:
 *   - `overdue`: incomplete & `dueDateKey < todayKey`
 *   - `today`: incomplete & `dueDateKey === todayKey`
 *   - `upcoming`: incomplete & `dueDateKey > todayKey`, grouped by ascending `dateKey`
 *   - `noDue`: incomplete & `!dueDateKey`
 *   - `todo`: flat concatenation of `[...today, ...upcoming.flatMap(u => u.tasks), ...noDue]`
 *   - `completed`: all completed active tasks sorted newest completed first
 */
export function getTaskGroups(
  tasks: readonly Habit[],
  mode: TaskCalendarMode,
  selectedDateKey: string,
  todayKey: string,
  options: TaskQueryOptions = {},
): TaskGroupsResult {
  const progressMap = options.entries ? getActiveTaskProgressMap(options.entries) : null;
  const rolloverHour = options.dayRolloverHour ?? 0;

  const overdue: Habit[] = [];
  const todo: Habit[] = [];
  const today: Habit[] = [];
  const upcomingMap = new Map<string, Habit[]>();
  const noDue: Habit[] = [];
  const completed: Habit[] = [];

  for (const task of tasks) {
    if (!task || task.deletedAt || task.archived || task.type !== 'task') continue;
    const done = resolveTaskDone(task, progressMap, options.doneById);

    if (done) {
      if (mode === 'all') {
        completed.push(task);
      } else {
        const compKey = getTaskCompletedDateKey(task, rolloverHour);
        if (task.dueDateKey === selectedDateKey || compKey === selectedDateKey) {
          completed.push(task);
        }
      }
      continue;
    }

    const due = task.dueDateKey || null;
    if (due && due < todayKey) {
      overdue.push(task);
      continue;
    }

    if (mode === 'byDay') {
      if (!due || due === selectedDateKey) {
        todo.push(task);
      }
      continue;
    }

    if (!due) {
      noDue.push(task);
    } else if (due === todayKey) {
      today.push(task);
    } else {
      const bucket = upcomingMap.get(due);
      if (bucket) {
        bucket.push(task);
      } else {
        upcomingMap.set(due, [task]);
      }
    }
  }

  overdue.sort(compareOverdueTasks);
  completed.sort(compareCompletedTasks);

  if (mode === 'byDay') {
    todo.sort(compareTodoTasks);
    return {
      overdue,
      todo,
      today: [],
      upcoming: [],
      noDue: [],
      completed,
    };
  }

  today.sort(compareTodoTasks);
  noDue.sort(compareTodoTasks);

  const upcoming: TaskUpcomingBucket[] = Array.from(upcomingMap.keys())
    .sort((a, b) => a.localeCompare(b))
    .map((dateKey) => {
      const list = upcomingMap.get(dateKey)!;
      list.sort(compareTodoTasks);
      return { dateKey, tasks: list };
    });

  return {
    overdue,
    todo: [...today, ...upcoming.flatMap((b) => b.tasks), ...noDue],
    today,
    upcoming,
    noDue,
    completed,
  };
}

/**
 * Determine the highest-priority indicator dot for a single calendar cell.
 * Only considers incomplete, non-deleted, non-archived tasks WITH a non-empty `dueDateKey`.
 * Priority hierarchy: `high` -> `medium` -> `low` -> `none` (when >= 1 task exists without priority).
 * Returns `null` when zero eligible tasks exist.
 */
export function getDayDot(
  tasksOfDay: readonly Habit[],
  options: TaskQueryOptions = {},
): TaskDotPriority | null {
  const progressMap = options.entries ? getActiveTaskProgressMap(options.entries) : null;
  let bestRank = -1;

  for (const task of tasksOfDay) {
    if (!task || task.deletedAt || task.archived || task.type !== 'task') continue;
    if (!task.dueDateKey) continue;
    if (resolveTaskDone(task, progressMap, options.doneById)) continue;
    const rank = TASK_PRIORITY_RANK[normalizeTaskPriority(task.priority)];
    if (rank > bestRank) {
      bestRank = rank;
      if (bestRank === 3) return 'high';
    }
  }

  if (bestRank === 2) return 'medium';
  if (bestRank === 1) return 'low';
  if (bestRank === 0) return 'none';
  return null;
}

/**
 * Search active tasks by `name` or `note` using `matchesJournalSearch`
 * (NFC, trimmed, case-insensitive, diacritic-sensitive, single substring).
 * Sorted: incomplete first (dated by due asc + priority desc, then undated by priority desc),
 * followed by completed (newest completed first).
 */
export function searchTasks(
  tasks: readonly Habit[],
  query: string,
  options: TaskQueryOptions = {},
): Habit[] {
  if (!query.normalize('NFC').trim()) return [];
  const progressMap = options.entries ? getActiveTaskProgressMap(options.entries) : null;

  const incomplete: Habit[] = [];
  const completed: Habit[] = [];

  for (const task of tasks) {
    if (!task || task.deletedAt || task.archived || task.type !== 'task') continue;
    const matched =
      matchesJournalSearch(task.name, query) ||
      matchesJournalSearch(task.note ?? '', query);
    if (!matched) continue;

    if (resolveTaskDone(task, progressMap, options.doneById)) {
      completed.push(task);
    } else {
      incomplete.push(task);
    }
  }

  incomplete.sort((a, b) => {
    const hasDueA = Boolean(a.dueDateKey);
    const hasDueB = Boolean(b.dueDateKey);
    if (hasDueA !== hasDueB) return hasDueA ? -1 : 1;
    if (a.dueDateKey && b.dueDateKey && a.dueDateKey !== b.dueDateKey) {
      return a.dueDateKey.localeCompare(b.dueDateKey);
    }
    return compareTodoTasks(a, b);
  });

  completed.sort(compareCompletedTasks);

  return [...incomplete, ...completed];
}

/**
 * Format a YYYY-MM-DD task due date concisely with weekday & relative today/yesterday/tomorrow:
 * - Same year as todayKey: "Hôm nay", "Hôm qua", "Ngày mai", or "T4, 9 Thg 12" / "Wed, Dec 9"
 * - Different year: "T4, 9 Thg 12, 2027" / "Wed, Dec 9, 2027"
 */
export function formatTaskDueLine(
  dateKey: string,
  todayKey: string,
  lang: Lang = 'vi',
): string {
  const dt = parseDateKey(dateKey);
  const todayDt = parseDateKey(todayKey);
  const y = dt.getFullYear();
  const includeYear = y !== todayDt.getFullYear();

  const todayTime = todayDt.getTime();
  const diffDays = Math.round((dt.getTime() - todayTime) / 86400000);
  if (diffDays === 0) return lang === 'vi' ? 'Hôm nay' : 'Today';
  if (diffDays === -1) return lang === 'vi' ? 'Hôm qua' : 'Yesterday';
  if (diffDays === 1) return lang === 'vi' ? 'Ngày mai' : 'Tomorrow';

  const d = dt.getDate();
  const m = dt.getMonth() + 1;
  const jsDay = dt.getDay();

  if (lang === 'vi') {
    const wd = VI_WEEKDAYS_BY_JS_DAY[jsDay] || 'CN';
    return includeYear ? `${wd}, ${d} Thg ${m}, ${y}` : `${wd}, ${d} Thg ${m}`;
  }
  const wd = EN_WEEKDAYS_BY_JS_DAY[jsDay] || 'Sun';
  const em = EN_MONTHS_SHORT[m - 1] || 'Jan';
  return includeYear ? `${wd}, ${em} ${d}, ${y}` : `${wd}, ${em} ${d}`;
}

/**
 * Format a YYYY-MM-DD date with weekday, day, month, and full year:
 * e.g. "T6, 11 Thg 12 2026" (VI) / "Fri, Dec 11, 2026" (EN).
 */
export function formatTaskFullDateWithWeekday(
  dateKey: string,
  lang: Lang = 'vi',
): string {
  const dt = parseDateKey(dateKey);
  const y = dt.getFullYear();
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  const jsDay = dt.getDay();

  if (lang === 'vi') {
    const wd = VI_WEEKDAYS_BY_JS_DAY[jsDay] || 'CN';
    return `${wd}, ${d} Thg ${m} ${y}`;
  }
  const wd = EN_WEEKDAYS_BY_JS_DAY[jsDay] || 'Sun';
  const em = EN_MONTHS_SHORT[m - 1] || 'Jan';
  return `${wd}, ${em} ${d}, ${y}`;
}

/**
 * Format short day + month for quick-add placeholder:
 * e.g. "11 Thg 12" (VI) / "Dec 11" (EN).
 */
export function formatTaskShortDayMonth(dateKey: string, lang: Lang = 'vi'): string {
  const dt = parseDateKey(dateKey);
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  if (lang === 'vi') {
    return `${d} Thg ${m}`;
  }
  const em = EN_MONTHS_SHORT[m - 1] || 'Jan';
  return `${em} ${d}`;
}

/**
 * Resolve quick-add default due date key based on active calendar mode and selected date:
 * - In `'all'` mode -> `null` (no due date).
 * - In `'byDay'` mode -> `todayKey` if `!selectedDateKey || selectedDateKey < todayKey`, else `selectedDateKey`.
 */
export function getQuickAddDefaultDueDateKey(
  mode: TaskCalendarMode,
  selectedDateKey: string,
  todayKey: string,
): string | null {
  if (mode === 'all') return null;
  if (!selectedDateKey) return todayKey;
  return selectedDateKey >= todayKey ? selectedDateKey : todayKey;
}

/** Construct a normalized local noon YYYY-MM-DD key from numeric Y/M/D (no timezone shift). */
export function buildDateKeyFromYMD(year: number, month1to12: number, day1to31: number): string {
  const safeYear = Math.max(1970, Math.min(2100, Math.floor(year)));
  const safeMonth = Math.max(1, Math.min(12, Math.floor(month1to12)));
  const maxDay = new Date(safeYear, safeMonth, 0).getDate();
  const safeDay = Math.max(1, Math.min(maxDay, Math.floor(day1to31)));
  return formatDateKey(new Date(safeYear, safeMonth - 1, safeDay, 12, 0, 0, 0));
}

/**
 * Determine whether Calendar view is currently focused on today:
 * selectedDateKey equals todayKey AND viewed (year, month0) matches todayKey's month.
 */
export function isOnToday(
  selectedDateKey: string,
  viewedYear: number,
  viewedMonth0: number,
  todayKey: string,
): boolean {
  if (!selectedDateKey || !todayKey) return false;
  const todayDt = parseDateKey(todayKey);
  return (
    selectedDateKey === todayKey &&
    viewedYear === todayDt.getFullYear() &&
    viewedMonth0 === todayDt.getMonth()
  );
}

/**
 * Target year, 0-indexed month, and selectedDateKey when jumping to today.
 */
export function getTodayNavigationTarget(todayKey: string): {
  year: number;
  month0: number;
  selectedDateKey: string;
} {
  const todayDt = parseDateKey(todayKey);
  return {
    year: todayDt.getFullYear(),
    month0: todayDt.getMonth(),
    selectedDateKey: todayKey,
  };
}

