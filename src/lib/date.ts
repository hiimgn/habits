import type { Lang } from '@/lib/i18n';
import type { Habit, HabitEntry } from '@/types/habit';

export interface WeekDayInfo {
  dateKey: string;
  dayNumber: number;
  shortTop: string;
  shortBottom: string;
  jsDay: number;
}

const VI_WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
const EN_WEEKDAYS_TOP = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const EN_WEEKDAYS_BOTTOM = ['M', 'T', 'W', 'Th', 'F', 'S', 'Su'] as const;
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function getWeekdayHeaders(lang: Lang): readonly string[] {
  return lang === 'vi' ? VI_WEEKDAYS : EN_WEEKDAYS_TOP;
}

export function getWeekdayPickerOrder(lang: Lang): Array<{ jsDay: number; label: string }> {
  const labels = lang === 'vi' ? VI_WEEKDAYS : EN_WEEKDAYS_TOP;
  const jsDays = [1, 2, 3, 4, 5, 6, 0];
  return jsDays.map((jsDay, i) => ({ jsDay, label: labels[i] }));
}

/** Format a local Date object into YYYY-MM-DD. */
export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parse YYYY-MM-DD at local noon to avoid midnight DST edge cases. */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/** Compute effective local Date shifting backward by rolloverHour for late-night studying. */
export function getEffectiveDate(now: Date, rolloverHour: number): Date {
  const safeOffset = Math.max(0, Math.min(5, Math.floor(rolloverHour || 0)));
  return new Date(now.getTime() - safeOffset * 3600 * 1000);
}

export function getEffectiveDateKey(now: Date, rolloverHour: number): string {
  return formatDateKey(getEffectiveDate(now, rolloverHour));
}

export function addDays(dateKey: string, deltaDays: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateKey(dt);
}

/** Return the 7 days (Monday -> Sunday) of the week containing anchorDateKey. */
export function getMondayWeekDays(anchorDateKey: string, lang: Lang = 'vi'): WeekDayInfo[] {
  const anchor = parseDateKey(anchorDateKey);
  const jsDay = anchor.getDay();
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() + mondayOffset);

  return Array.from({ length: 7 }, (_, idx) => {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + idx);
    return {
      dateKey: formatDateKey(dt),
      dayNumber: dt.getDate(),
      shortTop: lang === 'vi' ? VI_WEEKDAYS[idx] : EN_WEEKDAYS_TOP[idx],
      shortBottom: lang === 'vi' ? VI_WEEKDAYS[idx] : EN_WEEKDAYS_BOTTOM[idx],
      jsDay: dt.getDay(),
    };
  });
}

export function getMonthDays(year: number, monthIndex0: number): string[] {
  const totalDays = new Date(year, monthIndex0 + 1, 0).getDate();
  return Array.from({ length: totalDays }, (_, i) =>
    formatDateKey(new Date(year, monthIndex0, i + 1, 12, 0, 0, 0)),
  );
}

export function getMonthCalendarGrid(
  year: number,
  monthIndex0: number,
): Array<{ dateKey: string; inMonth: boolean; dayNumber: number }> {
  const firstOfMonth = new Date(year, monthIndex0, 1, 12, 0, 0, 0);
  const firstJsDay = firstOfMonth.getDay();
  const leadingBlanks = firstJsDay === 0 ? 6 : firstJsDay - 1;
  const start = new Date(firstOfMonth);
  start.setDate(firstOfMonth.getDate() - leadingBlanks);

  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  const cellCount = Math.ceil((leadingBlanks + daysInMonth) / 7) * 7;

  return Array.from({ length: cellCount }, (_, idx) => {
    const dt = new Date(start);
    dt.setDate(start.getDate() + idx);
    return {
      dateKey: formatDateKey(dt),
      inMonth: dt.getMonth() === monthIndex0,
      dayNumber: dt.getDate(),
    };
  });
}

