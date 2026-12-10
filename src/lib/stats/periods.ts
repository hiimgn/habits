import {
  addDays,
  formatDateKey,
  formatFullDate,
  formatFullMonthYear,
  formatWeekRange,
  getEffectiveDateKey,
  getMondayKey,
  parseDateKey,
  resolveEntryTimestampIso,
} from '../date';
import type { Lang } from '../i18n';
import type { HabitEntry } from '../../types/habit';
import type { PeriodBounds, StatsPeriod } from './types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getDaysInMonth(year: number, month0: number): number {
  return new Date(year, month0 + 1, 0).getDate();
}

export function enumerateDateKeys(startKey: string, endKey: string): string[] {
  if (!startKey || !endKey || startKey > endKey) return [];
  const keys: string[] = [];
  let cursor = startKey;
  for (let guard = 0; guard < 4000 && cursor <= endKey; guard += 1) {
    keys.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return keys;
}

export function diffDaysInclusive(startKey: string, endKey: string): number {
  if (!startKey || !endKey || startKey > endKey) return 0;
  const s = parseDateKey(startKey).getTime();
  const e = parseDateKey(endKey).getTime();
  return Math.max(0, Math.round((e - s) / 86400000) + 1);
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

/**
 * Compute current period bounds and fair same-elapsed-day previous period bounds.
 * Ensures incomplete periods compare strictly equal elapsed spans (e.g. day 9 vs days 1..9,
 * partial week Mon..Thu vs prev Mon..Thu, Leap Year Feb 29 vs Feb 28).
 */
export function computePeriodBounds(
  period: StatsPeriod,
  anchorKey: string,
  todayKey: string,
  lang: Lang,
  earliestKey = todayKey,
): PeriodBounds {
  const anchorDt = parseDateKey(anchorKey);
  const anchorY = anchorDt.getFullYear();
  const anchorM0 = anchorDt.getMonth();

  const todayDt = parseDateKey(todayKey);
  const todayY = todayDt.getFullYear();
  const todayM0 = todayDt.getMonth();
  const todayD = todayDt.getDate();

  if (period === 'month') {
    const daysInMo = getDaysInMonth(anchorY, anchorM0);
    const prefix = `${anchorY}-${pad2(anchorM0 + 1)}`;
    const startKey = `${prefix}-01`;
    const fullEndKey = `${prefix}-${pad2(daysInMo)}`;

    const isSameMonth = anchorY === todayY && anchorM0 === todayM0;
    const isFutureMonth = anchorY > todayY || (anchorY === todayY && anchorM0 > todayM0);
    const isIncomplete = isSameMonth || isFutureMonth;
    const evalEndKey = isFutureMonth
      ? addDays(startKey, -1)
      : isSameMonth
        ? todayKey
        : fullEndKey;

    const prevDt = new Date(anchorY, anchorM0 - 1, 1, 12, 0, 0, 0);
    const prevY = prevDt.getFullYear();
    const prevM0 = prevDt.getMonth();
    const daysInPrev = getDaysInMonth(prevY, prevM0);
    const prevPrefix = `${prevY}-${pad2(prevM0 + 1)}`;
    const prevStartKey = `${prevPrefix}-01`;
    const prevFullEndKey = `${prevPrefix}-${pad2(daysInPrev)}`;
    const prevEvalDays = isFutureMonth
      ? 0
      : isSameMonth
        ? Math.min(todayD, daysInPrev)
        : daysInPrev;
    const prevEvalEndKey =
      prevEvalDays > 0 ? `${prevPrefix}-${pad2(prevEvalDays)}` : addDays(prevStartKey, -1);

    return {
      period,
      label: formatFullMonthYear(anchorY, anchorM0, lang),
      startKey,
      fullEndKey,
      evalEndKey,
      isIncomplete,
      prevBounds: {
        startKey: prevStartKey,
        fullEndKey: prevFullEndKey,
        evalEndKey: prevEvalEndKey,
        label: formatFullMonthYear(prevY, prevM0, lang),
      },
      comparisonPhraseKey: 'statsComparedPrevMonth',
    };
  }

  if (period === 'week') {
    const startKey = getMondayKey(anchorKey);
    const fullEndKey = addDays(startKey, 6);
    const isCurrentWeek = todayKey >= startKey && todayKey <= fullEndKey;
    const isFutureWeek = startKey > todayKey;
    const isIncomplete = isCurrentWeek || isFutureWeek;
    const evalEndKey = isFutureWeek
      ? addDays(startKey, -1)
      : isCurrentWeek
        ? todayKey
        : fullEndKey;

    const elapsedDays = isFutureWeek ? 0 : diffDaysInclusive(startKey, evalEndKey);
    const prevStartKey = addDays(startKey, -7);
    const prevFullEndKey = addDays(fullEndKey, -7);
    const prevEvalEndKey =
      elapsedDays > 0 ? addDays(prevStartKey, elapsedDays - 1) : addDays(prevStartKey, -1);

    return {
      period,
      label: formatWeekRange(startKey, fullEndKey, lang),
      startKey,
      fullEndKey,
      evalEndKey,
      isIncomplete,
      prevBounds: {
        startKey: prevStartKey,
        fullEndKey: prevFullEndKey,
        evalEndKey: prevEvalEndKey,
        label: formatWeekRange(prevStartKey, prevFullEndKey, lang),
      },
      comparisonPhraseKey: 'statsComparedPrevWeek',
    };
  }

  if (period === 'year') {
    const startKey = `${anchorY}-01-01`;
    const fullEndKey = `${anchorY}-12-31`;
    const isCurrentYear = anchorY === todayY;
    const isFutureYear = anchorY > todayY;
    const isIncomplete = isCurrentYear || isFutureYear;
    const evalEndKey = isFutureYear
      ? addDays(startKey, -1)
      : isCurrentYear
        ? todayKey
        : fullEndKey;

    const prevY = anchorY - 1;
    const prevStartKey = `${prevY}-01-01`;
    const prevFullEndKey = `${prevY}-12-31`;
    let prevEvalEndKey = prevFullEndKey;
    if (isFutureYear) {
      prevEvalEndKey = addDays(prevStartKey, -1);
    } else if (isCurrentYear) {
      const daysInPrevTargetMonth = getDaysInMonth(prevY, todayM0);
      const clampedD = Math.min(todayD, daysInPrevTargetMonth);
      prevEvalEndKey = `${prevY}-${pad2(todayM0 + 1)}-${pad2(clampedD)}`;
    }

    return {
      period,
      label: String(anchorY),
      startKey,
      fullEndKey,
      evalEndKey,
      isIncomplete,
      prevBounds: {
        startKey: prevStartKey,
        fullEndKey: prevFullEndKey,
        evalEndKey: prevEvalEndKey,
        label: String(prevY),
      },
      comparisonPhraseKey: 'statsComparedPrevYear',
    };
  }

  if (period === 'day') {
    return {
      period,
      label: formatFullDate(anchorKey, lang),
      startKey: anchorKey,
      fullEndKey: anchorKey,
      evalEndKey: anchorKey,
      isIncomplete: false,
      prevBounds: null,
      comparisonPhraseKey: null,
    };
  }

  // 'all'
  const safeStart = earliestKey && earliestKey <= todayKey ? earliestKey : todayKey;
  return {
    period: 'all',
    label: lang === 'vi' ? 'Tất cả thời gian' : 'All time',
    startKey: safeStart,
    fullEndKey: todayKey,
    evalEndKey: todayKey,
    isIncomplete: false,
    prevBounds: null,
    comparisonPhraseKey: null,
  };
}
