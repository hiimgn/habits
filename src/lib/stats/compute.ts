import {
  addDays,
  calculateHabitStreaks,
  formatDateDMY,
  formatDateKey,
  formatDayMonth,
  formatHoursCompact,
  formatMonthYear,
  getEffectiveDateKey,
  getHabitStreakRuns,
  getMondayKey,
  getMondayWeekDays,
  getQuitElapsedMs,
  hasFractionalMinutes,
  isHabitGoalSatisfied,
  isHoursUnit,
  isTargetHabit,
  normalizeHabitGoalType,
  parseDateKey,
  resolveEntryTimestampIso,
  type SkipMode,
} from '../date';
import { formatElapsedAriaLabel, formatElapsedCompact } from '../elapsed';
import { displayHabitUnit, translate, type Lang } from '../i18n';
import { countWords, getJournalDayTotals, isFreeNoteEntry, isWordUnit } from '../journalNotes';
import { normalizeLegacyMeasureRecord } from '../measureRecords';
import { getMoodBandLabel } from '../mood';
import { getActiveHabits } from '../utils';
import type { Habit, HabitEntry } from '../../types/habit';
import {
  classifyHabitStatGroup,
  evaluateDeltaSentiment,
  getHabitGoodness,
} from './classify';
import {
  computePeriodBounds,
  diffDaysInclusive,
  enumerateDateKeys,
  getDaysInMonth,
  resolveEntryEffectiveDateKey,
} from './periods';
import type {
  ChartVisualKind,
  GoodnessDirection,
  HabitPeriodStats,
  HabitRecordsSummary,
  OverviewHabitRow,
  OverviewPeriodStats,
  PeriodBounds,
  StatComparison,
  StatsChartPoint,
  StatsKpiItem,
  StatsPeriod,
} from './types';