/** Map completion ratio (0..1+) onto the 5-step Monochrome Zinc scale. */
export function getIntensityLevel(ratio: number): 0 | 1 | 2 | 3 | 4 {
  if (ratio <= 0) return 0;
  if (ratio < 0.4) return 1;
  if (ratio < 0.75) return 2;
  if (ratio < 1) return 3;
  return 4;
}

/** Aggregate progress entry totals by dateKey for one habit. */
export function buildHabitTotalsByDate(entries: HabitEntry[], habitId: string): Map<string, number> {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.deletedAt || entry.habitId !== habitId || entry.kind !== 'progress') continue;
    totals.set(entry.dateKey, Math.max(0, (totals.get(entry.dateKey) || 0) + entry.value));
  }
  return totals;
}

/** Collect dateKeys where a quit habit experienced a reset. */
export function buildQuitResetDates(entries: HabitEntry[], habitId: string): Set<string> {
  const resetDates = new Set<string>();
  for (const entry of entries) {
    if (entry.deletedAt || entry.habitId !== habitId || entry.kind !== 'reset') continue;
    resetDates.add(entry.dateKey);
  }
  return resetDates;
}

export type SkipMode = 'fail' | 'preserve';

/** Map dateKey -> latest skip mode ('fail' = value 0, 'preserve' = value 1). */
export function buildHabitSkipsByDate(
  entries: HabitEntry[],
  habitId: string,
): Map<string, SkipMode> {
  const latestByDate = new Map<string, { occurredAt: string; mode: SkipMode }>();
  for (const entry of entries) {
    if (entry.deletedAt || entry.habitId !== habitId || entry.kind !== 'skip') continue;
    const prev = latestByDate.get(entry.dateKey);
    if (!prev || entry.occurredAt >= prev.occurredAt) {
      latestByDate.set(entry.dateKey, {
        occurredAt: entry.occurredAt,
        mode: entry.value >= 1 ? 'preserve' : 'fail',
      });
    }
  }
  const result = new Map<string, SkipMode>();
  for (const [dk, rec] of latestByDate.entries()) {
    result.set(dk, rec.mode);
  }
  return result;
}

/** Map dateKey -> latest measure value (mood 1..5 or weight kg) by occurredAt. */
export function buildMeasureByDate(entries: HabitEntry[], habitId: string): Map<string, number> {
  const latestByDate = new Map<string, { occurredAt: string; value: number }>();
  for (const entry of entries) {
    if (entry.deletedAt || entry.habitId !== habitId || entry.kind !== 'measure') continue;
    const prev = latestByDate.get(entry.dateKey);
    if (!prev || entry.occurredAt >= prev.occurredAt) {
      latestByDate.set(entry.dateKey, { occurredAt: entry.occurredAt, value: entry.value });
    }
  }
  const result = new Map<string, number>();
  for (const [dk, rec] of latestByDate.entries()) {
    result.set(dk, rec.value);
  }
  return result;
}

/** Find the most recent measure entry on or before dateKey. */
export function getLatestMeasureOnOrBefore(
  map: Map<string, number>,
  dateKey: string,
): { dateKey: string; value: number } | null {
  let bestKey = '';
  let bestValue = 0;
  let found = false;
  for (const [dk, val] of map.entries()) {
    if (dk <= dateKey && (!found || dk > bestKey)) {
      bestKey = dk;
      bestValue = val;
      found = true;
    }
  }
  return found ? { dateKey: bestKey, value: bestValue } : null;
}

/** Map mood (1..5) or weight entry onto the 5-step Monochrome Zinc scale. */
export function getMeasureIntensity(
  type: Habit['type'],
  value: number | undefined,
): 0 | 1 | 2 | 3 | 4 {
  if (value === undefined) return 0;
  if (type === 'mood') {
    if (value <= 2) return 1;
    if (value === 3) return 2;
    if (value === 4) return 3;
    return 4;
  }
  return 4;
}

