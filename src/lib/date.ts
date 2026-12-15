import type { Lang } from '@/lib/i18n';
import type { Habit, HabitEntry, HabitGoalType } from '@/types/habit';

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
    totals.set(entry.dateKey, (totals.get(entry.dateKey) || 0) + entry.value);
  }
  for (const [dk, total] of totals.entries()) {
    if (total < 0) totals.set(dk, 0);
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

/**
 * Resolve the canonical ISO timestamp for an entry:
 * prefers explicit `timestamp`, falls back to `occurredAt` when time is present,
 * otherwise local 12:00 on `entry.dateKey`.
 */
export function resolveEntryTimestampIso(
  entry: Pick<HabitEntry, 'timestamp' | 'occurredAt' | 'dateKey' | 'hasTime'>,
): string {
  if (entry.timestamp) {
    const tMs = new Date(entry.timestamp).getTime();
    if (Number.isFinite(tMs)) return entry.timestamp;
  }
  if (entry.hasTime !== false && entry.occurredAt) {
    const oMs = new Date(entry.occurredAt).getTime();
    if (Number.isFinite(oMs)) return entry.occurredAt;
  }
  const base = parseDateKey(entry.dateKey);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12, 0, 0, 0).toISOString();
}

/**
 * Attribute a timestamped entry to its effective YYYY-MM-DD respecting `dayRolloverHour`.
 * Entries without time (`hasTime === false`) or manually backfilled far from their `occurredAt`
 * preserve their stored `dateKey`.
 */
export function resolveEntryEffectiveDateKey(
  entry: Pick<HabitEntry, 'id' | 'dateKey' | 'timestamp' | 'occurredAt' | 'hasTime'>,
  dayRolloverHour = 0,
): string {
  const iso = resolveEntryTimestampIso(entry);
  if (entry.hasTime === false || !iso || entry.id.startsWith('demo-')) {
    return entry.dateKey;
  }
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return entry.dateKey;
  }
  const rawDate = formatDateKey(dt);
  const maxRolledDate = getEffectiveDateKey(dt, 5);
  if (entry.dateKey === rawDate || entry.dateKey === maxRolledDate) {
    return getEffectiveDateKey(dt, dayRolloverHour);
  }
  return entry.dateKey;
}

