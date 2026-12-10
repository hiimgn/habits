import {
  formatDateDMY,
  formatMonthYear,
  getHabitPeriodTotal,
  getMondayWeekDays,
  parseDateKey,
  resolveEntryEffectiveDateKey,
  resolveEntryTimestampIso,
} from './date';
import { displayHabitUnit, type Lang } from './i18n';
import {
  calculateJournalStreaks,
  countWords,
  getFreeNotes,
  getJournalDayTotals,
  isWordUnit,
} from './journalNotes';
import { diffDaysInclusive, getDaysInMonth } from './stats/periods';
import type { StatsChartPoint } from './stats/types';
import {
  formatMeasureNumber,
  getMeasurePeriodWindow,
  type MeasurePeriod,
  type MeasurePeriodWindow,
} from './weightStats';
import type { Habit, HabitEntry } from '../types/habit';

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

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getAllHistoryMonthBuckets(startKey: string, endKey: string): Array<{ year: number; month0: number }> {
  if (!startKey || !endKey || startKey > endKey) return [];
  const startDt = parseDateKey(startKey);
  const endDt = parseDateKey(endKey);
  const out: Array<{ year: number; month0: number }> = [];
  let y = startDt.getFullYear();
  let m0 = startDt.getMonth();
  const endY = endDt.getFullYear();
  const endM0 = endDt.getMonth();
  for (let guard = 0; guard < 240 && (y < endY || (y === endY && m0 <= endM0)); guard += 1) {
    out.push({ year: y, month0: m0 });
    m0 += 1;
    if (m0 >= 12) {
      m0 = 0;
      y += 1;
    }
  }
  return out;
}

export interface JournalStatsResult {
  window: MeasurePeriodWindow;
  hasAnyNotes: boolean;
  hasPeriodData: boolean;
  useWords: boolean;
  unitLabel: string;
  todayProgressValue: number;
  todayTarget: number;
  todayProgressPct: number;
  periodTotal: number;
  formattedTotal: string;
  dailyAvg: number | null;
  formattedDailyAvg: string;
  writingDaysCount: number;
  currentStreak: number;
  bestStreak: number;
  streakUnitLabel: string;
  chartPoints: StatsChartPoint[];
  xAxisTicks: string[];
  goalLineValue: number | null;
  yAxisDomain?: [number, number];
}

export interface ComputeJournalStatsInput {
  habit: Habit;
  entries: readonly HabitEntry[];
  period: MeasurePeriod;
  anchorDateKey: string;
  todayKey: string;
  dayRolloverHour?: number;
  lang?: Lang;
  nowMs?: number;
}

function getStreakUnit(goalPeriod: Habit['goalPeriod'], lang: Lang): string {
  if (lang === 'vi') {
    switch (goalPeriod) {
      case 'week':
        return 'tuần';
      case 'month':
        return 'tháng';
      case 'year':
        return 'năm';
      case 'custom':
        return 'chu kỳ';
      default:
        return 'ngày';
    }
  }
  switch (goalPeriod) {
    case 'week':
      return 'wk';
    case 'month':
      return 'mo';
    case 'year':
      return 'yr';
    case 'custom':
      return 'pd';
    default:
      return 'd';
  }
}