/** True for habits tracked against a numeric target (count, timer, or journal). */
export function isTargetHabit(habit: Habit): boolean {
  return habit.type === 'count' || habit.type === 'timer' || habit.type === 'journal';
}

export function getHabitStepAmount(habit: Pick<Habit, 'type' | 'target' | 'stepAmount'>): number {
  if (habit.stepAmount && habit.stepAmount > 0) {
    return Math.round(habit.stepAmount);
  }
  return 1;
}

/** Return the [startDateKey, endDateKey] inclusive window containing dateKey for a habit's goalPeriod. */
export function getHabitPeriodBounds(
  habit: Pick<Habit, 'goalPeriod' | 'customPeriodDays' | 'createdAt'>,
  dateKey: string,
): { startKey: string; endKey: string; period: NonNullable<Habit['goalPeriod']> } {
  const period = habit.goalPeriod || 'day';
  if (period === 'week') {
    const mon = getMondayKey(dateKey);
    return { startKey: mon, endKey: addDays(mon, 6), period };
  }
  if (period === 'month') {
    const dt = parseDateKey(dateKey);
    const y = dt.getFullYear();
    const m0 = dt.getMonth();
    const lastDay = new Date(y, m0 + 1, 0).getDate();
    const prefix = `${y}-${String(m0 + 1).padStart(2, '0')}`;
    return { startKey: `${prefix}-01`, endKey: `${prefix}-${String(lastDay).padStart(2, '0')}`, period };
  }
  if (period === 'year') {
    const y = dateKey.slice(0, 4);
    return { startKey: `${y}-01-01`, endKey: `${y}-12-31`, period };
  }
  if (period === 'custom' && (habit.customPeriodDays || 1) > 1) {
    const span = Math.max(2, Math.round(habit.customPeriodDays || 2));
    const anchorKey = habit.createdAt ? formatDateKey(new Date(habit.createdAt)) : dateKey;
    const diff = Math.round(
      (parseDateKey(dateKey).getTime() - parseDateKey(anchorKey).getTime()) / 86400000,
    );
    const bucketIdx = Math.floor(diff / span);
    const startKey = addDays(anchorKey, bucketIdx * span);
    return { startKey, endKey: addDays(startKey, span - 1), period };
  }
  return { startKey: dateKey, endKey: dateKey, period: 'day' };
}

/** Sum logged progress inside the habit's goalPeriod containing dateKey. */
export function getHabitPeriodTotal(
  habit: Pick<Habit, 'goalPeriod' | 'customPeriodDays' | 'createdAt'>,
  totalsByDate: Map<string, number>,
  dateKey: string,
): number {
  const { startKey, endKey, period } = getHabitPeriodBounds(habit, dateKey);
  if (period === 'day') {
    return totalsByDate.get(dateKey) || 0;
  }
  let sum = 0;
  for (const [dk, val] of totalsByDate.entries()) {
    if (dk >= startKey && dk <= endKey) {
      sum += val;
    }
  }
  return sum;
}

/** Determine whether a numeric value satisfies a habit's goalType & target. */
export function isHabitGoalSatisfied(
  habit: Pick<Habit, 'type' | 'target' | 'goalType'>,
  value: number,
): boolean {
  const goalType = habit.goalType || 'positive';
  if (goalType === 'none') {
    return value > 0;
  }
  if (goalType === 'negative') {
    return value <= Math.max(0, habit.target);
  }
  return value >= Math.max(1, habit.target);
}

/**
 * General formula computing how many progress segments/dashes a habit displays
 * on its + button, detail progress box, and calendar tiles:
 * - Single-step habits (target <= 1, quit, mood, weight, task) -> 1 solid segment
 * - Count/Journal habits (target > 1) -> exact target when <= 12, otherwise clean divisor in [4..10]
 * - Timer habits (target > 1) -> clean time chunking (e.g. 60m -> 4x15m, 90m -> 6x15m, 25m -> 5x5m)
 */