/** Map dateKey -> latest measure value (mood 0..100 or weight kg) by canonical timestamp / occurredAt. */
export function buildMeasureByDate(entries: HabitEntry[], habitId: string): Map<string, number> {
  const latestByDate = new Map<string, { tsMs: number; updatedAt: string; value: number }>();
  for (const entry of entries) {
    if (entry.deletedAt || entry.habitId !== habitId || entry.kind !== 'measure') continue;
    const iso = resolveEntryTimestampIso(entry);
    const tsMs = new Date(iso).getTime();
    const prev = latestByDate.get(entry.dateKey);
    if (
      !prev ||
      tsMs > prev.tsMs ||
      (tsMs === prev.tsMs && entry.updatedAt >= prev.updatedAt)
    ) {
      latestByDate.set(entry.dateKey, { tsMs, updatedAt: entry.updatedAt, value: entry.value });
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

/** Map mood (0..100) or weight entry onto the 5-step Monochrome Zinc scale. */
export function getMeasureIntensity(
  type: Habit['type'],
  value: number | undefined,
): 0 | 1 | 2 | 3 | 4 {
  if (value === undefined) return 0;
  if (type === 'mood') {
    if (value <= 20) return 1;
    if (value <= 50) return 2;
    if (value <= 80) return 3;
    return 4;
  }
  return 4;
}

/** True for habits tracked against a numeric target (count, timer, or journal). */
export function isTargetHabit(habit: Pick<Habit, 'type'>): boolean {
  return habit.type === 'count' || habit.type === 'timer' || habit.type === 'journal';
}

/** Coerce legacy stored goalType values (including removed 'none') safely to positive | negative. */
export function normalizeHabitGoalType(goalType?: string | null): HabitGoalType {
  return goalType === 'negative' ? 'negative' : 'positive';
}

/** Ensure any persisted or imported habit record conforms to positive | negative goal invariants and task field defaults without data loss. */
export function normalizeHabitRecord(habit: Habit): Habit {
  if (habit.type === 'task') {
    const priority =
      habit.priority === 'low' || habit.priority === 'medium' || habit.priority === 'high'
        ? habit.priority
        : 'none';
    const rawNote = typeof habit.note === 'string' ? habit.note : '';
    const note = rawNote.length > 500 ? rawNote.slice(0, 500) : rawNote;
    const completedAt = habit.completedAt ?? null;
    const completedDateKey = habit.completedDateKey ?? null;
    if (
      habit.priority === priority &&
      habit.note === note &&
      habit.completedAt === completedAt &&
      habit.completedDateKey === completedDateKey
    ) {
      return habit;
    }
    return {
      ...habit,
      priority,
      note,
      completedAt,
      completedDateKey,
    };
  }
  const goalType = normalizeHabitGoalType(habit.goalType);
  if (!isTargetHabit(habit)) {
    return habit.goalType === goalType ? habit : { ...habit, goalType };
  }
  const safeTarget =
    goalType === 'negative'
      ? Number.isFinite(habit.target) && habit.target >= 0
        ? habit.target
        : 0
      : Number.isFinite(habit.target) && habit.target > 0
        ? habit.target
        : 1;
  if (habit.goalType === goalType && habit.target === safeTarget) {
    return habit;
  }
  return {
    ...habit,
    goalType,
    target: safeTarget,
  };
}

export function isHoursUnit(unit?: string | null): boolean {
  const lower = (unit || '').trim().toLowerCase();
  return (
    lower === 'giờ' ||
    lower === 'gio' ||
    lower === 'hour' ||
    lower === 'hours' ||
    lower === 'hr' ||
    lower === 'hrs'
  );
}

export function isMinutesUnit(unit?: string | null): boolean {
  const lower = (unit || '').trim().toLowerCase();
  return lower === 'phút' || lower === 'phut' || lower === 'min' || lower === 'mins' || lower === 'minute' || lower === 'minutes';
}

export function splitHoursAndMinutes(hoursValue: number): {
  hours: number;
  minutes: number;
  totalMinutes: number;
} {
  const totalMinutes = Math.max(0, Math.round((Number.isFinite(hoursValue) ? hoursValue : 0) * 60));
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
    totalMinutes,
  };
}

export function hasFractionalMinutes(hoursValue: number): boolean {
  return splitHoursAndMinutes(hoursValue).minutes !== 0;
}

export function formatHoursCompact(
  hoursValue: number,
  _lang: Lang = 'vi',
  referenceHours?: number,
): string {
  const { hours, minutes, totalMinutes } = splitHoursAndMinutes(hoursValue);
  if (totalMinutes === 0) {
    const refTotal = referenceHours !== undefined ? splitHoursAndMinutes(referenceHours).totalMinutes : 60;
    return refTotal > 0 && refTotal < 60 ? '0m' : '0h';
  }
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

export function formatHoursVerbose(hoursValue: number, lang: Lang = 'vi'): string {
  const { hours, minutes, totalMinutes } = splitHoursAndMinutes(hoursValue);
  if (lang === 'vi') {
    if (totalMinutes === 0) return '0 phút';
    if (hours > 0 && minutes > 0) return `${hours} giờ ${minutes} phút`;
    if (hours > 0) return `${hours} giờ`;
    return `${minutes} phút`;
  }
  if (totalMinutes === 0) return '0 min';
  if (hours > 0 && minutes > 0) return `${hours} hr ${minutes} min`;
  if (hours > 0) return hours === 1 ? '1 hour' : `${hours} hours`;
  return `${minutes} min`;
}

/**
 * Format numeric values for the bottom counter pill in HabitDetailSheet:
 * rounds to max 2 decimal places, strips trailing zeros, uses comma for Vietnamese.
 */
export function formatGoalPillNumber(value: number, lang: Lang = 'vi'): string {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safe * 100) / 100;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  const raw = normalized.toFixed(2).replace(/\.?0+$/, '');
  return lang === 'vi' ? raw.replace('.', ',') : raw;
}

/**
 * Outer-card progress formatting ONLY for HabitCard on the Habits page:
 * - Hours target (`isHoursUnit`): "<val> / <target>h" (e.g. "1,5 / 2h" vi, "1.5 / 2h" en)
 * - Minutes target (`isMinutesUnit`): "<val> / <target>m" (unit shown once at end, e.g. "15 / 90m")
 * - Non-time units: "<val> / <target> <unit>" unchanged
 */
export function formatCardTimeProgressParts(
  value: number,
  target: number,
  unit?: string | null,
  lang: Lang = 'vi',
  fallbackUnitLabel?: string,
): { valueText: string; targetSuffix: string; fullText: string } {
  if (isHoursUnit(unit)) {
    const valueText = formatGoalPillNumber(value, lang);
    const targetText = formatGoalPillNumber(target, lang);
    const targetSuffix = ` / ${targetText}h`;
    return {
      valueText,
      targetSuffix,
      fullText: `${valueText}${targetSuffix}`,
    };
  }
  if (isMinutesUnit(unit)) {
    const valueText = formatGoalPillNumber(value, lang);
    const targetText = formatGoalPillNumber(target, lang);
    const targetSuffix = ` / ${targetText}m`;
    return {
      valueText,
      targetSuffix,
      fullText: `${valueText}${targetSuffix}`,
    };
  }
  const unitText = (fallbackUnitLabel ?? unit ?? '').trim();
  const valueText = String(Number.isFinite(value) ? value : 0);
  const targetText = String(Number.isFinite(target) ? target : 0);
  const targetSuffix = unitText ? ` / ${targetText} ${unitText}` : ` / ${targetText}`;
  return {
    valueText,
    targetSuffix,
    fullText: `${valueText}${targetSuffix}`,
  };
}

export function formatCardTimeProgress(
  value: number,
  target: number,
  unit?: string | null,
  lang: Lang = 'vi',
  fallbackUnitLabel?: string,
): string {
  return formatCardTimeProgressParts(value, target, unit, lang, fallbackUnitLabel).fullText;
}

export function getHabitStepAmount(
  habit: Pick<Habit, 'type' | 'target' | 'stepAmount'> & { unit?: string },
): number {
  if (habit.stepAmount && habit.stepAmount > 1) {
    return Math.round(habit.stepAmount);
  }
  if (isHoursUnit(habit.unit)) {
    const totalMins = splitHoursAndMinutes(habit.target || 0).totalMinutes;
    if (totalMins > 0 && totalMins < 60) {
      if (totalMins >= 30) return 0.25;
      if (totalMins >= 10) return 5 / 60;
      return 1 / 60;
    }
    if (habit.type === 'timer') {
      return 0.25;
    }
  }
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
  habit: Pick<Habit, 'type' | 'target'> & { goalType?: HabitGoalType | string },
  value: number,
): boolean {
  const goalType = normalizeHabitGoalType(habit.goalType);
  if (goalType === 'negative') {
    return value <= Math.max(0, habit.target) + 1e-6;
  }
  const minTarget = habit.target > 0 ? habit.target : 1;
  return value >= minTarget - 1e-6;
}

/**
 * Return the local effective start date key (YYYY-MM-DD) derived from habit.createdAt.
 */
export function getHabitStartDateKey(
  habit: Pick<Habit, 'createdAt'>,
  dayRolloverHour = 0,
): string {
  if (habit.createdAt) {
    const dt = new Date(habit.createdAt);
    if (Number.isFinite(dt.getTime())) {
      return dayRolloverHour > 0
        ? getEffectiveDateKey(dt, dayRolloverHour)
        : formatDateKey(dt);
    }
  }
  return getEffectiveDateKey(new Date(), dayRolloverHour);
}

/**
 * Determine segment count for a habit border:
 * - 'count' with integer target in [1..12] -> target segments
 * - All other cases (target > 12, timer, journal, decimals, quit, mood, weight, task) -> 1 (solid)
 */
export function getHabitSegmentCount(
  habit: Pick<Habit, 'type' | 'target'>,
): number {
  if (
    habit.type === 'count' &&
    Number.isInteger(habit.target) &&
    habit.target >= 1 &&
    habit.target <= 12
  ) {
    return habit.target;
  }
  return 1;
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

  // Earliest known start date between quitStartedAt and any reset history.
  let earliestKey = '';
  const considerKey = (dk: string) => {
    if (!earliestKey || dk < earliestKey) earliestKey = dk;
  };
  if (habit.quitStartedAt) {
    considerKey(formatDateKey(new Date(habit.quitStartedAt)));
  }
  for (const e of allQuitEntries) {
    if (e.deletedAt || e.habitId !== habit.id) continue;
    if (e.kind === 'reset') {
      considerKey(e.dateKey);
      if (e.previousQuitStart) {
        considerKey(formatDateKey(new Date(e.previousQuitStart)));
      }
    }
  }
  if (!earliestKey || dateKey < earliestKey) return 0;
  return 4;
}

export interface StreakRun {
  startKey: string;
  endKey: string;
  length: number;
  isCurrent: boolean;
}

function buildSkippedPeriodSets(
  habit: Pick<Habit, 'goalPeriod' | 'customPeriodDays' | 'createdAt'>,
  skipByDate?: Map<string, SkipMode>,
): { preserveStarts: Set<string>; failStarts: Set<string> } {
  const preserveStarts = new Set<string>();
  const failStarts = new Set<string>();
  if (!skipByDate) return { preserveStarts, failStarts };
  for (const [dk, mode] of skipByDate.entries()) {
    const startKey = getHabitPeriodBounds(habit, dk).startKey;
    if (mode === 'fail') {
      failStarts.add(startKey);
    } else if (mode === 'preserve') {
      preserveStarts.add(startKey);
    }
  }
  return { preserveStarts, failStarts };
}

function getTargetPeriodRuns(
  habit: Habit,
  totalsByDate: Map<string, number>,
  todayKey: string,
  skipByDate?: Map<string, SkipMode>,
): StreakRun[] {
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

  const firstBounds = getHabitPeriodBounds(habit, earliestKey);
  const todayBounds = getHabitPeriodBounds(habit, todayKey);
  const { preserveStarts, failStarts } = buildSkippedPeriodSets(habit, skipByDate);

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

  let cursorBounds = firstBounds;
  for (let guard = 0; guard < 12000 && cursorBounds.startKey <= todayBounds.startKey; guard += 1) {
    const startKey = cursorBounds.startKey;
    const isOngoing = startKey === todayBounds.startKey;
    const hasFail = failStarts.has(startKey);
    const hasPreserve = preserveStarts.has(startKey);
    const val = getHabitPeriodTotal(habit, totalsByDate, startKey);
    const hit = isHabitGoalSatisfied(habit, val);

    if (hasFail) {
      flushRun();
    } else if (hit) {
      if (running === 0) runStart = startKey;
      runEnd = cursorBounds.endKey > todayKey ? todayKey : cursorBounds.endKey;
      running += 1;
    } else if (hasPreserve || isOngoing) {
      // Preserved skip or ongoing period keeps prior unbroken run alive.
    } else {
      flushRun();
    }
    cursorBounds = getHabitPeriodBounds(habit, addDays(cursorBounds.endKey, 1));
  }

  if (running > 0) {
    runs.push({ startKey: runStart, endKey: runEnd, length: running, isCurrent: true });
  }
  return runs;
}

/** Return all consecutive streak runs (>= 1 completed day or period) respecting weeklyDays, goalType, goalPeriod, skipByDate, and quit resets. */
export function getHabitStreakRuns(
  habit: Habit,
  totalsByDate: Map<string, number>,
  todayKey: string,
  skipByDate?: Map<string, SkipMode>,
  habitEntries?: HabitEntry[],
  nowMs = Date.now(),
): StreakRun[] {
  if (habit.type === 'quit') {
    const runs: StreakRun[] = [];
    const resets = (habitEntries || [])
      .filter((e) => !e.deletedAt && e.habitId === habit.id && e.kind === 'reset')
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));

    for (const r of resets) {
      const days = Math.max(0, Math.floor(r.value / 86400));
      if (days >= 1) {
        const endKey = r.dateKey;
        const startKey = r.previousQuitStart
          ? formatDateKey(new Date(r.previousQuitStart))
          : addDays(endKey, -days);
        runs.push({ startKey, endKey, length: days, isCurrent: false });
      }
    }

    if (habit.quitStartedAt) {
      const currentDays = Math.max(0, Math.floor(getQuitElapsedMs(habit, nowMs) / 86400000));
      if (currentDays >= 1) {
        const startKey = formatDateKey(new Date(habit.quitStartedAt));
        runs.push({
          startKey,
          endKey: todayKey,
          length: currentDays,
          isCurrent: true,
        });
      }
    }

    return runs;
  }
  if (habit.type === 'mood' || habit.type === 'weight') {
    const completedStarts = new Set<string>();
    let earliestMeasureKey: string | null = null;
    for (const e of habitEntries || []) {
      if (e.deletedAt || e.habitId !== habit.id || e.kind !== 'measure' || !e.dateKey) continue;
      if (e.dateKey > todayKey) continue;
      const bounds = getHabitPeriodBounds(habit, e.dateKey);
      completedStarts.add(bounds.startKey);
      if (!earliestMeasureKey || e.dateKey < earliestMeasureKey) {
        earliestMeasureKey = e.dateKey;
      }
    }
    if (completedStarts.size === 0 || !earliestMeasureKey) return [];

    const todayBounds = getHabitPeriodBounds(habit, todayKey);
    const createdKey = habit.createdAt ? formatDateKey(new Date(habit.createdAt)) : todayKey;
    const rawStartKey = createdKey < earliestMeasureKey ? createdKey : earliestMeasureKey;
    const firstBounds = getHabitPeriodBounds(
      habit,
      rawStartKey <= todayKey ? rawStartKey : earliestMeasureKey,
    );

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

    let cursorBounds = firstBounds;
    for (let guard = 0; guard < 12000 && cursorBounds.startKey <= todayBounds.startKey; guard += 1) {
      const hit = completedStarts.has(cursorBounds.startKey);
      const isOngoing = cursorBounds.startKey === todayBounds.startKey;
      if (hit) {
        if (running === 0) runStart = cursorBounds.startKey;
        runEnd = cursorBounds.endKey > todayKey ? todayKey : cursorBounds.endKey;
        running += 1;
      } else if (isOngoing) {
        // Ongoing period with no entry yet preserves any prior unbroken run.
      } else {
        flushRun();
      }
      cursorBounds = getHabitPeriodBounds(habit, addDays(cursorBounds.endKey, 1));
    }

    if (running > 0) {
      runs.push({ startKey: runStart, endKey: runEnd, length: running, isCurrent: true });
    }
    return runs;
  }
  if (habit.type !== 'count' && habit.type !== 'timer' && habit.type !== 'journal') return [];
  if ((habit.goalPeriod || 'day') !== 'day') {
    return getTargetPeriodRuns(habit, totalsByDate, todayKey, skipByDate);
  }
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
  habitEntries?: HabitEntry[],
): { currentStreak: number; bestStreak: number } {
  if (habit.type === 'task') {
    return { currentStreak: 0, bestStreak: 0 };
  }
  if (habit.type === 'mood' || habit.type === 'weight') {
    const completedStarts = new Set<string>();
    for (const e of habitEntries || []) {
      if (e.deletedAt || e.habitId !== habit.id || e.kind !== 'measure' || !e.dateKey) continue;
      if (e.dateKey > todayKey) continue;
      completedStarts.add(getHabitPeriodBounds(habit, e.dateKey).startKey);
    }
    if (completedStarts.size === 0) {
      return { currentStreak: 0, bestStreak: 0 };
    }

    const todayBounds = getHabitPeriodBounds(habit, todayKey);
    let cursorBounds = completedStarts.has(todayBounds.startKey)
      ? todayBounds
      : getHabitPeriodBounds(habit, addDays(todayBounds.startKey, -1));

    let currentStreak = 0;
    for (let guard = 0; guard < 12000; guard += 1) {
      if (!completedStarts.has(cursorBounds.startKey)) break;
      currentStreak += 1;
      cursorBounds = getHabitPeriodBounds(habit, addDays(cursorBounds.startKey, -1));
    }

    const runs = getHabitStreakRuns(habit, totalsByDate, todayKey, skipByDate, habitEntries, nowMs);
    let bestStreak = currentStreak;
    for (const r of runs) {
      if (r.length > bestStreak) bestStreak = r.length;
    }
    return { currentStreak, bestStreak };
  }
  if (habit.type === 'quit') {
    const elapsedMs = getQuitElapsedMs(habit, nowMs);
    const currentDays = Math.max(0, Math.floor(elapsedMs / 86400000));
    let bestDays = currentDays;
    if (habitEntries) {
      for (const e of habitEntries) {
        if (e.deletedAt || e.habitId !== habit.id || e.kind !== 'reset') continue;
        const resetDays = Math.max(0, Math.floor(e.value / 86400));
        if (resetDays > bestDays) bestDays = resetDays;
      }
    }
    return { currentStreak: currentDays, bestStreak: bestDays };
  }

  const scheduled = new Set(habit.weeklyDays?.length ? habit.weeklyDays : [0, 1, 2, 3, 4, 5, 6]);
  const earliestKey = formatDateKey(new Date(habit.createdAt));
  const isPeriodBased = (habit.goalPeriod || 'day') !== 'day';

  if (isPeriodBased) {
    const todayBounds = getHabitPeriodBounds(habit, todayKey);
    const firstBounds = getHabitPeriodBounds(
      habit,
      earliestKey <= todayKey ? earliestKey : todayKey,
    );
    const { preserveStarts, failStarts } = buildSkippedPeriodSets(habit, skipByDate);
    const todayVal = getHabitPeriodTotal(habit, totalsByDate, todayBounds.startKey);
    const todayHit = isHabitGoalSatisfied(habit, todayVal);

    let currentStreak = 0;
    if (!failStarts.has(todayBounds.startKey)) {
      let cursorBounds = todayHit
        ? todayBounds
        : getHabitPeriodBounds(habit, addDays(todayBounds.startKey, -1));

      for (let guard = 0; guard < 12000; guard += 1) {
        if (
          habit.goalType === 'negative' &&
          cursorBounds.endKey < earliestKey &&
          getHabitPeriodTotal(habit, totalsByDate, cursorBounds.startKey) === 0
        ) {
          break;
        }
        if (
          cursorBounds.startKey < firstBounds.startKey &&
          getHabitPeriodTotal(habit, totalsByDate, cursorBounds.startKey) === 0
        ) {
          break;
        }
        const startKey = cursorBounds.startKey;
        if (failStarts.has(startKey)) {
          break;
        }
        const val = getHabitPeriodTotal(habit, totalsByDate, startKey);
        if (isHabitGoalSatisfied(habit, val)) {
          currentStreak += 1;
        } else if (preserveStarts.has(startKey)) {
          // Preserved skip keeps period streak alive.
        } else {
          break;
        }
        cursorBounds = getHabitPeriodBounds(habit, addDays(cursorBounds.startKey, -1));
      }
    }

    const runs = getHabitStreakRuns(habit, totalsByDate, todayKey, skipByDate);
    let bestStreak = currentStreak;
    for (const r of runs) {
      if (r.length > bestStreak) bestStreak = r.length;
    }
    return { currentStreak, bestStreak };
  }

  const isDaysPerWeek = habit.dayScheduleMode === 'daysPerWeek';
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
      if (
        (habit.goalType === 'negative' || isPeriodBased) &&
        cursor < earliestKey &&
        !totalsByDate.has(cursor)
      ) {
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

/**
 * Calculate active streak as of a selected calendar date `targetDateKey`.
 * On today, preserves live ongoing streak even if today isn't completed yet.
 * On past days, reflects the exact streak standing on that date.
 */
export function calculateHabitStreakAsOf(
  habit: Habit,
  totalsByDate: Map<string, number>,
  targetDateKey: string,
  todayKey: string,
  nowMs: number,
  skipByDate?: Map<string, SkipMode>,
  habitEntries?: HabitEntry[],
  dayRolloverHour = 0,
  resetDates?: Set<string>,
): number {
  if (habit.type === 'task') {
    return 0;
  }
  if (habit.type === 'mood' || habit.type === 'weight') {
    if (targetDateKey >= todayKey) {
      return calculateHabitStreaks(habit, totalsByDate, todayKey, nowMs, skipByDate, habitEntries)
        .currentStreak;
    }
    const todayBounds = getHabitPeriodBounds(habit, todayKey);
    const targetBounds = getHabitPeriodBounds(habit, targetDateKey);
    if (targetBounds.startKey === todayBounds.startKey) {
      return calculateHabitStreaks(habit, totalsByDate, todayKey, nowMs, skipByDate, habitEntries)
        .currentStreak;
    }
    const completedStarts = new Set<string>();
    for (const e of habitEntries || []) {
      if (e.deletedAt || e.habitId !== habit.id || e.kind !== 'measure' || !e.dateKey) continue;
      if (e.dateKey > todayKey) continue;
      completedStarts.add(getHabitPeriodBounds(habit, e.dateKey).startKey);
    }
    if (!completedStarts.has(targetBounds.startKey)) {
      return 0;
    }
    let streak = 0;
    let cursorBounds = targetBounds;
    for (let guard = 0; guard < 12000; guard += 1) {
      if (!completedStarts.has(cursorBounds.startKey)) break;
      streak += 1;
      cursorBounds = getHabitPeriodBounds(habit, addDays(cursorBounds.startKey, -1));
    }
    return streak;
  }
  if (habit.type === 'quit') {
    if (targetDateKey === todayKey) {
      const elapsedMs = getQuitElapsedMs(habit, nowMs);
      return Math.max(0, Math.floor(elapsedMs / 86400000));
    }
    if (targetDateKey > todayKey && !habit.quitStartedAt) {
      return 0;
    }
    if (habitEntries && resetDates) {
      return (
        getQuitDaysOnDate(habit, habitEntries, targetDateKey, dayRolloverHour, resetDates) ?? 0
      );
    }
    return 0;
  }

  if (targetDateKey >= todayKey) {
    return calculateHabitStreaks(habit, totalsByDate, todayKey, nowMs, skipByDate, habitEntries)
      .currentStreak;
  }

  const scheduled = new Set(habit.weeklyDays?.length ? habit.weeklyDays : [0, 1, 2, 3, 4, 5, 6]);
  const earliestKey = formatDateKey(new Date(habit.createdAt));
  const isPeriodBased = (habit.goalPeriod || 'day') !== 'day';

  if (isPeriodBased) {
    const todayBounds = getHabitPeriodBounds(habit, todayKey);
    const targetBounds = getHabitPeriodBounds(habit, targetDateKey);
    if (targetBounds.startKey === todayBounds.startKey) {
      return calculateHabitStreaks(habit, totalsByDate, todayKey, nowMs, skipByDate, habitEntries)
        .currentStreak;
    }
    const firstBounds = getHabitPeriodBounds(
      habit,
      earliestKey <= todayKey ? earliestKey : todayKey,
    );
    const { preserveStarts, failStarts } = buildSkippedPeriodSets(habit, skipByDate);
    if (failStarts.has(targetBounds.startKey)) return 0;
    const targetVal = getHabitPeriodTotal(habit, totalsByDate, targetBounds.startKey);
    if (!isHabitGoalSatisfied(habit, targetVal) && !preserveStarts.has(targetBounds.startKey)) {
      return 0;
    }

    let streak = 0;
    let cursorBounds = targetBounds;
    for (let guard = 0; guard < 12000; guard += 1) {
      if (
        habit.goalType === 'negative' &&
        cursorBounds.endKey < earliestKey &&
        getHabitPeriodTotal(habit, totalsByDate, cursorBounds.startKey) === 0
      ) {
        break;
      }
      if (
        cursorBounds.startKey < firstBounds.startKey &&
        getHabitPeriodTotal(habit, totalsByDate, cursorBounds.startKey) === 0
      ) {
        break;
      }
      const startKey = cursorBounds.startKey;
      if (failStarts.has(startKey)) break;
      const val = getHabitPeriodTotal(habit, totalsByDate, startKey);
      if (isHabitGoalSatisfied(habit, val)) {
        streak += 1;
      } else if (preserveStarts.has(startKey)) {
        // Preserved skip keeps period streak alive.
      } else {
        break;
      }
      cursorBounds = getHabitPeriodBounds(habit, addDays(cursorBounds.startKey, -1));
    }
    return streak;
  }

  const isDaysPerWeek = habit.dayScheduleMode === 'daysPerWeek';
  const allowedWeekRest = isDaysPerWeek
    ? Math.max(0, 7 - Math.max(1, Math.min(7, Math.round(habit.daysPerWeek || 7))))
    : 0;

  const targetSkip = skipByDate?.get(targetDateKey);
  if (targetSkip === 'fail') return 0;

  const targetVal = isPeriodBased
    ? getHabitPeriodTotal(habit, totalsByDate, targetDateKey)
    : totalsByDate.get(targetDateKey) || 0;
  const targetHit = isHabitGoalSatisfied(habit, targetVal);
  const targetDt = parseDateKey(targetDateKey);
  const targetScheduled = isDaysPerWeek ? true : scheduled.has(targetDt.getDay());

  if (!targetHit && targetSkip !== 'preserve' && targetScheduled && !isDaysPerWeek) {
    return 0;
  }

  let streak = 0;
  let activeWeekKey = '';
  let activeWeekMisses = 0;
  let cursor = targetDateKey;
  for (let guard = 0; guard < 1200; guard += 1) {
    if (
      (habit.goalType === 'negative' || isPeriodBased) &&
      cursor < earliestKey &&
      !totalsByDate.has(cursor)
    ) {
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
      streak += 1;
    } else if (skip === 'preserve' || !isScheduled) {
      // Rest day or preserved skip keeps streak alive
    } else if (isDaysPerWeek && activeWeekMisses < allowedWeekRest) {
      activeWeekMisses += 1;
    } else {
      break;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** Determine whether a quit habit is currently paused at nowMs, accounting for scheduled resume. */
export function isHabitQuitPaused(
  habit: Pick<Habit, 'quitPausedAt' | 'quitScheduledResumeAt'>,
  nowMs: number = Date.now(),
): boolean {
  if (!habit.quitPausedAt) return false;
  if (habit.quitScheduledResumeAt) {
    const resumeMs = new Date(habit.quitScheduledResumeAt).getTime();
    if (Number.isFinite(resumeMs) && nowMs >= resumeMs) {
      return false;
    }
  }
  return true;
}

/** Compute elapsed abstinence ms accounting for paused state, scheduled resume, and cumulative pause gaps. */
export function getQuitElapsedMs(
  habit: Pick<Habit, 'quitStartedAt' | 'quitPausedAt' | 'quitPausedMs' | 'quitScheduledResumeAt'>,
  nowMs: number,
): number {
  if (!habit.quitStartedAt) return 0;
  const startMs = new Date(habit.quitStartedAt).getTime();
  if (!Number.isFinite(startMs)) return 0;
  const pauseMs = habit.quitPausedAt ? new Date(habit.quitPausedAt).getTime() : NaN;
  const resumeMs = habit.quitScheduledResumeAt
    ? new Date(habit.quitScheduledResumeAt).getTime()
    : NaN;
  const pausedGap = Math.max(0, habit.quitPausedMs || 0);

  if (Number.isFinite(pauseMs)) {
    if (Number.isFinite(resumeMs) && nowMs >= resumeMs) {
      const scheduledPauseGap = Math.max(0, resumeMs - pauseMs);
      return Math.max(0, nowMs - startMs - pausedGap - scheduledPauseGap);
    }
    const effectiveEnd = Math.min(nowMs, pauseMs);
    return Math.max(0, effectiveEnd - startMs - pausedGap);
  }

  return Math.max(0, nowMs - startMs - pausedGap);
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

/** Month & year header label (e.g. "Tháng 12, 2026" or "December 2026"). */
export function formatMonthYearComma(year: number, monthIndex0: number, lang: Lang): string {
  if (lang === 'vi') {
    return `Tháng ${monthIndex0 + 1}, ${year}`;
  }
  return `${EN_FULL_MONTHS[monthIndex0] || 'January'} ${year}`;
}

/**
 * Resolve target year, 0-indexed month, and selected dateKey when jumping/shifting to a month:
 * - Same month as `todayKey` -> selects `todayKey`
 * - Any other month -> selects the 1st of that month (`YYYY-MM-01`)
 * - Reports `changed: false` when picked month equals `(viewYear, viewMonth0)`.
 */
export function getMonthPickTarget(
  todayKey: string,
  viewYear: number,
  viewMonth0: number,
  pickedYear: number,
  pickedMonth0: number,
): { year: number; month0: number; selectedDateKey: string; changed: boolean } {
  const normalized = new Date(pickedYear, pickedMonth0, 1, 12, 0, 0, 0);
  const year = normalized.getFullYear();
  const month0 = normalized.getMonth();
  const prefix = `${year}-${String(month0 + 1).padStart(2, '0')}`;
  const selectedDateKey = todayKey.startsWith(prefix) ? todayKey : `${prefix}-01`;
  const changed = year !== viewYear || month0 !== viewMonth0;
  return { year, month0, selectedDateKey, changed };
}

/**
 * Relative contextual title for the Habits header ("Hôm nay" / "Hôm qua" / "Ngày mai"
 * or short weekday + date like "T2, 7 Thg 12" when further away).
 */
export function formatRelativeDateTitle(dateKey: string, todayKey: string, lang: Lang): string {
  if (dateKey === todayKey) {
    return lang === 'vi' ? 'Hôm nay' : 'Today';
  }
  if (dateKey === addDays(todayKey, -1)) {
    return lang === 'vi' ? 'Hôm qua' : 'Yesterday';
  }
  if (dateKey === addDays(todayKey, 1)) {
    return lang === 'vi' ? 'Ngày mai' : 'Tomorrow';
  }
  const dt = parseDateKey(dateKey);
  const todayDt = parseDateKey(todayKey);
  const includeYear = dt.getFullYear() !== todayDt.getFullYear();
  const jsDay = dt.getDay();
  const mondayIdx = jsDay === 0 ? 6 : jsDay - 1;
  const d = dt.getDate();
  const m = dt.getMonth() + 1;
  if (lang === 'vi') {
    const base = `${VI_WEEKDAYS[mondayIdx]}, ${d} Thg ${m}`;
    return includeYear ? `${base}, ${dt.getFullYear()}` : base;
  }
  const base = `${EN_WEEKDAYS_TOP[mondayIdx]}, ${EN_MONTHS[m - 1] || 'Jan'} ${d}`;
  return includeYear ? `${base}, ${dt.getFullYear()}` : base;
}

/**
 * Subtitle for the Habits header: "Tháng 12, 2026" when the visible week stays
 * inside one month, or "30 Thg 11 – 6 Thg 12" when the week spans two months.
 */
export function formatWeekHeaderSubtitle(
  weekDays: ReadonlyArray<Pick<WeekDayInfo, 'dateKey'>>,
  lang: Lang,
): string {
  if (weekDays.length === 0) return '';
  const first = weekDays[0].dateKey;
  const last = weekDays[weekDays.length - 1].dateKey;
  const [y1, m1, d1] = first.split('-').map(Number);
  const [, m2, d2] = last.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !m2 || !d2) return '';
  if (m1 === m2) {
    return formatMonthYearComma(y1, m1 - 1, lang);
  }
  if (lang === 'vi') {
    return `${d1} Thg ${m1} – ${d2} Thg ${m2}`;
  }
  const em1 = EN_MONTHS[m1 - 1] || 'Jan';
  const em2 = EN_MONTHS[m2 - 1] || 'Jan';
  return `${em1} ${d1} – ${em2} ${d2}`;
}

/** Format an ISO timestamp into local HH:mm (24h). */
export function formatTimeHHmm(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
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

/** Compute whole days elapsed in a quit streak as of a past/future dateKey (0 on reset days). */
export function getQuitDaysOnDate(
  habit: Habit,
  habitEntries: HabitEntry[],
  dateKey: string,
  rolloverHour: number,
  resetDates: Set<string>,
): number | null {
  if (resetDates.has(dateKey)) return 0;

  const atMsRaw = getDayEndMs(dateKey, rolloverHour);
  const pauseMs = habit.quitPausedAt ? new Date(habit.quitPausedAt).getTime() : NaN;
  const resumeMs = habit.quitScheduledResumeAt
    ? new Date(habit.quitScheduledResumeAt).getTime()
    : NaN;
  const scheduledResumedByDate =
    Number.isFinite(pauseMs) && Number.isFinite(resumeMs) && atMsRaw >= resumeMs;
  const atMs =
    Number.isFinite(pauseMs) && !scheduledResumedByDate && atMsRaw > pauseMs
      ? pauseMs
      : atMsRaw;

  const resets = habitEntries.filter(
    (e) => !e.deletedAt && e.habitId === habit.id && e.kind === 'reset',
  );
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

  let latestStart = -Infinity;
  for (const ts of candidateStarts) {
    if (Number.isFinite(ts) && ts <= atMsRaw && ts > latestStart) {
      latestStart = ts;
    }
  }
  if (latestStart === -Infinity) return null;
  const basePausedGap =
    habit.quitStartedAt && latestStart === new Date(habit.quitStartedAt).getTime()
      ? Math.max(0, habit.quitPausedMs || 0)
      : 0;
  const extraScheduledGap =
    scheduledResumedByDate &&
    habit.quitStartedAt &&
    latestStart === new Date(habit.quitStartedAt).getTime()
      ? Math.max(0, resumeMs - pauseMs)
      : 0;
  return Math.max(0, Math.floor((atMs - latestStart - basePausedGap - extraScheduledGap) / 86400000));
}

export interface QuitMilestoneDef {
  id: string;
  seconds: number;
  vi: string;
  en: string;
}

const DAY_S = 86400;

export const QUIT_MILESTONES: QuitMilestoneDef[] = [
  { id: '1d', seconds: 1 * DAY_S, vi: '1 ngày', en: '1 day' },
  { id: '2d', seconds: 2 * DAY_S, vi: '2 ngày', en: '2 days' },
  { id: '3d', seconds: 3 * DAY_S, vi: '3 ngày', en: '3 days' },
  { id: '1w', seconds: 7 * DAY_S, vi: '1 tuần', en: '1 week' },
  { id: '2w', seconds: 14 * DAY_S, vi: '2 tuần', en: '2 weeks' },
  { id: '3w', seconds: 21 * DAY_S, vi: '3 tuần', en: '3 weeks' },
  { id: '1m', seconds: 30 * DAY_S, vi: '1 tháng', en: '1 month' },
  { id: '2m', seconds: 60 * DAY_S, vi: '2 tháng', en: '2 months' },
  { id: '3m', seconds: 90 * DAY_S, vi: '3 tháng', en: '3 months' },
  { id: '4m', seconds: 120 * DAY_S, vi: '4 tháng', en: '4 months' },
  { id: '5m', seconds: 150 * DAY_S, vi: '5 tháng', en: '5 months' },
  { id: '6m', seconds: 180 * DAY_S, vi: '6 tháng', en: '6 months' },
  { id: '1y', seconds: 365 * DAY_S, vi: '1 năm', en: '1 year' },
  { id: '2y', seconds: 730 * DAY_S, vi: '2 năm', en: '2 years' },
  { id: '3y', seconds: 1095 * DAY_S, vi: '3 năm', en: '3 years' },
  { id: '4y', seconds: 1460 * DAY_S, vi: '4 năm', en: '4 years' },
  { id: '5y', seconds: 1825 * DAY_S, vi: '5 năm', en: '5 years' },
  { id: '6y', seconds: 2190 * DAY_S, vi: '6 năm', en: '6 years' },
  { id: '7y', seconds: 2555 * DAY_S, vi: '7 năm', en: '7 years' },
  { id: '8y', seconds: 2920 * DAY_S, vi: '8 năm', en: '8 years' },
  { id: '9y', seconds: 3285 * DAY_S, vi: '9 năm', en: '9 years' },
  { id: '10y', seconds: 3650 * DAY_S, vi: '10 năm', en: '10 years' },
];

export const DEFAULT_QUIT_MILESTONE_IDS: string[] = QUIT_MILESTONES.map((m) => m.id);

export function getQuitNextMilestone(
  habit: Pick<Habit, 'quitMilestonesEnabled' | 'quitMilestones'>,
  elapsedSeconds: number,
  hasStarted: boolean,
  lang: Lang = 'vi',
): { label: string | null; percent: number } {
  if (!hasStarted || habit.quitMilestonesEnabled === false) {
    return { label: null, percent: 0 };
  }
  const enabledList = Array.isArray(habit.quitMilestones)
    ? QUIT_MILESTONES.filter((m) => habit.quitMilestones!.includes(m.id))
    : QUIT_MILESTONES;
  if (enabledList.length === 0) {
    return { label: null, percent: 0 };
  }

  const next = enabledList.find((m) => m.seconds > Math.max(0, elapsedSeconds));
  if (!next) {
    const last = enabledList[enabledList.length - 1];
    return { label: lang === 'vi' ? last.vi : last.en, percent: 100 };
  }

  const percent = Math.min(99, Math.max(0, Math.floor((Math.max(0, elapsedSeconds) / next.seconds) * 100)));
  return {
    label: lang === 'vi' ? next.vi : next.en,
    percent,
  };
}

export function formatQuitSinceTimestamp(iso: string, lang: Lang = 'vi'): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const d = dt.getDate();
  const m = dt.getMonth();
  const y = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  if (lang === 'vi') {
    return `${d} Thg ${m + 1} ${y} ${hh}:${mm}`;
  }
  return `${d} ${EN_MONTHS[m] || 'Jan'} ${y} ${hh}:${mm}`;
}

export function formatDateTimeDMY(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}