export function computeJournalStats({
  habit,
  entries,
  period,
  anchorDateKey,
  todayKey,
  dayRolloverHour = 0,
  lang = 'vi',
  nowMs = Date.now(),
}: ComputeJournalStatsInput): JournalStatsResult {
  const useWords = isWordUnit(habit.unit);
  const freeNotes = getFreeNotes(entries);
  const totalsByDate = getJournalDayTotals(entries, habit, dayRolloverHour);
  const unitLabel = displayHabitUnit(habit.unit, habit.unitPlural, habit.target, lang);

  let earliestKey: string | undefined;
  let latestKey: string | undefined;
  for (const dk of totalsByDate.keys()) {
    if (!earliestKey || dk < earliestKey) earliestKey = dk;
    if (!latestKey || dk > latestKey) latestKey = dk;
  }

  const window = getMeasurePeriodWindow(
    period,
    anchorDateKey,
    todayKey,
    lang,
    earliestKey,
    latestKey,
  );

  let periodTotal = 0;
  let writingDaysCount = 0;
  for (const [dk, val] of totalsByDate.entries()) {
    if (period === 'all' || (dk >= window.startKey && dk <= window.endKey)) {
      if (val > 0) {
        periodTotal += val;
        writingDaysCount += 1;
      }
    }
  }

  const hasAnyNotes = freeNotes.length > 0;
  const hasPeriodData = writingDaysCount > 0;

  let elapsedDays = 0;
  if (period === 'all') {
    if (hasPeriodData && earliestKey) {
      const start = earliestKey <= todayKey ? earliestKey : todayKey;
      elapsedDays = diffDaysInclusive(start, todayKey);
    }
  } else if (window.startKey <= todayKey) {
    const evalEnd = window.endKey < todayKey ? window.endKey : todayKey;
    elapsedDays = diffDaysInclusive(window.startKey, evalEnd);
  }

  const dailyAvg = hasPeriodData && elapsedDays > 0 ? periodTotal / elapsedDays : null;

  const todayTarget = habit.target > 0 ? habit.target : 1;
  const todayProgressValue = getHabitPeriodTotal(habit, totalsByDate, todayKey);
  const todayProgressPct = Math.min(
    100,
    Math.max(0, Math.round((todayProgressValue / todayTarget) * 1000) / 10),
  );

  const { currentStreak, bestStreak } = calculateJournalStreaks(
    habit,
    entries,
    todayKey,
    dayRolloverHour,
    nowMs,
  );

  const chartPoints: StatsChartPoint[] = [];
  const xAxisTicks: string[] = [];
  let goalLineValue: number | null = null;
  const habitGoalPeriod = habit.goalPeriod || 'day';

  if (period === 'day') {
    const hourlyBuckets = new Array<number>(24).fill(0);
    for (const note of freeNotes) {
      const dk = resolveEntryEffectiveDateKey(note, dayRolloverHour);
      if (dk !== window.startKey) continue;
      let hr = 12;
      if (note.hasTime !== false) {
        const dt = new Date(resolveEntryTimestampIso(note));
        if (!Number.isNaN(dt.getTime())) {
          hr = dt.getHours();
        }
      }
      hourlyBuckets[hr] += useWords ? countWords(note.note) : 1;
    }

    const tickHours = new Set([0, 6, 12, 18, 23]);
    for (let h = 0; h < 24; h += 1) {
      const lbl = `${h}h`;
      chartPoints.push({
        key: `${window.startKey}-${pad2(h)}`,
        label: lbl,
        tooltipLabel: `${formatDateDMY(window.startKey)} · ${pad2(h)}:00`,
        current: hourlyBuckets[h],
        previous: null,
      });
      if (tickHours.has(h)) {
        xAxisTicks.push(lbl);
      }
    }
  } else if (period === 'week') {
    if (habitGoalPeriod === 'day' && habit.target > 0) {
      goalLineValue = habit.target;
    }
    const weekDays = getMondayWeekDays(window.startKey, lang);
    for (const wd of weekDays) {
      const val = wd.dateKey <= todayKey ? totalsByDate.get(wd.dateKey) || 0 : null;
      chartPoints.push({
        key: wd.dateKey,
        label: wd.shortTop,
        tooltipLabel: `${wd.shortTop} ${formatDateDMY(wd.dateKey)}`,
        current: val,
        previous: null,
      });
      xAxisTicks.push(wd.shortTop);
    }
  } else if (period === 'month') {
    if (habitGoalPeriod === 'day' && habit.target > 0) {
      goalLineValue = habit.target;
    }
    const dt = parseDateKey(window.startKey);
    const y = dt.getFullYear();
    const m0 = dt.getMonth();
    const days = getDaysInMonth(y, m0);
    const prefix = `${y}-${pad2(m0 + 1)}`;
    const tickDays = new Set([1, 8, 15, 22, days]);
    for (let d = 1; d <= days; d += 1) {
      const dk = `${prefix}-${pad2(d)}`;
      const lbl = String(d);
      const val = dk <= todayKey ? totalsByDate.get(dk) || 0 : null;
      chartPoints.push({
        key: dk,
        label: lbl,
        tooltipLabel: formatDateDMY(dk),
        current: val,
        previous: null,
      });
      if (tickDays.has(d)) {
        xAxisTicks.push(lbl);
      }
    }
  } else if (period === 'year') {
    if (habitGoalPeriod === 'month' && habit.target > 0) {
      goalLineValue = habit.target;
    }
    const y = parseDateKey(window.startKey).getFullYear();
    const tickMonths = new Set([0, 2, 4, 6, 8, 10, 11]);
    for (let m0 = 0; m0 < 12; m0 += 1) {
      const prefix = `${y}-${pad2(m0 + 1)}`;
      const days = getDaysInMonth(y, m0);
      const firstDayKey = `${prefix}-01`;
      let sum = 0;
      const hasStarted = firstDayKey <= todayKey;
      if (hasStarted) {
        for (let d = 1; d <= days; d += 1) {
          const dk = `${prefix}-${pad2(d)}`;
          if (dk > todayKey) break;
          sum += totalsByDate.get(dk) || 0;
        }
      }
      const shortMo = lang === 'vi' ? `T${m0 + 1}` : EN_SHORT_MONTHS[m0];
      chartPoints.push({
        key: prefix,
        label: shortMo,
        tooltipLabel: formatMonthYear(y, m0, lang),
        current: hasStarted ? sum : null,
        previous: null,
      });
      if (tickMonths.has(m0)) {
        xAxisTicks.push(shortMo);
      }
    }
  } else if (hasPeriodData && earliestKey) {
    const startKey = earliestKey <= todayKey ? earliestKey : todayKey;
    const monthBuckets = getAllHistoryMonthBuckets(startKey, todayKey);
    if (monthBuckets.length > 24) {
      const byYear = new Map<number, number>();
      for (const b of monthBuckets) {
        const prefix = `${b.year}-${pad2(b.month0 + 1)}`;
        const days = getDaysInMonth(b.year, b.month0);
        let sum = 0;
        for (let d = 1; d <= days; d += 1) {
          const dk = `${prefix}-${pad2(d)}`;
          if (dk > todayKey) break;
          sum += totalsByDate.get(dk) || 0;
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
        const days = getDaysInMonth(b.year, b.month0);
        let sum = 0;
        for (let d = 1; d <= days; d += 1) {
          const dk = `${prefix}-${pad2(d)}`;
          if (dk > todayKey) break;
          sum += totalsByDate.get(dk) || 0;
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
    if (chartPoints.length <= 6) {
      for (const p of chartPoints) xAxisTicks.push(p.label);
    } else {
      xAxisTicks.push(
        chartPoints[0].label,
        chartPoints[Math.floor(chartPoints.length / 2)].label,
        chartPoints[chartPoints.length - 1].label,
      );
    }
  }

  let yAxisDomain: [number, number] | undefined;
  if (goalLineValue !== null && goalLineValue > 0 && chartPoints.length > 0) {
    let maxBar = 0;
    for (const p of chartPoints) {
      if (p.current !== null && p.current > maxBar) maxBar = p.current;
    }
    const top = Math.max(goalLineValue, maxBar);
    yAxisDomain = [0, Math.ceil(top * 1.1)];
  }

  const formattedTotal = `${formatMeasureNumber(periodTotal, lang, 0)} ${unitLabel}`;
  const formattedDailyAvg =
    dailyAvg !== null
      ? `${formatMeasureNumber(dailyAvg, lang, 1)} ${unitLabel}`
      : '—';

  return {
    window,
    hasAnyNotes,
    hasPeriodData,
    useWords,
    unitLabel,
    todayProgressValue,
    todayTarget,
    todayProgressPct,
    periodTotal,
    formattedTotal,
    dailyAvg,
    formattedDailyAvg,
    writingDaysCount,
    currentStreak,
    bestStreak,
    streakUnitLabel: getStreakUnit(habit.goalPeriod, lang),
    chartPoints,
    xAxisTicks,
    goalLineValue,
    yAxisDomain,
  };
}