export function getHabitSegmentCount(habit: Pick<Habit, 'type' | 'target' | 'goalType'>): number {
  if (habit.type !== 'count' && habit.type !== 'timer' && habit.type !== 'journal') return 1;
  if (habit.goalType === 'none') return 1;
  const target = Math.max(1, Math.round(habit.target || 1));
  if (target <= 1) return 1;

  if (habit.type === 'count' || habit.type === 'journal') {
    if (target <= 12) return target;
    for (const candidate of [6, 5, 8, 4, 10, 7, 9, 3, 12]) {
      if (target % candidate === 0) return candidate;
    }
    return 6;
  }

  // Timer habits: prefer clean human intervals (15m, 30m, 10m, 5m, 20m, 60m, 2m, 1m)
  const stepCandidates = [15, 30, 10, 5, 20, 60, 2, 1];
  for (const stepSize of stepCandidates) {
    if (target % stepSize === 0) {
      const segs = target / stepSize;
      if (segs >= 2 && segs <= 8) return segs;
    }
  }
  for (const stepSize of stepCandidates) {
    if (target % stepSize === 0) {
      const segs = target / stepSize;
      if (segs >= 2 && segs <= 12) return segs;
    }
  }
  for (const candidate of [6, 5, 4, 8, 3, 2]) {
    if (target % candidate === 0) return candidate;
  }
  return Math.min(6, target);
}