const EN_SHORT_MONTHS = [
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

const VI_FULL_WEEKDAYS = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

const EN_FULL_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function formatStatNumber(val: number, maxDecimals = 2): string {
  if (!Number.isFinite(val) || Math.abs(val) < 1e-6) return '0';
  if (Math.abs(val - Math.round(val)) < 0.0005) {
    return String(Math.round(val));
  }
  return val.toFixed(maxDecimals).replace(/\.?0+$/, '');
}

export function formatSignedStatNumber(val: number, maxDecimals = 2): string {
  if (!Number.isFinite(val) || Math.abs(val) < 1e-6) return '0';
  const sign = val > 0 ? '+' : '−';
  return `${sign}${formatStatNumber(Math.abs(val), maxDecimals)}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pickXAxisTicks(points: StatsChartPoint[], maxTicks = 6): string[] {
  if (points.length === 0) return [];
  if (points.length <= maxTicks) {
    return points.map((p) => p.label);
  }
  const indices = new Set<number>();
  indices.add(0);
  indices.add(points.length - 1);
  const step = (points.length - 1) / (maxTicks - 1);
  for (let i = 1; i < maxTicks - 1; i += 1) {
    indices.add(Math.round(i * step));
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < points.length; i += 1) {
    if (!indices.has(i)) continue;
    const lbl = points[i].label;
    if (!seen.has(lbl)) {
      seen.add(lbl);
      out.push(lbl);
    }
  }
  return out;
}

function computeWeightYDomain(
  points: StatsChartPoint[],
): [number, number] | undefined {
  const values: number[] = [];
  for (const p of points) {
    if (p.current !== null && Number.isFinite(p.current)) values.push(p.current);
    if (p.previous !== null && Number.isFinite(p.previous)) values.push(p.previous);
  }
  if (values.length === 0) return undefined;
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal;
  if (span < 0.2) {
    const lo = Math.max(0.1, Math.floor((minVal - 1) * 2) / 2);
    const hi = Math.ceil((maxVal + 1) * 2) / 2;
    return [lo, hi > lo ? hi : lo + 2];
  }
  const pad = Math.max(0.5, span * 0.2);
  const lo = Math.max(0.1, Math.floor((minVal - pad) * 2) / 2);
  const hi = Math.ceil((maxVal + pad) * 2) / 2;
  return [lo, hi > lo ? hi : lo + 1];
}

function buildComparison(
  bounds: PeriodBounds,
  currentVal: number | null,
  previousVal: number | null,
  hasPreviousData: boolean,
  unitLabel: string,
  goodness: GoodnessDirection,
  lang: Lang,
  decimals = 2,
): StatComparison {
  if (!bounds.prevBounds || !bounds.comparisonPhraseKey) {
    return {
      hasComparisonPeriod: false,
      hasPreviousData: false,
      delta: null,
      direction: null,
      sentiment: 'neutral',
      formattedText: '',
    };
  }
  if (!hasPreviousData || currentVal === null || previousVal === null) {
    return {
      hasComparisonPeriod: true,
      hasPreviousData: false,
      delta: null,
      direction: null,
      sentiment: 'neutral',
      formattedText: translate(lang, 'statsNoPrevData'),
    };
  }

  const rawDelta = currentVal - previousVal;
  const phrase = translate(lang, bounds.comparisonPhraseKey);
  if (Math.abs(rawDelta) < 1e-6) {
    return {
      hasComparisonPeriod: true,
      hasPreviousData: true,
      delta: 0,
      direction: 'flat',
      sentiment: 'neutral',
      formattedText: `${translate(lang, 'statsUnchanged')} ${phrase}`,
    };
  }

  const direction = rawDelta > 0 ? 'up' : 'down';
  const arrow = rawDelta > 0 ? '▲' : '▼';
  const sign = rawDelta > 0 ? '+' : '−';
  const numStr = formatStatNumber(Math.abs(rawDelta), decimals);
  const unitPart = unitLabel ? ` ${unitLabel}` : '';
  return {
    hasComparisonPeriod: true,
    hasPreviousData: true,
    delta: rawDelta,
    direction,
    sentiment: evaluateDeltaSentiment(rawDelta, goodness),
    formattedText: `${arrow} ${sign}${numStr}${unitPart} ${phrase}`,
  };
}

interface ResolvedHabitMaps {
  totalsByDate: Map<string, number>;
  skipByDate: Map<string, SkipMode>;
  resetDates: Set<string>;
  resetsByDate: Map<string, number>;
  measureEntriesByDate: Map<string, number[]>;
  measureAvgByDate: Map<string, number>;
  latestMeasureByDate: Map<string, number>;
  noteDates: Set<string>;
  resolvedEntries: HabitEntry[];
  earliestKey: string;
}

function buildResolvedHabitMaps(
  habit: Habit,
  entries: HabitEntry[],
  todayKey: string,
  dayRolloverHour: number,
): ResolvedHabitMaps {
  const totalsByDate = new Map<string, number>();
  const skipLatestByDate = new Map<string, { occurredAt: string; mode: SkipMode }>();
  const resetDates = new Set<string>();
  const resetsByDate = new Map<string, number>();
  const measureEntriesByDate = new Map<string, number[]>();
  const latestMeasureRecByDate = new Map<string, { occurredAt: string; value: number }>();
  const noteDates = new Set<string>();
  const resolvedEntries: HabitEntry[] = [];

  const createdKey = habit.createdAt ? formatDateKey(new Date(habit.createdAt)) : todayKey;
  let earliestKey = createdKey <= todayKey ? createdKey : todayKey;
  if (habit.type === 'quit' && habit.quitStartedAt) {
    const qk = formatDateKey(new Date(habit.quitStartedAt));
    if (qk && qk < earliestKey) earliestKey = qk;
  }

  if (habit.type === 'journal') {
    const journalTotals = getJournalDayTotals(entries, habit, dayRolloverHour);
    for (const [dk, total] of journalTotals.entries()) {
      totalsByDate.set(dk, total);
      if (dk < earliestKey) earliestKey = dk;
    }

    for (const rawEntry of entries) {
      if (rawEntry.deletedAt) continue;
      if (isFreeNoteEntry(rawEntry)) {
        const dk = resolveEntryEffectiveDateKey(rawEntry, dayRolloverHour);
        const entry: HabitEntry = dk === rawEntry.dateKey ? rawEntry : { ...rawEntry, dateKey: dk };
        resolvedEntries.push(entry);
        noteDates.add(dk);
        if (dk < earliestKey) earliestKey = dk;
        continue;
      }
      if (rawEntry.habitId !== habit.id || rawEntry.kind !== 'skip') continue;
      const dk = resolveEntryEffectiveDateKey(rawEntry, dayRolloverHour);
      const entry: HabitEntry = dk === rawEntry.dateKey ? rawEntry : { ...rawEntry, dateKey: dk };
      resolvedEntries.push(entry);
      if (dk < earliestKey) earliestKey = dk;
      const prev = skipLatestByDate.get(dk);
      if (!prev || entry.occurredAt >= prev.occurredAt) {
        skipLatestByDate.set(dk, {
          occurredAt: entry.occurredAt,
          mode: entry.value >= 1 ? 'preserve' : 'fail',
        });
      }
    }
  } else {
    for (const rawEntry of entries) {
      if (rawEntry.deletedAt || rawEntry.habitId !== habit.id) continue;
      const raw =
        rawEntry.kind === 'measure'
          ? normalizeLegacyMeasureRecord(rawEntry, habit.type)
          : rawEntry;
      const dk = resolveEntryEffectiveDateKey(raw, dayRolloverHour);
      const entry: HabitEntry = dk === raw.dateKey ? raw : { ...raw, dateKey: dk };
      resolvedEntries.push(entry);
      if (dk < earliestKey) earliestKey = dk;

      if (entry.kind === 'progress') {
        totalsByDate.set(dk, (totalsByDate.get(dk) || 0) + entry.value);
      } else if (entry.kind === 'note') {
        noteDates.add(dk);
      } else if (entry.kind === 'skip') {
        const prev = skipLatestByDate.get(dk);
        if (!prev || entry.occurredAt >= prev.occurredAt) {
          skipLatestByDate.set(dk, {
            occurredAt: entry.occurredAt,
            mode: entry.value >= 1 ? 'preserve' : 'fail',
          });
        }
      } else if (entry.kind === 'reset') {
        resetDates.add(dk);
        resetsByDate.set(dk, (resetsByDate.get(dk) || 0) + 1);
        if (entry.previousQuitStart) {
          const pk = formatDateKey(new Date(entry.previousQuitStart));
          if (pk && pk < earliestKey) earliestKey = pk;
        }
      } else if (entry.kind === 'measure') {
        const arr = measureEntriesByDate.get(dk) || [];
        arr.push(entry.value);
        measureEntriesByDate.set(dk, arr);
        const measureIso = resolveEntryTimestampIso(entry);
        const prevM = latestMeasureRecByDate.get(dk);
        if (!prevM || new Date(measureIso).getTime() >= new Date(prevM.occurredAt).getTime()) {
          latestMeasureRecByDate.set(dk, { occurredAt: measureIso, value: entry.value });
        }
      }
    }
    for (const [dk, total] of totalsByDate.entries()) {
      if (total < 0) totalsByDate.set(dk, 0);
    }
  }

  const skipByDate = new Map<string, SkipMode>();
  for (const [dk, rec] of skipLatestByDate.entries()) {
    skipByDate.set(dk, rec.mode);
  }
  const measureAvgByDate = new Map<string, number>();
  for (const [dk, arr] of measureEntriesByDate.entries()) {
    const sum = arr.reduce((s, v) => s + v, 0);
    measureAvgByDate.set(dk, sum / arr.length);
  }
  const latestMeasureByDate = new Map<string, number>();
  for (const [dk, rec] of latestMeasureRecByDate.entries()) {
    latestMeasureByDate.set(dk, rec.value);
  }

  return {
    totalsByDate,
    skipByDate,
    resetDates,
    resetsByDate,
    measureEntriesByDate,
    measureAvgByDate,
    latestMeasureByDate,
    noteDates,
    resolvedEntries,
    earliestKey,
  };
}

function getAllHistoryMonthBuckets(startKey: string, endKey: string): Array<{ year: number; month0: number }> {
  const sDt = parseDateKey(startKey);
  const eDt = parseDateKey(endKey);
  const buckets: Array<{ year: number; month0: number }> = [];
  let y = sDt.getFullYear();
  let m0 = sDt.getMonth();
  const endY = eDt.getFullYear();
  const endM0 = eDt.getMonth();
  while (y < endY || (y === endY && m0 <= endM0)) {
    buckets.push({ year: y, month0: m0 });
    m0 += 1;
    if (m0 >= 12) {
      m0 = 0;
      y += 1;
    }
    if (buckets.length > 120) break;
  }
  return buckets;
}

function isBinaryDayDone(habit: Habit, dk: string, maps: ResolvedHabitMaps): boolean {
  return isHabitGoalSatisfied(habit, maps.totalsByDate.get(dk) || 0);
}

function getBinaryScheduledCount(
  habit: Habit,
  startKey: string,
  endKey: string,
  maps: ResolvedHabitMaps,
): { completed: number; eligible: number } {
  const keys = enumerateDateKeys(startKey, endKey);
  if (keys.length === 0) return { completed: 0, eligible: 0 };
  const isSpecific = (habit.goalPeriod || 'day') === 'day' && habit.dayScheduleMode === 'specificDays';
  const scheduled = new Set(habit.weeklyDays?.length ? habit.weeklyDays : [0, 1, 2, 3, 4, 5, 6]);
  let completed = 0;
  let eligible = 0;

  for (const dk of keys) {
    const done = isBinaryDayDone(habit, dk, maps);
    const skip = maps.skipByDate.get(dk);
    const jsDay = parseDateKey(dk).getDay();
    const isSched = isSpecific ? scheduled.has(jsDay) : true;
    if (done) {
      completed += 1;
      eligible += 1;
    } else if (isSched && skip !== 'preserve') {
      eligible += 1;
    }
  }
  return { completed, eligible };
}

function computeMostMissedWeekday(
  habit: Habit,
  earliestKey: string,
  todayKey: string,
  maps: ResolvedHabitMaps,
  lang: Lang,
): { text: string; subtext?: string } {
  const totalSpanDays = diffDaysInclusive(earliestKey, todayKey);
  if (totalSpanDays < 14) {
    return {
      text: '—',
      subtext: translate(lang, 'statsMostMissedNeedData'),
    };
  }
  const isSpecific = (habit.goalPeriod || 'day') === 'day' && habit.dayScheduleMode === 'specificDays';
  const scheduled = new Set(habit.weeklyDays?.length ? habit.weeklyDays : [0, 1, 2, 3, 4, 5, 6]);
  const missedCounts = new Array<number>(7).fill(0);
  const schedCounts = new Array<number>(7).fill(0);

  const keys = enumerateDateKeys(earliestKey, todayKey);
  for (const dk of keys) {
    const jsDay = parseDateKey(dk).getDay();
    if (isSpecific && !scheduled.has(jsDay)) continue;
    if (maps.skipByDate.get(dk) === 'preserve') continue;
    schedCounts[jsDay] += 1;
    if (!isBinaryDayDone(habit, dk, maps)) {
      missedCounts[jsDay] += 1;
    }
  }

  let worstDay = -1;
  let worstRatio = 0;
  let worstMissed = 0;
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    if (schedCounts[d] <= 0 || missedCounts[d] <= 0) continue;
    const ratio = missedCounts[d] / schedCounts[d];
    if (ratio > worstRatio + 1e-6 || (Math.abs(ratio - worstRatio) <= 1e-6 && missedCounts[d] > worstMissed)) {
      worstRatio = ratio;
      worstMissed = missedCounts[d];
      worstDay = d;
    }
  }

  if (worstDay < 0) {
    return {
      text: translate(lang, 'statsMostMissedNone'),
    };
  }
  const dayName = lang === 'vi' ? VI_FULL_WEEKDAYS[worstDay] : EN_FULL_WEEKDAYS[worstDay];
  const missPct = Math.round(worstRatio * 100);
  return {
    text: dayName,
    subtext: `${worstMissed}/${schedCounts[worstDay]} (${missPct}%)`,
  };
}

function buildRecordsSummary(
  habit: Habit,
  maps: ResolvedHabitMaps,
  todayKey: string,
  nowMs: number,
  group: ReturnType<typeof classifyHabitStatGroup>,
): HabitRecordsSummary {
  const { currentStreak, bestStreak } = calculateHabitStreaks(
    habit,
    maps.totalsByDate,
    todayKey,
    nowMs,
    maps.skipByDate,
    maps.resolvedEntries,
  );
  const streakRuns = getHabitStreakRuns(
    habit,
    maps.totalsByDate,
    todayKey,
    maps.skipByDate,
    maps.resolvedEntries,
    nowMs,
  );
  let longestRun = streakRuns[0] || null;
  for (const r of streakRuns) {
    if (!longestRun || r.length > longestRun.length || (r.length === longestRun.length && r.endKey > longestRun.endKey)) {
      longestRun = r;
    }
  }

  const weekSums = new Map<string, number>();
  const monthSums = new Map<string, number>();
  const yearSums = new Map<string, number>();
  const weekdaySums = new Array<number>(7).fill(0);
  const weekdayCounts = new Array<number>(7).fill(0);
  const monthWeekSums = new Array<number>(5).fill(0);
  const monthWeekSlots = Array.from({ length: 5 }, () => new Set<string>());
  const calMonthSums = new Array<number>(12).fill(0);
  const calMonthYears = Array.from({ length: 12 }, () => new Set<string>());

  let bestDayKey = '';
  let bestDayVal = 0;

  const isMeasure = group === 'average';
  const isQuit = group === 'quit';
  const allDays = enumerateDateKeys(maps.earliestKey, todayKey);
  const totalDaysSpanned = Math.max(1, allDays.length);

  for (const scan of allDays) {
    const dt = parseDateKey(scan);
    let val = 0;
    let metricForRank = 0;
    if (isQuit) {
      const clean = !maps.resetDates.has(scan) ? 1 : 0;
      val = clean;
      metricForRank = clean;
    } else if (isMeasure) {
      const mv = maps.measureAvgByDate.get(scan);
      val = mv ?? 0;
      metricForRank = mv !== undefined ? 1 : 0;
    } else if (group === 'binary') {
      const done = isBinaryDayDone(habit, scan, maps) ? 1 : 0;
      val = habit.type === 'journal' ? maps.totalsByDate.get(scan) || 0 : done;
      metricForRank = done;
    } else {
      val = maps.totalsByDate.get(scan) || 0;
      metricForRank = val;
    }

    if (val > 0 && (val > bestDayVal || (val === bestDayVal && scan > bestDayKey))) {
      bestDayVal = val;
      bestDayKey = scan;
    }

    const monKey = getMondayKey(scan);
    weekSums.set(monKey, (weekSums.get(monKey) || 0) + metricForRank);

    const ymKey = scan.slice(0, 7);
    monthSums.set(ymKey, (monthSums.get(ymKey) || 0) + metricForRank);

    const yrKey = scan.slice(0, 4);
    yearSums.set(yrKey, (yearSums.get(yrKey) || 0) + metricForRank);

    const jsDay = dt.getDay();
    weekdaySums[jsDay] += metricForRank;
    weekdayCounts[jsDay] += 1;

    const wIdx = Math.min(4, Math.floor((dt.getDate() - 1) / 7));
    monthWeekSums[wIdx] += metricForRank;
    monthWeekSlots[wIdx].add(ymKey);

    const m0 = dt.getMonth();
    calMonthSums[m0] += metricForRank;
    calMonthYears[m0].add(yrKey);
  }

  let bestWeekMon = '';
  let bestWeekVal = 0;
  for (const [wk, v] of weekSums.entries()) {
    if (v > 0 && (v > bestWeekVal || (v === bestWeekVal && wk > bestWeekMon))) {
      bestWeekVal = v;
      bestWeekMon = wk;
    }
  }
  let bestMonthYm = '';
  let bestMonthVal = 0;
  for (const [ym, v] of monthSums.entries()) {
    if (v > 0 && (v > bestMonthVal || (v === bestMonthVal && ym > bestMonthYm))) {
      bestMonthVal = v;
      bestMonthYm = ym;
    }
  }
  let bestYearKey = '';
  let bestYearVal = 0;
  for (const [yr, v] of yearSums.entries()) {
    if (v > 0 && (v > bestYearVal || (v === bestYearVal && yr > bestYearKey))) {
      bestYearVal = v;
      bestYearKey = yr;
    }
  }

  const hourSums = new Array<number>(24).fill(0);
  let hasHourActivity = false;
  for (const e of maps.resolvedEntries) {
    if (e.dateKey > todayKey) continue;
    if (isMeasure && e.kind === 'measure') {
      const hr = new Date(resolveEntryTimestampIso(e)).getHours();
      if (Number.isFinite(hr)) {
        hourSums[hr] += 1;
        hasHourActivity = true;
      }
    } else if (habit.type === 'journal' && isFreeNoteEntry(e)) {
      const hr = new Date(resolveEntryTimestampIso(e)).getHours();
      if (Number.isFinite(hr)) {
        hourSums[hr] += isWordUnit(habit.unit) ? countWords(e.note) : 1;
        hasHourActivity = true;
      }
    } else if (!isMeasure && !isQuit && habit.type !== 'journal' && e.kind === 'progress' && e.value > 0) {
      const hr = new Date(e.occurredAt).getHours();
      if (Number.isFinite(hr)) {
        hourSums[hr] += e.value;
        hasHourActivity = true;
      }
    }
  }

  let bestHour = -1;
  let bestHourSum = 0;
  if (hasHourActivity) {
    for (let h = 0; h < 24; h += 1) {
      if (hourSums[h] > bestHourSum) {
        bestHourSum = hourSums[h];
        bestHour = h;
      }
    }
  }
  const bestHourAvg = bestHour >= 0 ? bestHourSum / totalDaysSpanned : 0;

  let bestWeekday = -1;
  let bestWeekdayAvg = 0;
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const cnt = weekdayCounts[d];
    if (cnt > 0 && weekdaySums[d] > 0) {
      const avg = weekdaySums[d] / cnt;
      if (avg > bestWeekdayAvg) {
        bestWeekdayAvg = avg;
        bestWeekday = d;
      }
    }
  }

  let bestMonthWeekIdx = -1;
  let bestMonthWeekAvg = 0;
  for (let i = 0; i < 5; i += 1) {
    const occ = monthWeekSlots[i].size;
    if (occ > 0 && monthWeekSums[i] > 0) {
      const avg = monthWeekSums[i] / occ;
      if (avg > bestMonthWeekAvg) {
        bestMonthWeekAvg = avg;
        bestMonthWeekIdx = i;
      }
    }
  }

  let bestCalMonth0 = -1;
  let bestCalMonthAvg = 0;
  for (let m0 = 0; m0 < 12; m0 += 1) {
    const occ = calMonthYears[m0].size;
    if (occ > 0 && calMonthSums[m0] > 0) {
      const avg = calMonthSums[m0] / occ;
      if (avg > bestCalMonthAvg) {
        bestCalMonthAvg = avg;
        bestCalMonth0 = m0;
      }
    }
  }

  return {
    currentStreak,
    longestStreak: bestStreak,
    longestRun,
    streakRuns,
    bestDayKey,
    bestDayVal,
    bestWeekMon,
    bestWeekVal,
    bestMonthYm,
    bestMonthVal,
    bestYearKey,
    bestYearVal,
    bestHour,
    bestHourAvg,
    bestWeekday,
    bestWeekdayAvg,
    bestMonthWeekIdx,
    bestMonthWeekAvg,
    bestCalMonth0,
    bestCalMonthAvg,
  };
}

function hasTrackedEntriesInOrBefore(
  maps: ResolvedHabitMaps,
  rangeStart: string,
  rangeEnd: string,
  allowedKinds: HabitEntry['kind'][],
): boolean {
  if (!rangeStart || !rangeEnd || rangeStart > rangeEnd) return false;
  let hasPriorAny = false;
  for (const e of maps.resolvedEntries) {
    if (!allowedKinds.includes(e.kind)) continue;
    if (e.dateKey >= rangeStart && e.dateKey <= rangeEnd) return true;
    if (e.dateKey <= rangeEnd) hasPriorAny = true;
  }
  return hasPriorAny;
}

export interface ComputeStatsOptions {
  period: StatsPeriod;
  anchorKey: string;
  todayKey?: string;
  nowMs?: number;
  dayRolloverHour?: number;
  lang: Lang;
}

/**
 * Pure statistics computation for a single habit across all 4 tracking groups
 * and all 5 periods, with fair elapsed-day comparisons and zero UI dependencies.
 */
export function computeHabitPeriodStats(
  habit: Habit,
  entries: HabitEntry[],
  options: ComputeStatsOptions,
): HabitPeriodStats {
  const dayRolloverHour = options.dayRolloverHour ?? 0;
  const nowMs = options.nowMs ?? Date.now();
  const todayKey = options.todayKey ?? getEffectiveDateKey(new Date(nowMs), dayRolloverHour);
  const lang = options.lang;

  const group = classifyHabitStatGroup(habit);
  const goodness = getHabitGoodness(habit);
  const maps = buildResolvedHabitMaps(habit, entries, todayKey, dayRolloverHour);

  // Determine earliest actual activity date for 'all' chart and 'hasPrevData'
  let earliestEntryKey = '';
  for (const e of maps.resolvedEntries) {
    if (!earliestEntryKey || e.dateKey < earliestEntryKey) earliestEntryKey = e.dateKey;
  }
  if (habit.type === 'quit' && habit.quitStartedAt) {
    const qk = formatDateKey(new Date(habit.quitStartedAt));
    if (!earliestEntryKey || qk < earliestEntryKey) earliestEntryKey = qk;
  }
  const allStartKey = earliestEntryKey && earliestEntryKey <= todayKey ? earliestEntryKey : maps.earliestKey;
  const bounds = computePeriodBounds(options.period, options.anchorKey, todayKey, lang, allStartKey);
  const records = buildRecordsSummary(habit, maps, todayKey, nowMs, group);

  const unitWord = displayHabitUnit(habit.unit, habit.unitPlural, 2, lang);
  const daysWord = translate(lang, 'statsDaysUnitShort');
  const timesWord = translate(lang, 'statsTimesUnitShort');

  // === GROUP 1: BINARY (Có/Không) ===
  if (group === 'binary') {
    const { completed, eligible } = getBinaryScheduledCount(habit, bounds.startKey, bounds.evalEndKey, maps);
    const ratePct = eligible > 0 ? Math.round((completed / eligible) * 100) : 0;

    let prevCompleted: number | null = null;
    const hasPrevData = bounds.prevBounds
      ? hasTrackedEntriesInOrBefore(maps, bounds.prevBounds.startKey, bounds.prevBounds.evalEndKey, [
          'progress',
          'note',
          'skip',
        ])
      : false;
    if (bounds.prevBounds && hasPrevData) {
      prevCompleted = getBinaryScheduledCount(
        habit,
        bounds.prevBounds.startKey,
        bounds.prevBounds.evalEndKey,
        maps,
      ).completed;
    }

    const comparison = buildComparison(
      bounds,
      completed,
      prevCompleted,
      hasPrevData,
      daysWord,
      goodness,
      lang,
      0,
    );

    const prevDayKey = addDays(bounds.startKey, -1);
    const prevDayDone = isBinaryDayDone(habit, prevDayKey, maps);
    const dayRefLabel = prevDayDone
      ? translate(lang, 'statsCompletedOnDay')
      : translate(lang, 'statsNotCompletedOnDay');
    const dayReferenceText =
      bounds.period === 'day'
        ? translate(lang, bounds.startKey === todayKey ? 'statsYesterdayRef' : 'statsPrevDayRef', {
            val: dayRefLabel,
          })
        : null;

    const chartPoints: StatsChartPoint[] = [];
    let chartKind: ChartVisualKind = 'none';
    if (bounds.period === 'month') {
      chartKind = 'bar';
      const anchorDt = parseDateKey(bounds.startKey);
      const y = anchorDt.getFullYear();
      const m0 = anchorDt.getMonth();
      const daysInMo = getDaysInMonth(y, m0);
      const numWeeks = Math.ceil(daysInMo / 7);
      const prefix = `${y}-${pad2(m0 + 1)}`;

      const prevDt = bounds.prevBounds ? parseDateKey(bounds.prevBounds.startKey) : null;
      const prevY = prevDt ? prevDt.getFullYear() : y;
      const prevM0 = prevDt ? prevDt.getMonth() : m0;
      const daysInPrevMo = getDaysInMonth(prevY, prevM0);
      const prevPrefix = `${prevY}-${pad2(prevM0 + 1)}`;

      for (let w = 0; w < numWeeks; w += 1) {
        const dStart = w * 7 + 1;
        const dEnd = Math.min(daysInMo, (w + 1) * 7);
        let curCount = 0;
        let hasCurBucket = false;
        for (let d = dStart; d <= dEnd; d += 1) {
          const dk = `${prefix}-${pad2(d)}`;
          if (dk <= bounds.evalEndKey) {
            hasCurBucket = true;
            if (isBinaryDayDone(habit, dk, maps)) curCount += 1;
          }
        }
        let prevCount: number | null = null;
        if (hasPrevData && bounds.prevBounds && hasCurBucket) {
          const prevEndDay = Math.min(dEnd, daysInPrevMo);
          let pSum = 0;
          let hasPrevDayInBucket = false;
          for (let d = dStart; d <= prevEndDay; d += 1) {
            const pdk = `${prevPrefix}-${pad2(d)}`;
            if (pdk <= bounds.prevBounds.evalEndKey) {
              hasPrevDayInBucket = true;
              if (isBinaryDayDone(habit, pdk, maps)) pSum += 1;
            }
          }
          if (hasPrevDayInBucket) prevCount = pSum;
        }

        chartPoints.push({
          key: `w${w + 1}`,
          label: `T${w + 1}`,
          tooltipLabel: `${translate(lang, 'statsWeekNum', { n: w + 1 })} (${dStart}–${dEnd})`,
          current: hasCurBucket ? curCount : null,
          previous: prevCount,
        });
      }
    } else if (bounds.period === 'year') {
      chartKind = 'bar';
      const y = parseDateKey(bounds.startKey).getFullYear();
      const prevY = y - 1;
      for (let m0 = 0; m0 < 12; m0 += 1) {
        const moPrefix = `${y}-${pad2(m0 + 1)}`;
        const daysInMo = getDaysInMonth(y, m0);
        let curCount = 0;
        let hasCur = false;
        for (let d = 1; d <= daysInMo; d += 1) {
          const dk = `${moPrefix}-${pad2(d)}`;
          if (dk <= bounds.evalEndKey) {
            hasCur = true;
            if (isBinaryDayDone(habit, dk, maps)) curCount += 1;
          }
        }
        let prevCount: number | null = null;
        if (hasPrevData && bounds.prevBounds && hasCur) {
          const prevMoPrefix = `${prevY}-${pad2(m0 + 1)}`;
          const prevDays = getDaysInMonth(prevY, m0);
          let pSum = 0;
          let hasPrevBucket = false;
          for (let d = 1; d <= prevDays; d += 1) {
            const pdk = `${prevMoPrefix}-${pad2(d)}`;
            if (pdk <= bounds.prevBounds.evalEndKey) {
              hasPrevBucket = true;
              if (isBinaryDayDone(habit, pdk, maps)) pSum += 1;
            }
          }
          if (hasPrevBucket) prevCount = pSum;
        }
        const shortMo = lang === 'vi' ? `T${m0 + 1}` : EN_SHORT_MONTHS[m0];
        chartPoints.push({
          key: moPrefix,
          label: shortMo,
          tooltipLabel: formatMonthYear(y, m0, lang),
          current: hasCur ? curCount : null,
          previous: prevCount,
        });
      }
    } else if (bounds.period === 'all') {
      chartKind = 'bar';
      const monthBuckets = getAllHistoryMonthBuckets(allStartKey, todayKey);
      if (monthBuckets.length > 24) {
        const byYear = new Map<number, number>();
        for (const b of monthBuckets) {
          const prefix = `${b.year}-${pad2(b.month0 + 1)}`;
          const daysInMo = getDaysInMonth(b.year, b.month0);
          let c = 0;
          for (let d = 1; d <= daysInMo; d += 1) {
            const dk = `${prefix}-${pad2(d)}`;
            if (dk > todayKey) break;
            if (isBinaryDayDone(habit, dk, maps)) c += 1;
          }
          byYear.set(b.year, (byYear.get(b.year) || 0) + c);
        }
        for (const [yr, cnt] of byYear.entries()) {
          chartPoints.push({
            key: String(yr),
            label: String(yr),
            tooltipLabel: String(yr),
            current: cnt,
            previous: null,
          });
        }
      } else {
        for (const b of monthBuckets) {
          const prefix = `${b.year}-${pad2(b.month0 + 1)}`;
          const daysInMo = getDaysInMonth(b.year, b.month0);
          let c = 0;
          for (let d = 1; d <= daysInMo; d += 1) {
            const dk = `${prefix}-${pad2(d)}`;
            if (dk > todayKey) break;
            if (isBinaryDayDone(habit, dk, maps)) c += 1;
          }
          chartPoints.push({
            key: prefix,
            label: `${b.month0 + 1}/${String(b.year).slice(-2)}`,
            tooltipLabel: formatMonthYear(b.year, b.month0, lang),
            current: c,
            previous: null,
          });
        }
      }
    }

    const hasChartData =
      chartKind !== 'none' &&
      (maps.resolvedEntries.some((e) => e.kind === 'progress' || e.kind === 'note') || completed > 0);
    const mostMissed = computeMostMissedWeekday(habit, allStartKey, todayKey, maps, lang);

    const kpis: StatsKpiItem[] = [
      {
        id: 'completion-rate',
        label: translate(lang, 'statsCompletionRateTitle'),
        value: `${ratePct}%`,
        subtext: `${completed}/${eligible} ${daysWord}`,
      },
      {
        id: 'streaks',
        label: translate(lang, 'statsCurrentStreakTitle'),
        value: `${records.currentStreak} ${daysWord}`,
        subtext: `${translate(lang, 'statsBestEver')}: ${records.longestStreak} ${daysWord}`,
      },
      {
        id: 'most-missed',
        label: translate(lang, 'statsMostMissedWeekdayTitle'),
        value: mostMissed.text,
        subtext: mostMissed.subtext,
      },
    ];

    const headlineValue =
      bounds.period === 'day'
        ? isBinaryDayDone(habit, bounds.startKey, maps)
          ? translate(lang, 'statsCompletedOnDay')
          : translate(lang, 'statsNotCompletedOnDay')
        : String(completed);

    return {
      group,
      goodness,
      period: bounds.period,
      bounds,
      headlineValue,
      headlineUnit: bounds.period === 'day' ? undefined : daysWord,
      headlineNumeric: completed,
      comparison,
      dayReferenceText,
      chartKind,
      hasChartData,
      chartPoints,
      xAxisTicks: pickXAxisTicks(chartPoints),
      goalLineValue: null,
      unitSuffix: daysWord,
      kpis,
      records,
    };
  }

  // === GROUP 2: CUMULATIVE (Cộng dồn) ===
  if (group === 'cumulative') {
    const evalKeys = enumerateDateKeys(bounds.startKey, bounds.evalEndKey);
    let total = 0;
    let bestInPeriodVal = 0;
    let bestInPeriodKey = '';
    for (const dk of evalKeys) {
      const v = maps.totalsByDate.get(dk) || 0;
      total += v;
      if (v > 0 && (v > bestInPeriodVal || (v === bestInPeriodVal && dk > bestInPeriodKey))) {
        bestInPeriodVal = v;
        bestInPeriodKey = dk;
      }
    }
    const elapsedDays = Math.max(1, evalKeys.length);
    const dailyAvg = total / elapsedDays;

    const hasPrevData = bounds.prevBounds
      ? hasTrackedEntriesInOrBefore(
          maps,
          bounds.prevBounds.startKey,
          bounds.prevBounds.evalEndKey,
          habit.type === 'journal' ? ['note'] : ['progress'],
        )
      : false;
    let prevTotal: number | null = null;
    if (bounds.prevBounds && hasPrevData) {
      const prevKeys = enumerateDateKeys(bounds.prevBounds.startKey, bounds.prevBounds.evalEndKey);
      prevTotal = prevKeys.reduce((acc, dk) => acc + (maps.totalsByDate.get(dk) || 0), 0);
    }

    const useHoursDisplay =
      isHoursUnit(habit.unit) &&
      (hasFractionalMinutes(habit.target) ||
        hasFractionalMinutes(total) ||
        (habit.target > 0 && habit.target < 1));

    const fmtVal = (v: number) =>
      useHoursDisplay ? formatHoursCompact(v, lang, habit.target) : formatStatNumber(v);
    const fmtDeltaUnit = useHoursDisplay ? '' : unitWord;

    const comparison = buildComparison(
      bounds,
      total,
      prevTotal,
      hasPrevData,
      fmtDeltaUnit,
      goodness,
      lang,
      2,
    );

    const prevDayVal = maps.totalsByDate.get(addDays(bounds.startKey, -1)) || 0;
    const dayRefFormatted = useHoursDisplay
      ? formatHoursCompact(prevDayVal, lang, habit.target)
      : `${formatStatNumber(prevDayVal)} ${unitWord}`;
    const dayReferenceText =
      bounds.period === 'day'
        ? translate(lang, bounds.startKey === todayKey ? 'statsYesterdayRef' : 'statsPrevDayRef', {
            val: dayRefFormatted,
          })
        : null;

    const chartPoints: StatsChartPoint[] = [];
    let chartKind: ChartVisualKind = 'none';
    let goalLineValue: number | null = null;
    const habitGoalPeriod = habit.goalPeriod || 'day';

    if (bounds.period === 'week') {
      chartKind = 'line';
      if (habitGoalPeriod === 'day' && habit.target > 0) {
        goalLineValue = habit.target;
      }
      const weekDays = getMondayWeekDays(bounds.startKey, lang);
      const prevWeekStart = bounds.prevBounds?.startKey;
      weekDays.forEach((wd, idx) => {
        const curVal = wd.dateKey <= bounds.evalEndKey ? maps.totalsByDate.get(wd.dateKey) || 0 : null;
        let prevVal: number | null = null;
        if (hasPrevData && prevWeekStart && bounds.prevBounds) {
          const pdk = addDays(prevWeekStart, idx);
          if (pdk <= bounds.prevBounds.evalEndKey) {
            prevVal = maps.totalsByDate.get(pdk) || 0;
          }
        }
        chartPoints.push({
          key: wd.dateKey,
          label: wd.shortTop,
          tooltipLabel: `${wd.shortTop} ${formatDateDMY(wd.dateKey)}`,
          current: curVal,
          previous: prevVal,
        });
      });
    } else if (bounds.period === 'month') {
      chartKind = 'line';
      if (habitGoalPeriod === 'day' && habit.target > 0) {
        goalLineValue = habit.target;
      }
      const anchorDt = parseDateKey(bounds.startKey);
      const y = anchorDt.getFullYear();
      const m0 = anchorDt.getMonth();
      const daysInMo = getDaysInMonth(y, m0);
      const prefix = `${y}-${pad2(m0 + 1)}`;

      const prevDt = bounds.prevBounds ? parseDateKey(bounds.prevBounds.startKey) : null;
      const prevY = prevDt ? prevDt.getFullYear() : y;
      const prevM0 = prevDt ? prevDt.getMonth() : m0;
      const daysInPrevMo = getDaysInMonth(prevY, prevM0);
      const prevPrefix = `${prevY}-${pad2(prevM0 + 1)}`;

      for (let d = 1; d <= daysInMo; d += 1) {
        const dk = `${prefix}-${pad2(d)}`;
        const curVal = dk <= bounds.evalEndKey ? maps.totalsByDate.get(dk) || 0 : null;
        let prevVal: number | null = null;
        if (hasPrevData && bounds.prevBounds && d <= daysInPrevMo) {
          const pdk = `${prevPrefix}-${pad2(d)}`;
          if (pdk <= bounds.prevBounds.evalEndKey) {
            prevVal = maps.totalsByDate.get(pdk) || 0;
          }
        }
        chartPoints.push({
          key: dk,
          label: String(d),
          tooltipLabel: formatDateDMY(dk),
          current: curVal,
          previous: prevVal,
        });
      }
    } else if (bounds.period === 'year') {
      chartKind = 'line';
      if (habitGoalPeriod === 'month' && habit.target > 0) {
        goalLineValue = habit.target;
      }
      const y = parseDateKey(bounds.startKey).getFullYear();
      const prevY = y - 1;
      for (let m0 = 0; m0 < 12; m0 += 1) {
        const moPrefix = `${y}-${pad2(m0 + 1)}`;
        const daysInMo = getDaysInMonth(y, m0);
        let curSum = 0;
        let hasCur = false;
        for (let d = 1; d <= daysInMo; d += 1) {
          const dk = `${moPrefix}-${pad2(d)}`;
          if (dk <= bounds.evalEndKey) {
            hasCur = true;
            curSum += maps.totalsByDate.get(dk) || 0;
          }
        }
        let prevSum: number | null = null;
        if (hasPrevData && bounds.prevBounds && hasCur) {
          const prevMoPrefix = `${prevY}-${pad2(m0 + 1)}`;
          const daysInPrev = getDaysInMonth(prevY, m0);
          let pSum = 0;
          let hasPrevBucket = false;
          for (let d = 1; d <= daysInPrev; d += 1) {
            const pdk = `${prevMoPrefix}-${pad2(d)}`;
            if (pdk <= bounds.prevBounds.evalEndKey) {
              hasPrevBucket = true;
              pSum += maps.totalsByDate.get(pdk) || 0;
            }
          }
          if (hasPrevBucket) prevSum = pSum;
        }
        const shortMo = lang === 'vi' ? `T${m0 + 1}` : EN_SHORT_MONTHS[m0];
        chartPoints.push({
          key: moPrefix,
          label: shortMo,
          tooltipLabel: formatMonthYear(y, m0, lang),
          current: hasCur ? curSum : null,
          previous: prevSum,
        });
      }
    } else if (bounds.period === 'all') {
      chartKind = 'line';
      const monthBuckets = getAllHistoryMonthBuckets(allStartKey, todayKey);
      if (monthBuckets.length > 24) {
        const byYear = new Map<number, number>();
        for (const b of monthBuckets) {
          const prefix = `${b.year}-${pad2(b.month0 + 1)}`;
          const daysInMo = getDaysInMonth(b.year, b.month0);
          let sum = 0;
          for (let d = 1; d <= daysInMo; d += 1) {
            const dk = `${prefix}-${pad2(d)}`;
            if (dk > todayKey) break;
            sum += maps.totalsByDate.get(dk) || 0;
          }
          byYear.set(b.year, (byYear.get(b.year) || 0) + sum);
        }
        for (const [yr, sum] of byYear.entries()) {
          chartPoints.push({
            key: String(yr),
            label: String(yr),
            tooltipLabel: String(yr),
            current: sum,
            previous: null,
          });
        }
      } else {
        if (habitGoalPeriod === 'month' && habit.target > 0) {
          goalLineValue = habit.target;
        }
        for (const b of monthBuckets) {
          const prefix = `${b.year}-${pad2(b.month0 + 1)}`;
          const daysInMo = getDaysInMonth(b.year, b.month0);
          let sum = 0;
          for (let d = 1; d <= daysInMo; d += 1) {
            const dk = `${prefix}-${pad2(d)}`;
            if (dk > todayKey) break;
            sum += maps.totalsByDate.get(dk) || 0;
          }
          chartPoints.push({
            key: prefix,
            label: `${b.month0 + 1}/${String(b.year).slice(-2)}`,
            tooltipLabel: formatMonthYear(b.year, b.month0, lang),
            current: sum,
            previous: null,
          });
        }
      }
    }

    const hasChartData =
      chartKind !== 'none' &&
      (habit.type === 'journal'
        ? Array.from(maps.totalsByDate.values()).some((v) => v > 0)
        : maps.resolvedEntries.some((e) => e.kind === 'progress' && e.value > 0));

    const kpis: StatsKpiItem[] = [
      {
        id: 'total',
        label: translate(lang, 'statsTotalTitle'),
        value: useHoursDisplay ? fmtVal(total) : `${fmtVal(total)} ${unitWord}`,
      },
      {
        id: 'daily-avg',
        label: translate(lang, 'statsDailyAvgTitle'),
        value: useHoursDisplay ? fmtVal(dailyAvg) : `${formatStatNumber(dailyAvg)} ${unitWord}`,
        subtext: `${elapsedDays} ${daysWord}`,
      },
      {
        id: 'best-day',
        label: translate(lang, 'statsBestDayTitle'),
        value:
          bestInPeriodVal > 0
            ? useHoursDisplay
              ? fmtVal(bestInPeriodVal)
              : `${fmtVal(bestInPeriodVal)} ${unitWord}`
            : '—',
        subtext: bestInPeriodKey ? formatDayMonth(bestInPeriodKey) : translate(lang, 'statsNoDataYet'),
      },
    ];

    return {
      group,
      goodness,
      period: bounds.period,
      bounds,
      headlineValue: fmtVal(total),
      headlineUnit: useHoursDisplay ? undefined : unitWord,
      headlineNumeric: total,
      comparison,
      dayReferenceText,
      chartKind,
      hasChartData,
      chartPoints,
      xAxisTicks: pickXAxisTicks(chartPoints),
      goalLineValue,
      unitSuffix: useHoursDisplay ? '' : unitWord,
      kpis,
      records,
    };
  }

  // === GROUP 3: AVERAGE (Giá trị trung bình: mood / weight) ===
  if (group === 'average') {
    const isMood = habit.type === 'mood';
    const measureUnit = isMood ? '/ 100' : 'kg';

    const getMeasureStatsInRange = (start: string, end: string) => {
      if (!start || !end || start > end) {
        return { count: 0, avg: null as number | null, latest: null as { dateKey: string; value: number } | null, first: null as number | null, min: null as number | null, max: null as number | null };
      }
      const inRange = maps.resolvedEntries
        .filter((e) => e.kind === 'measure' && e.dateKey >= start && e.dateKey <= end)
        .sort((a, b) =>
          a.dateKey !== b.dateKey
            ? a.dateKey.localeCompare(b.dateKey)
            : new Date(resolveEntryTimestampIso(a)).getTime() -
              new Date(resolveEntryTimestampIso(b)).getTime(),
        );
      if (inRange.length === 0) {
        return { count: 0, avg: null, latest: null, first: null, min: null, max: null };
      }
      let sum = 0;
      let minV = Infinity;
      let maxV = -Infinity;
      for (const e of inRange) {
        sum += e.value;
        if (e.value < minV) minV = e.value;
        if (e.value > maxV) maxV = e.value;
      }
      const last = inRange[inRange.length - 1];
      return {
        count: inRange.length,
        avg: sum / inRange.length,
        latest: { dateKey: last.dateKey, value: last.value },
        first: inRange[0].value,
        min: minV,
        max: maxV,
      };
    };

    const cur = getMeasureStatsInRange(bounds.startKey, bounds.evalEndKey);
    const prev = bounds.prevBounds
      ? getMeasureStatsInRange(bounds.prevBounds.startKey, bounds.prevBounds.evalEndKey)
      : null;
    const hasPrevData = Boolean(prev && prev.count > 0 && prev.avg !== null);
    const curCmpVal = isMood && cur.avg !== null ? Math.round(cur.avg) : cur.avg;
    const prevCmpVal = isMood && prev && prev.avg !== null ? Math.round(prev.avg) : prev ? prev.avg : null;

    const comparison = buildComparison(
      bounds,
      curCmpVal,
      prevCmpVal,
      hasPrevData,
      isMood ? (lang === 'vi' ? 'điểm' : 'pts') : 'kg',
      goodness,
      lang,
      isMood ? 0 : 2,
    );

    const prevDayKey = addDays(bounds.startKey, -1);
    const prevDayAvg = maps.measureAvgByDate.get(prevDayKey);
    const dayReferenceText =
      bounds.period === 'day'
        ? translate(lang, bounds.startKey === todayKey ? 'statsYesterdayRef' : 'statsPrevDayRef', {
            val:
              prevDayAvg !== undefined
                ? isMood
                  ? `${Math.round(prevDayAvg)} ${measureUnit}`
                  : `${formatStatNumber(prevDayAvg)} ${measureUnit}`
                : translate(lang, 'statsNoDataYet'),
          })
        : null;

    const getMonthAvg = (y: number, m0: number, maxKey: string): number | null => {
      const prefix = `${y}-${pad2(m0 + 1)}`;
      const daysInMo = getDaysInMonth(y, m0);
      let sum = 0;
      let cnt = 0;
      for (let d = 1; d <= daysInMo; d += 1) {
        const dk = `${prefix}-${pad2(d)}`;
        if (dk > maxKey) break;
        const arr = maps.measureEntriesByDate.get(dk);
        if (arr) {
          for (const v of arr) {
            sum += v;
            cnt += 1;
          }
        }
      }
      return cnt > 0 ? sum / cnt : null;
    };

    const chartPoints: StatsChartPoint[] = [];
    let chartKind: ChartVisualKind = 'none';

    if (bounds.period === 'week') {
      chartKind = 'line';
      const weekDays = getMondayWeekDays(bounds.startKey, lang);
      const prevWeekStart = bounds.prevBounds?.startKey;
      weekDays.forEach((wd, idx) => {
        const curVal =
          wd.dateKey <= bounds.evalEndKey ? maps.measureAvgByDate.get(wd.dateKey) ?? null : null;
        let prevVal: number | null = null;
        if (hasPrevData && prevWeekStart && bounds.prevBounds) {
          const pdk = addDays(prevWeekStart, idx);
          if (pdk <= bounds.prevBounds.evalEndKey) {
            prevVal = maps.measureAvgByDate.get(pdk) ?? null;
          }
        }
        chartPoints.push({
          key: wd.dateKey,
          label: wd.shortTop,
          tooltipLabel: `${wd.shortTop} ${formatDateDMY(wd.dateKey)}`,
          current: curVal,
          previous: prevVal,
        });
      });
    } else if (bounds.period === 'month') {
      chartKind = 'line';
      const anchorDt = parseDateKey(bounds.startKey);
      const y = anchorDt.getFullYear();
      const m0 = anchorDt.getMonth();
      const daysInMo = getDaysInMonth(y, m0);
      const prefix = `${y}-${pad2(m0 + 1)}`;

      const prevDt = bounds.prevBounds ? parseDateKey(bounds.prevBounds.startKey) : null;
      const prevY = prevDt ? prevDt.getFullYear() : y;
      const prevM0 = prevDt ? prevDt.getMonth() : m0;
      const daysInPrevMo = getDaysInMonth(prevY, prevM0);
      const prevPrefix = `${prevY}-${pad2(prevM0 + 1)}`;

      for (let d = 1; d <= daysInMo; d += 1) {
        const dk = `${prefix}-${pad2(d)}`;
        const curVal = dk <= bounds.evalEndKey ? maps.measureAvgByDate.get(dk) ?? null : null;
        let prevVal: number | null = null;
        if (hasPrevData && bounds.prevBounds && d <= daysInPrevMo) {
          const pdk = `${prevPrefix}-${pad2(d)}`;
          if (pdk <= bounds.prevBounds.evalEndKey) {
            prevVal = maps.measureAvgByDate.get(pdk) ?? null;
          }
        }
        chartPoints.push({
          key: dk,
          label: String(d),
          tooltipLabel: formatDateDMY(dk),
          current: curVal,
          previous: prevVal,
        });
      }
    } else if (bounds.period === 'year') {
      chartKind = 'line';
      const y = parseDateKey(bounds.startKey).getFullYear();
      const prevY = y - 1;
      for (let m0 = 0; m0 < 12; m0 += 1) {
        const moPrefix = `${y}-${pad2(m0 + 1)}`;
        const curVal = getMonthAvg(y, m0, bounds.evalEndKey);
        const prevVal =
          hasPrevData && bounds.prevBounds ? getMonthAvg(prevY, m0, bounds.prevBounds.evalEndKey) : null;
        const shortMo = lang === 'vi' ? `T${m0 + 1}` : EN_SHORT_MONTHS[m0];
        chartPoints.push({
          key: moPrefix,
          label: shortMo,
          tooltipLabel: formatMonthYear(y, m0, lang),
          current: curVal,
          previous: prevVal,
        });
      }
    } else if (bounds.period === 'all') {
      chartKind = 'line';
      const monthBuckets = getAllHistoryMonthBuckets(allStartKey, todayKey);
      if (monthBuckets.length > 24) {
        const byYear = new Map<number, { sum: number; count: number }>();
        for (const b of monthBuckets) {
          const prefix = `${b.year}-${pad2(b.month0 + 1)}`;
          const daysInMo = getDaysInMonth(b.year, b.month0);
          for (let d = 1; d <= daysInMo; d += 1) {
            const dk = `${prefix}-${pad2(d)}`;
            if (dk > todayKey) break;
            const arr = maps.measureEntriesByDate.get(dk);
            if (arr) {
              const rec = byYear.get(b.year) || { sum: 0, count: 0 };
              for (const v of arr) {
                rec.sum += v;
                rec.count += 1;
              }
              byYear.set(b.year, rec);
            }
          }
        }
        for (const [yr, rec] of byYear.entries()) {
          chartPoints.push({
            key: String(yr),
            label: String(yr),
            tooltipLabel: String(yr),
            current: rec.count > 0 ? rec.sum / rec.count : null,
            previous: null,
          });
        }
      } else {
        for (const b of monthBuckets) {
          const prefix = `${b.year}-${pad2(b.month0 + 1)}`;
          chartPoints.push({
            key: prefix,
            label: `${b.month0 + 1}/${String(b.year).slice(-2)}`,
            tooltipLabel: formatMonthYear(b.year, b.month0, lang),
            current: getMonthAvg(b.year, b.month0, todayKey),
            previous: null,
          });
        }
      }
    }

    const hasChartData =
      chartKind !== 'none' &&
      chartPoints.some((p) => p.current !== null);

    const kpis: StatsKpiItem[] = [
      {
        id: 'avg',
        label: translate(lang, 'statsAvgLabel'),
        value:
          cur.avg !== null
            ? isMood
              ? `${Math.round(cur.avg)} ${measureUnit}`
              : `${formatStatNumber(cur.avg)} ${measureUnit}`
            : '—',
        subtext:
          isMood && cur.avg !== null
            ? `${getMoodBandLabel(cur.avg, lang)} · ${cur.count} ${timesWord}`
            : `${cur.count} ${timesWord}`,
      },
      {
        id: 'latest',
        label: translate(lang, 'statsLatestTitle'),
        value: cur.latest
          ? isMood
            ? `${Math.round(cur.latest.value)} ${measureUnit}`
            : `${formatStatNumber(cur.latest.value)} ${measureUnit}`
          : '—',
        subtext: cur.latest
          ? isMood
            ? `${getMoodBandLabel(cur.latest.value, lang)} · ${formatDayMonth(cur.latest.dateKey)}`
            : formatDayMonth(cur.latest.dateKey)
          : translate(lang, 'statsNoDataYet'),
      },
      {
        id: 'high-low',
        label: translate(lang, 'statsHighLowTitle'),
        value:
          cur.max !== null && cur.min !== null
            ? isMood
              ? `${Math.round(cur.max)} / ${Math.round(cur.min)}`
              : `${formatStatNumber(cur.max)} / ${formatStatNumber(cur.min)}`
            : '—',
        subtext: measureUnit,
      },
    ];

    if (habit.type === 'weight') {
      const changeVal =
        cur.count >= 2 && cur.latest && cur.first !== null ? cur.latest.value - cur.first : null;
      kpis.push({
        id: 'period-change',
        label: translate(lang, 'statsPeriodChangeTitle'),
        value: changeVal !== null ? `${formatSignedStatNumber(changeVal)} kg` : '—',
        sentiment: 'neutral', // Weight change is ALWAYS neutral (muted), never green/red
      });
    }

    const headlineNum = isMood && cur.avg !== null ? Math.round(cur.avg) : cur.avg;

    return {
      group,
      goodness,
      period: bounds.period,
      bounds,
      headlineValue:
        headlineNum !== null
          ? isMood
            ? String(headlineNum)
            : formatStatNumber(headlineNum)
          : '—',
      headlineUnit: headlineNum !== null ? measureUnit : undefined,
      headlineNumeric: headlineNum,
      comparison,
      dayReferenceText,
      chartKind,
      hasChartData,
      chartPoints,
      xAxisTicks: pickXAxisTicks(chartPoints),
      yAxisDomain: isMood ? [0, 100] : computeWeightYDomain(chartPoints),
      yAxisTicks: isMood ? [0, 20, 40, 60, 80, 100] : undefined,
      goalLineValue: null,
      unitSuffix: measureUnit,
      kpis,
      records,
    };
  }

  // === GROUP 4: QUIT (Từ bỏ) ===
  const countResetsInRange = (start: string, end: string): number => {
    if (!start || !end || start > end) return 0;
    let sum = 0;
    for (const [dk, cnt] of maps.resetsByDate.entries()) {
      if (dk >= start && dk <= end) sum += cnt;
    }
    return sum;
  };

  const resetsInPeriod = countResetsInRange(bounds.startKey, bounds.evalEndKey);
  const quitEarliestStartKey = (() => {
    let minK = '';
    if (habit.quitStartedAt) minK = formatDateKey(new Date(habit.quitStartedAt));
    for (const e of maps.resolvedEntries) {
      if (e.dateKey && (!minK || e.dateKey < minK)) minK = e.dateKey;
      if (e.previousQuitStart) {
        const pk = formatDateKey(new Date(e.previousQuitStart));
        if (pk && (!minK || pk < minK)) minK = pk;
      }
    }
    return minK;
  })();

  const hasPrevData = Boolean(
    bounds.prevBounds &&
      quitEarliestStartKey &&
      quitEarliestStartKey <= bounds.prevBounds.evalEndKey &&
      bounds.prevBounds.startKey <= bounds.prevBounds.evalEndKey,
  );
  const prevResets =
    bounds.prevBounds && hasPrevData
      ? countResetsInRange(bounds.prevBounds.startKey, bounds.prevBounds.evalEndKey)
      : null;

  const comparison = buildComparison(
    bounds,
    resetsInPeriod,
    prevResets,
    hasPrevData,
    timesWord,
    goodness,
    lang,
    0,
  );

  const prevDayResets = maps.resetsByDate.get(addDays(bounds.startKey, -1)) || 0;
  const dayReferenceText =
    bounds.period === 'day'
      ? translate(lang, bounds.startKey === todayKey ? 'statsYesterdayRef' : 'statsPrevDayRef', {
          val: `${prevDayResets} ${timesWord}`,
        })
      : null;

  const chartPoints: StatsChartPoint[] = [];
  let chartKind: ChartVisualKind = 'none';

  if (bounds.period === 'month') {
    chartKind = 'bar';
    const anchorDt = parseDateKey(bounds.startKey);
    const y = anchorDt.getFullYear();
    const m0 = anchorDt.getMonth();
    const daysInMo = getDaysInMonth(y, m0);
    const numWeeks = Math.ceil(daysInMo / 7);
    const prefix = `${y}-${pad2(m0 + 1)}`;

    const prevDt = bounds.prevBounds ? parseDateKey(bounds.prevBounds.startKey) : null;
    const prevY = prevDt ? prevDt.getFullYear() : y;
    const prevM0 = prevDt ? prevDt.getMonth() : m0;
    const daysInPrevMo = getDaysInMonth(prevY, prevM0);
    const prevPrefix = `${prevY}-${pad2(prevM0 + 1)}`;

    for (let w = 0; w < numWeeks; w += 1) {
      const dStart = w * 7 + 1;
      const dEnd = Math.min(daysInMo, (w + 1) * 7);
      let curSum = 0;
      let hasCur = false;
      for (let d = dStart; d <= dEnd; d += 1) {
        const dk = `${prefix}-${pad2(d)}`;
        if (dk <= bounds.evalEndKey) {
          hasCur = true;
          curSum += maps.resetsByDate.get(dk) || 0;
        }
      }
      let prevSum: number | null = null;
      if (hasPrevData && bounds.prevBounds && hasCur) {
        const prevEndDay = Math.min(dEnd, daysInPrevMo);
        let pSum = 0;
        let hasPrevBucket = false;
        for (let d = dStart; d <= prevEndDay; d += 1) {
          const pdk = `${prevPrefix}-${pad2(d)}`;
          if (pdk <= bounds.prevBounds.evalEndKey) {
            hasPrevBucket = true;
            pSum += maps.resetsByDate.get(pdk) || 0;
          }
        }
        if (hasPrevBucket) prevSum = pSum;
      }
      chartPoints.push({
        key: `w${w + 1}`,
        label: `T${w + 1}`,
        tooltipLabel: `${translate(lang, 'statsWeekNum', { n: w + 1 })} (${dStart}–${dEnd})`,
        current: hasCur ? curSum : null,
        previous: prevSum,
      });
    }
  } else if (bounds.period === 'year') {
    chartKind = 'bar';
    const y = parseDateKey(bounds.startKey).getFullYear();
    const prevY = y - 1;
    for (let m0 = 0; m0 < 12; m0 += 1) {
      const moPrefix = `${y}-${pad2(m0 + 1)}`;
      const daysInMo = getDaysInMonth(y, m0);
      let curSum = 0;
      let hasCur = false;
      for (let d = 1; d <= daysInMo; d += 1) {
        const dk = `${moPrefix}-${pad2(d)}`;
        if (dk <= bounds.evalEndKey) {
          hasCur = true;
          curSum += maps.resetsByDate.get(dk) || 0;
        }
      }
      let prevSum: number | null = null;
      if (hasPrevData && bounds.prevBounds && hasCur) {
        const prevMoPrefix = `${prevY}-${pad2(m0 + 1)}`;
        const prevDays = getDaysInMonth(prevY, m0);
        let pSum = 0;
        let hasPrevBucket = false;
        for (let d = 1; d <= prevDays; d += 1) {
          const pdk = `${prevMoPrefix}-${pad2(d)}`;
          if (pdk <= bounds.prevBounds.evalEndKey) {
            hasPrevBucket = true;
            pSum += maps.resetsByDate.get(pdk) || 0;
          }
        }
        if (hasPrevBucket) prevSum = pSum;
      }
      const shortMo = lang === 'vi' ? `T${m0 + 1}` : EN_SHORT_MONTHS[m0];
      chartPoints.push({
        key: moPrefix,
        label: shortMo,
        tooltipLabel: formatMonthYear(y, m0, lang),
        current: hasCur ? curSum : null,
        previous: prevSum,
      });
    }
  } else if (bounds.period === 'all') {
    chartKind = 'bar';
    const monthBuckets = getAllHistoryMonthBuckets(allStartKey, todayKey);
    if (monthBuckets.length > 24) {
      const byYear = new Map<number, number>();
      for (const b of monthBuckets) {
        const prefix = `${b.year}-${pad2(b.month0 + 1)}`;
        const daysInMo = getDaysInMonth(b.year, b.month0);
        let s = 0;
        for (let d = 1; d <= daysInMo; d += 1) {
          const dk = `${prefix}-${pad2(d)}`;
          if (dk > todayKey) break;
          s += maps.resetsByDate.get(dk) || 0;
        }
        byYear.set(b.year, (byYear.get(b.year) || 0) + s);
      }
      for (const [yr, s] of byYear.entries()) {
        chartPoints.push({
          key: String(yr),
          label: String(yr),
          tooltipLabel: String(yr),
          current: s,
          previous: null,
        });
      }
    } else {
      for (const b of monthBuckets) {
        const prefix = `${b.year}-${pad2(b.month0 + 1)}`;
        const daysInMo = getDaysInMonth(b.year, b.month0);
        let s = 0;
        for (let d = 1; d <= daysInMo; d += 1) {
          const dk = `${prefix}-${pad2(d)}`;
          if (dk > todayKey) break;
          s += maps.resetsByDate.get(dk) || 0;
        }
        chartPoints.push({
          key: prefix,
          label: `${b.month0 + 1}/${String(b.year).slice(-2)}`,
          tooltipLabel: formatMonthYear(b.year, b.month0, lang),
          current: s,
          previous: null,
        });
      }
    }
  }

  const hasQuitStartedByEnd = Boolean(
    quitEarliestStartKey && quitEarliestStartKey <= bounds.evalEndKey,
  );
  const hasChartData =
    chartKind !== 'none' &&
    (hasQuitStartedByEnd || maps.resolvedEntries.some((e) => e.kind === 'reset'));

  const currentQuitMs = getQuitElapsedMs(habit, nowMs);
  const currentStreakLabel =
    records.currentStreak >= 1
      ? `${records.currentStreak} ${daysWord}`
      : habit.quitStartedAt
        ? formatElapsedCompact(currentQuitMs)
        : `0 ${daysWord}`;

  const kpis: StatsKpiItem[] = [
    {
      id: 'quit-current',
      label: translate(lang, 'statsCurrentStreakTitle'),
      value: currentStreakLabel,
      ariaLabel:
        records.currentStreak < 1 && habit.quitStartedAt
          ? formatElapsedAriaLabel(currentQuitMs, lang)
          : undefined,
    },
    {
      id: 'quit-best',
      label: translate(lang, 'statsLongestStreak'),
      value: `${records.longestStreak} ${daysWord}`,
    },
    {
      id: 'quit-resets',
      label: translate(lang, 'statsResetsTitle'),
      value: `${resetsInPeriod} ${timesWord}`,
    },
  ];

  return {
    group,
    goodness,
    period: bounds.period,
    bounds,
    headlineValue: String(resetsInPeriod),
    headlineUnit: timesWord,
    headlineNumeric: resetsInPeriod,
    comparison,
    dayReferenceText,
    chartKind,
    hasChartData,
    chartPoints,
    xAxisTicks: pickXAxisTicks(chartPoints),
    goalLineValue: null,
    unitSuffix: timesWord,
    kpis,
    records,
  };
}

/**
 * Portfolio-level overview statistics across all active non-task habits
 * (archived habits are strictly excluded).
 */
export function computeOverviewPeriodStats(
  habits: Habit[],
  entries: HabitEntry[],
  options: ComputeStatsOptions,
): OverviewPeriodStats {
  const dayRolloverHour = options.dayRolloverHour ?? 0;
  const nowMs = options.nowMs ?? Date.now();
  const todayKey = options.todayKey ?? getEffectiveDateKey(new Date(nowMs), dayRolloverHour);
  const lang = options.lang;

  const activeHabits = getActiveHabits(habits, 'habits');
  const mapsByHabit = new Map<string, ResolvedHabitMaps>();
  let allStartKey = todayKey;
  for (const h of activeHabits) {
    const m = buildResolvedHabitMaps(h, entries, todayKey, dayRolloverHour);
    mapsByHabit.set(h.id, m);
    if (m.earliestKey < allStartKey) allStartKey = m.earliestKey;
  }

  const bounds = computePeriodBounds(options.period, options.anchorKey, todayKey, lang, allStartKey);

  const isHabitCompletedOnDate = (h: Habit, dk: string): boolean => {
    const m = mapsByHabit.get(h.id);
    if (!m) return false;
    if (h.type === 'quit') {
      const startK = h.quitStartedAt ? formatDateKey(new Date(h.quitStartedAt)) : '';
      let earliest = startK;
      for (const e of m.resolvedEntries) {
        if (e.dateKey && (!earliest || e.dateKey < earliest)) earliest = e.dateKey;
      }
      if (!earliest || dk < earliest || dk > todayKey) return false;
      return !m.resetDates.has(dk);
    }
    if (h.type === 'mood' || h.type === 'weight') {
      return m.measureAvgByDate.has(dk);
    }
    if (normalizeHabitGoalType(h.goalType) === 'negative') {
      if (dk > todayKey || (dk < m.earliestKey && !m.totalsByDate.has(dk))) {
        return false;
      }
    }
    return isHabitGoalSatisfied(h, m.totalsByDate.get(dk) || 0);
  };

  const computeRangeCompletionPct = (start: string, end: string): { pct: number; hits: number; total: number } => {
    if (activeHabits.length === 0 || !start || !end || start > end) {
      return { pct: 0, hits: 0, total: 0 };
    }
    const keys = enumerateDateKeys(start, end);
    let hits = 0;
    const total = activeHabits.length * keys.length;
    for (const dk of keys) {
      for (const h of activeHabits) {
        if (isHabitCompletedOnDate(h, dk)) hits += 1;
      }
    }
    return {
      pct: total > 0 ? Math.round((hits / total) * 100) : 0,
      hits,
      total,
    };
  };

  const curSummary = computeRangeCompletionPct(bounds.startKey, bounds.evalEndKey);
  const hasPrevData = Boolean(
    bounds.prevBounds &&
      activeHabits.some((h) => {
        const m = mapsByHabit.get(h.id);
        return m ? m.resolvedEntries.some((e) => e.dateKey <= bounds.prevBounds!.evalEndKey) : false;
      }),
  );
  const prevSummary =
    bounds.prevBounds && hasPrevData
      ? computeRangeCompletionPct(bounds.prevBounds.startKey, bounds.prevBounds.evalEndKey)
      : null;

  const comparison = buildComparison(
    bounds,
    curSummary.pct,
    prevSummary ? prevSummary.pct : null,
    hasPrevData,
    '%',
    'higher',
    lang,
    0,
  );

  const prevDayKey = addDays(bounds.startKey, -1);
  const prevDaySummary = computeRangeCompletionPct(prevDayKey, prevDayKey);
  const dayReferenceText =
    bounds.period === 'day'
      ? translate(lang, bounds.startKey === todayKey ? 'statsYesterdayRef' : 'statsPrevDayRef', {
          val: `${prevDaySummary.pct}%`,
        })
      : null;

  const chartPoints: StatsChartPoint[] = [];
  let chartKind: ChartVisualKind = 'none';

  if (bounds.period === 'week') {
    chartKind = 'line';
    const weekDays = getMondayWeekDays(bounds.startKey, lang);
    const prevWeekStart = bounds.prevBounds?.startKey;
    weekDays.forEach((wd, idx) => {
      const curPct =
        wd.dateKey <= bounds.evalEndKey
          ? computeRangeCompletionPct(wd.dateKey, wd.dateKey).pct
          : null;
      let prevPct: number | null = null;
      if (hasPrevData && prevWeekStart && bounds.prevBounds) {
        const pdk = addDays(prevWeekStart, idx);
        if (pdk <= bounds.prevBounds.evalEndKey) {
          prevPct = computeRangeCompletionPct(pdk, pdk).pct;
        }
      }
      chartPoints.push({
        key: wd.dateKey,
        label: wd.shortTop,
        tooltipLabel: `${wd.shortTop} ${formatDateDMY(wd.dateKey)}`,
        current: curPct,
        previous: prevPct,
      });
    });
  } else if (bounds.period === 'month') {
    chartKind = 'line';
    const anchorDt = parseDateKey(bounds.startKey);
    const y = anchorDt.getFullYear();
    const m0 = anchorDt.getMonth();
    const daysInMo = getDaysInMonth(y, m0);
    const prefix = `${y}-${pad2(m0 + 1)}`;

    const prevDt = bounds.prevBounds ? parseDateKey(bounds.prevBounds.startKey) : null;
    const prevY = prevDt ? prevDt.getFullYear() : y;
    const prevM0 = prevDt ? prevDt.getMonth() : m0;
    const daysInPrevMo = getDaysInMonth(prevY, prevM0);
    const prevPrefix = `${prevY}-${pad2(prevM0 + 1)}`;

    for (let d = 1; d <= daysInMo; d += 1) {
      const dk = `${prefix}-${pad2(d)}`;
      const curPct =
        dk <= bounds.evalEndKey ? computeRangeCompletionPct(dk, dk).pct : null;
      let prevPct: number | null = null;
      if (hasPrevData && bounds.prevBounds && d <= daysInPrevMo) {
        const pdk = `${prevPrefix}-${pad2(d)}`;
        if (pdk <= bounds.prevBounds.evalEndKey) {
          prevPct = computeRangeCompletionPct(pdk, pdk).pct;
        }
      }
      chartPoints.push({
        key: dk,
        label: String(d),
        tooltipLabel: formatDateDMY(dk),
        current: curPct,
        previous: prevPct,
      });
    }
  } else if (bounds.period === 'year') {
    chartKind = 'line';
    const y = parseDateKey(bounds.startKey).getFullYear();
    const prevY = y - 1;
    for (let m0 = 0; m0 < 12; m0 += 1) {
      const moStart = `${y}-${pad2(m0 + 1)}-01`;
      const moEnd = `${y}-${pad2(m0 + 1)}-${pad2(getDaysInMonth(y, m0))}`;
      const cappedEnd = moEnd <= bounds.evalEndKey ? moEnd : bounds.evalEndKey;
      const curVal =
        moStart <= bounds.evalEndKey
          ? computeRangeCompletionPct(moStart, cappedEnd).pct
          : null;

      let prevVal: number | null = null;
      if (hasPrevData && bounds.prevBounds && moStart <= bounds.evalEndKey) {
        const pStart = `${prevY}-${pad2(m0 + 1)}-01`;
        const pEndFull = `${prevY}-${pad2(m0 + 1)}-${pad2(getDaysInMonth(prevY, m0))}`;
        const pEnd = pEndFull <= bounds.prevBounds.evalEndKey ? pEndFull : bounds.prevBounds.evalEndKey;
        if (pStart <= pEnd) {
          prevVal = computeRangeCompletionPct(pStart, pEnd).pct;
        }
      }
      const shortMo = lang === 'vi' ? `T${m0 + 1}` : EN_SHORT_MONTHS[m0];
      chartPoints.push({
        key: `${y}-${pad2(m0 + 1)}`,
        label: shortMo,
        tooltipLabel: formatMonthYear(y, m0, lang),
        current: curVal,
        previous: prevVal,
      });
    }
  } else if (bounds.period === 'all') {
    chartKind = 'line';
    const monthBuckets = getAllHistoryMonthBuckets(allStartKey, todayKey);
    if (monthBuckets.length > 24) {
      const years = Array.from(new Set(monthBuckets.map((b) => b.year)));
      for (const yr of years) {
        const s = `${yr}-01-01`;
        const e = `${yr}-12-31` <= todayKey ? `${yr}-12-31` : todayKey;
        chartPoints.push({
          key: String(yr),
          label: String(yr),
          tooltipLabel: String(yr),
          current: computeRangeCompletionPct(s, e).pct,
          previous: null,
        });
      }
    } else {
      for (const b of monthBuckets) {
        const prefix = `${b.year}-${pad2(b.month0 + 1)}`;
        const s = `${prefix}-01`;
        const fullE = `${prefix}-${pad2(getDaysInMonth(b.year, b.month0))}`;
        const e = fullE <= todayKey ? fullE : todayKey;
        chartPoints.push({
          key: prefix,
          label: `${b.month0 + 1}/${String(b.year).slice(-2)}`,
          tooltipLabel: formatMonthYear(b.year, b.month0, lang),
          current: computeRangeCompletionPct(s, e).pct,
          previous: null,
        });
      }
    }
  }

  const hasChartData =
    chartKind !== 'none' &&
    activeHabits.length > 0 &&
    Array.from(mapsByHabit.values()).some((m) => m.resolvedEntries.length > 0);

  let topCurrentStreak = 0;
  let topBestStreak = 0;
  let totalFocusHours = 0;

  const habitRows: OverviewHabitRow[] = activeHabits.map((h) => {
    const m = mapsByHabit.get(h.id)!;
    const grp = classifyHabitStatGroup(h);
    const { currentStreak, bestStreak } = calculateHabitStreaks(
      h,
      m.totalsByDate,
      todayKey,
      nowMs,
      m.skipByDate,
      m.resolvedEntries,
    );
    if (currentStreak > topCurrentStreak) topCurrentStreak = currentStreak;
    if (bestStreak > topBestStreak) topBestStreak = bestStreak;

    if (h.type === 'timer') {
      const keys = enumerateDateKeys(bounds.startKey, bounds.evalEndKey);
      let rawSum = 0;
      for (const dk of keys) rawSum += m.totalsByDate.get(dk) || 0;
      totalFocusHours += isHoursUnit(h.unit) ? rawSum : rawSum / 60;
    }

    const keys = enumerateDateKeys(bounds.startKey, bounds.evalEndKey);
    const hitDays = keys.filter((dk) => isHabitCompletedOnDate(h, dk)).length;
    const ratePct = keys.length > 0 ? Math.round((hitDays / keys.length) * 100) : 0;

    return {
      habit: h,
      group: grp,
      ratePct,
      currentStreak,
      bestStreak,
      summaryText:
        h.type === 'mood' || h.type === 'weight'
          ? `${hitDays} ${translate(lang, 'statsTimesUnitShort')}`
          : translate(lang, 'statsHabitLine', {
              curr: currentStreak,
              best: bestStreak,
            }),
    };
  });

  const daysWord = translate(lang, 'statsDaysUnitShort');
  const kpis: StatsKpiItem[] = [
    {
      id: 'overview-rate',
      label: translate(lang, 'statsCompletionRateTitle'),
      value: `${curSummary.pct}%`,
      subtext: `${curSummary.hits}/${curSummary.total}`,
    },
    {
      id: 'overview-streak',
      label: translate(lang, 'statsTopStreak'),
      value: `${topCurrentStreak} ${daysWord}`,
      subtext: `${translate(lang, 'statsBestEver')}: ${topBestStreak} ${daysWord}`,
    },
    {
      id: 'overview-focus',
      label: translate(lang, 'statsTotalTimer'),
      value: `${formatStatNumber(totalFocusHours, 1)}h`,
      subtext: bounds.label,
    },
  ];

  return {
    period: bounds.period,
    bounds,
    headlineValue: `${curSummary.pct}%`,
    headlinePct: curSummary.pct,
    comparison,
    dayReferenceText,
    chartKind,
    hasChartData,
    chartPoints,
    xAxisTicks: pickXAxisTicks(chartPoints),
    kpis,
    habitRows,
  };
}

export { isTargetHabit, normalizeHabitGoalType };