/** Format YYYY-MM-DD as dd/MM. */
export function formatDayMonth(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

/** Format YYYY-MM-DD as dd/MM/yyyy. */
export function formatDateDMY(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/** Return the Monday YYYY-MM-DD key of the week containing dateKey. */
export function getMondayKey(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  const jsDay = dt.getDay();
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
  dt.setDate(dt.getDate() + mondayOffset);
  return formatDateKey(dt);
}

/**
 * Determine whether a quit habit had a clean day, reset day, or inactive day for bar visuals.
 * Level 4 = clean active day, Level 1 = day with a reset, Level 0 = future or before start.
 */
export function getQuitDayIntensity(
  habit: Habit,
  dateKey: string,
  todayKey: string,
  resetDates: Set<string>,
  allQuitEntries: HabitEntry[],
): 0 | 1 | 4 {
  if (dateKey > todayKey) return 0;
  if (resetDates.has(dateKey)) return 1;

  // Earliest known start date between createdAt, quitStartedAt, and any reset history.
  let earliestKey = formatDateKey(new Date(habit.createdAt));
  if (habit.quitStartedAt) {
    const startKey = formatDateKey(new Date(habit.quitStartedAt));
    if (startKey < earliestKey) earliestKey = startKey;
  }
  for (const e of allQuitEntries) {
    if (e.deletedAt || e.habitId !== habit.id) continue;
    if (e.dateKey < earliestKey) earliestKey = e.dateKey;
  }
  if (dateKey < earliestKey) return 0;
  return 4;
}

export interface StreakRun {
  startKey: string;
  endKey: string;
  length: number;
  isCurrent: boolean;
}

/** Return all consecutive streak runs (>= 1 completed day) respecting weeklyDays, goalType, goalPeriod, and skipByDate. */
export function getHabitStreakRuns(
  habit: Habit,
  totalsByDate: Map<string, number>,
  todayKey: string,
  skipByDate?: Map<string, SkipMode>,
): StreakRun[] {
  if (habit.type !== 'count' && habit.type !== 'timer' && habit.type !== 'journal') return [];
  const scheduled = new Set(habit.weeklyDays?.length ? habit.weeklyDays : [0, 1, 2, 3, 4, 5, 6]);

  let earliestKey = formatDateKey(new Date(habit.createdAt));
  for (const k of totalsByDate.keys()) {
    if (k < earliestKey) earliestKey = k;
  }
  if (skipByDate) {
    for (const k of skipByDate.keys()) {
      if (k < earliestKey) earliestKey = k;
    }
  }
  if (earliestKey > todayKey) earliestKey = todayKey;

  const runs: StreakRun[] = [];
  let running = 0;
  let runStart = '';
  let runEnd = '';

  const flushRun = () => {
    if (running > 0) {
      runs.push({ startKey: runStart, endKey: runEnd, length: running, isCurrent: false });
      running = 0;
      runStart = '';
      runEnd = '';
    }
  };

  let scan = earliestKey;
  const isPeriodBased = (habit.goalPeriod || 'day') !== 'day';
  const isDaysPerWeek = !isPeriodBased && habit.dayScheduleMode === 'daysPerWeek';
  const allowedWeekRest = isDaysPerWeek
    ? Math.max(0, 7 - Math.max(1, Math.min(7, Math.round(habit.daysPerWeek || 7))))
    : 0;
  let activeWeekKey = '';
  let activeWeekMisses = 0;

  for (let guard = 0; guard < 1800 && scan <= todayKey; guard += 1) {
    const dt = parseDateKey(scan);
    const weekKey = getMondayKey(scan);
    if (weekKey !== activeWeekKey) {
      activeWeekKey = weekKey;
      activeWeekMisses = 0;
    }
    const isScheduled = isDaysPerWeek ? true : scheduled.has(dt.getDay());
    const val = isPeriodBased
      ? getHabitPeriodTotal(habit, totalsByDate, scan)
      : totalsByDate.get(scan) || 0;
    const hit = isHabitGoalSatisfied(habit, val);
    const skip = skipByDate?.get(scan);

    if (skip === 'fail') {
      flushRun();
    } else if (hit) {
      if (running === 0) runStart = scan;
      runEnd = scan;
      running += 1;
    } else if (skip === 'preserve' || !isScheduled) {
      // Rest day or skip-preserve keeps the active streak alive.
    } else if (scan === todayKey) {
      // Today hasn't been completed yet, so don't close an unbroken streak from yesterday yet.
    } else if (isDaysPerWeek && activeWeekMisses < allowedWeekRest) {
      activeWeekMisses += 1;
    } else {
      flushRun();
    }
    scan = addDays(scan, 1);
  }

  if (running > 0) {
    runs.push({
      startKey: runStart,
      endKey: runEnd,
      length: running,
      isCurrent: true,
    });
  }

  return runs;
}

/** Calculate current & best streak for a habit up to todayKey. */
export function calculateHabitStreaks(
  habit: Habit,
  totalsByDate: Map<string, number>,
  todayKey: string,
  nowMs: number,
  skipByDate?: Map<string, SkipMode>,
): { currentStreak: number; bestStreak: number } {
  if (habit.type === 'task' || habit.type === 'mood' || habit.type === 'weight') {
    return { currentStreak: 0, bestStreak: 0 };
  }
  if (habit.type === 'quit') {
    const startMs = habit.quitStartedAt ? new Date(habit.quitStartedAt).getTime() : nowMs;
    const currentDays = Math.max(0, Math.floor((nowMs - startMs) / 86400000));
    return { currentStreak: currentDays, bestStreak: currentDays };
  }

  const scheduled = new Set(habit.weeklyDays?.length ? habit.weeklyDays : [0, 1, 2, 3, 4, 5, 6]);
  const earliestKey = formatDateKey(new Date(habit.createdAt));
  const isPeriodBased = (habit.goalPeriod || 'day') !== 'day';
  const isDaysPerWeek = !isPeriodBased && habit.dayScheduleMode === 'daysPerWeek';
  const allowedWeekRest = isDaysPerWeek
    ? Math.max(0, 7 - Math.max(1, Math.min(7, Math.round(habit.daysPerWeek || 7))))
    : 0;

  const todaySkip = skipByDate?.get(todayKey);
  const todayVal = isPeriodBased
    ? getHabitPeriodTotal(habit, totalsByDate, todayKey)
    : totalsByDate.get(todayKey) || 0;
  const todayHit = isHabitGoalSatisfied(habit, todayVal);

  let currentStreak = 0;
  let activeWeekKey = '';
  let activeWeekMisses = 0;
  if (todaySkip !== 'fail') {
    let cursor = todayHit ? todayKey : addDays(todayKey, -1);
    for (let guard = 0; guard < 1200; guard += 1) {
      if (habit.goalType === 'negative' && cursor < earliestKey && !totalsByDate.has(cursor)) {
        break;
      }
      const dt = parseDateKey(cursor);
      const weekKey = getMondayKey(cursor);
      if (weekKey !== activeWeekKey) {
        activeWeekKey = weekKey;
        activeWeekMisses = 0;
      }
      const isScheduled = isDaysPerWeek ? true : scheduled.has(dt.getDay());
      const val = isPeriodBased
        ? getHabitPeriodTotal(habit, totalsByDate, cursor)
        : totalsByDate.get(cursor) || 0;
      const hit = isHabitGoalSatisfied(habit, val);
      const skip = skipByDate?.get(cursor);

      if (skip === 'fail') {
        break;
      } else if (hit) {
        currentStreak += 1;
      } else if (skip === 'preserve' || !isScheduled) {
        // Preserved skip or rest day does not break streak.
      } else if (isDaysPerWeek && activeWeekMisses < allowedWeekRest) {
        activeWeekMisses += 1;
      } else {
        break;
      }
      cursor = addDays(cursor, -1);
    }
  }

  const runs = getHabitStreakRuns(habit, totalsByDate, todayKey, skipByDate);
  let bestStreak = currentStreak;
  for (const r of runs) {
    if (r.length > bestStreak) bestStreak = r.length;
  }

  return { currentStreak, bestStreak };
}

/** Format quit elapsed time into 2 compact lines matching the HelloHabit card layout. */
export function formatQuitDuration(
  quitStartedAt: string | null,
  nowMs: number,
  lang: Lang = 'vi',
): { line1: string; line2: string; totalSeconds: number } {
  const startMs = quitStartedAt ? new Date(quitStartedAt).getTime() : nowMs;
  const totalSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const minUnit = lang === 'vi' ? 'ph' : 'm';

  if (days > 0) {
    return {
      line1: lang === 'vi' ? `${days} ngày, ${hours}h` : `${days}d, ${hours}h`,
      line2: `${minutes}${minUnit} ${seconds}s`,
      totalSeconds,
    };
  }
  if (hours > 0) {
    return {
      line1: `${hours}h, ${minutes}${minUnit}`,
      line2: `${seconds}s`,
      totalSeconds,
    };
  }
  return {
    line1: `${minutes}${minUnit}`,
    line2: `${seconds}s`,
    totalSeconds,
  };
}

/** Human-readable duration for quit history lists. */
export function formatDurationVerbose(totalSeconds: number, lang: Lang = 'vi'): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const parts: string[] = [];
  if (lang === 'vi') {
    if (days > 0) parts.push(`${days} ngày`);
    if (hours > 0) parts.push(`${hours} giờ`);
    if (minutes > 0) parts.push(`${minutes} phút`);
    if (parts.length === 0) parts.push(`${seconds} giây`);
  } else {
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    if (parts.length === 0) parts.push(`${seconds}s`);
  }
  return parts.join(' ');
}

export function formatMonthYear(year: number, monthIndex0: number, lang: Lang): string {
  if (lang === 'vi') {
    return `Thg ${monthIndex0 + 1} ${year}`;
  }
  return `${EN_MONTHS[monthIndex0] || 'Jan'} ${year}`;
}

const EN_FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function formatFullMonthYear(year: number, monthIndex0: number, lang: Lang): string {
  if (lang === 'vi') {
    return `Tháng ${monthIndex0 + 1} ${year}`;
  }
  return `${EN_FULL_MONTHS[monthIndex0] || 'January'} ${year}`;
}

export function formatWeekRange(mondayKey: string, sundayKey: string, lang: Lang): string {
  const [, m1, d1] = mondayKey.split('-').map(Number);
  const [, m2, d2] = sundayKey.split('-').map(Number);
  if (lang === 'vi') {
    return m1 === m2 ? `Thg ${m1} ${d1} - ${d2}` : `Thg ${m1} ${d1} - Thg ${m2} ${d2}`;
  }
  const em1 = EN_MONTHS[(m1 || 1) - 1] || 'Jan';
  const em2 = EN_MONTHS[(m2 || 1) - 1] || 'Jan';
  return m1 === m2 ? `${em1} ${d1} - ${d2}` : `${em1} ${d1} - ${em2} ${d2}`;
}

/** Build Monday-first 52–53 week columns covering the entire calendar year. */
export function getYearWeekColumns(
  year: number,
): Array<Array<{ dateKey: string; inYear: boolean }>> {
  const jan1 = new Date(year, 0, 1, 12, 0, 0, 0);
  const jan1Day = jan1.getDay();
  const mondayOffset = jan1Day === 0 ? -6 : 1 - jan1Day;
  const cursor = new Date(jan1);
  cursor.setDate(jan1.getDate() + mondayOffset);

  const dec31Key = formatDateKey(new Date(year, 11, 31, 12, 0, 0, 0));
  const columns: Array<Array<{ dateKey: string; inYear: boolean }>> = [];

  for (let weekGuard = 0; weekGuard < 54 && formatDateKey(cursor) <= dec31Key; weekGuard += 1) {
    const col: Array<{ dateKey: string; inYear: boolean }> = [];
    for (let dayIdx = 0; dayIdx < 7; dayIdx += 1) {
      const dt = new Date(cursor);
      dt.setDate(cursor.getDate() + dayIdx);
      col.push({
        dateKey: formatDateKey(dt),
        inYear: dt.getFullYear() === year,
      });
    }
    columns.push(col);
    cursor.setDate(cursor.getDate() + 7);
  }
  return columns;
}

export function formatFullDate(dateKey: string, lang: Lang): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  if (lang === 'vi') {
    return `${d} Thg ${m} ${y}`;
  }
  return `${EN_MONTHS[m - 1] || 'Jan'} ${d}, ${y}`;
}

/** End timestamp (ms) of the effective local dateKey given rolloverHour. */
export function getDayEndMs(dateKey: string, rolloverHour: number): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const safeOffset = Math.max(0, Math.min(5, Math.floor(rolloverHour || 0)));
  return new Date(y, (m || 1) - 1, (d || 1) + 1, safeOffset, 0, 0, 0).getTime() - 1;
}

/** Compute whole days elapsed in a quit streak as of a past dateKey (0 on reset days). */
export function getQuitDaysOnDate(
  habit: Habit,
  habitEntries: HabitEntry[],
  dateKey: string,
  rolloverHour: number,
  resetDates: Set<string>,
): number | null {
  if (resetDates.has(dateKey)) return 0;

  const atMs = getDayEndMs(dateKey, rolloverHour);
  const resets = habitEntries.filter((e) => !e.deletedAt && e.kind === 'reset');
  const candidateStarts: number[] = [];

  if (habit.quitStartedAt) {
    candidateStarts.push(new Date(habit.quitStartedAt).getTime());
  }
  for (const r of resets) {
    candidateStarts.push(new Date(r.occurredAt).getTime());
    if (r.previousQuitStart) {
      candidateStarts.push(new Date(r.previousQuitStart).getTime());
    }
  }
  if (resets.length === 0) {
    candidateStarts.push(new Date(habit.createdAt).getTime());
  }

  let latestStart = -Infinity;
  for (const ts of candidateStarts) {
    if (Number.isFinite(ts) && ts <= atMs && ts > latestStart) {
      latestStart = ts;
    }
  }
  if (latestStart === -Infinity) return null;
  return Math.max(0, Math.floor((atMs - latestStart) / 86400000));
}
