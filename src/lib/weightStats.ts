import {
  addDays,
  formatDateDMY,
  formatDateKey,
  formatFullMonthYear,
  getMondayKey,
  getMondayWeekDays,
  parseDateKey,
  resolveEntryTimestampIso,
} from '@/lib/date';
import type { Lang } from '@/lib/i18n';
import { formatWeightRecordDateParts, roundWeightKg } from '@/lib/measureRecords';
import { getDaysInMonth, resolveEntryEffectiveDateKey } from '@/lib/stats/periods';
import type { HabitEntry } from '@/types/habit';

export type MeasurePeriod = 'all' | 'year' | 'month' | 'week' | 'day';
export type DeltaSentiment = 'good' | 'bad' | 'neutral';
export type WeightGoalDirection = 'lose' | 'gain' | 'maintain' | null;

export const UNICODE_MINUS = '\u2212';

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

export interface MeasureChartPoint {
  key: string;
  label: string;
  tooltipLabel: string;
  value: number | null;
  entryId?: string;
}

export interface MeasurePeriodWindow {
  period: MeasurePeriod;
  startKey: string;
  endKey: string;
  label: string;
  isCurrentPeriod: boolean;
  canGoPrev: boolean;
  canGoNext: boolean;
}

export interface WeightCurrentSummary {
  value: number;
  formattedValue: string;
  formattedWithUnit: string;
  timestampIso: string;
  dateKey: string;
  dateTimeLabel: string;
}

export interface WeightGoalProgress {
  targetKg: number;
  formattedTarget: string;
  initialKg: number | null;
  direction: WeightGoalDirection;
  remainingKg: number | null;
  formattedRemaining: string;
  progressPct: number;
  isReached: boolean;
}

export interface WeightStatsResult {
  window: MeasurePeriodWindow;
  hasAnyRecords: boolean;
  hasPeriodData: boolean;
  periodRecordsCount: number;
  current: WeightCurrentSummary | null;
  avg: number | null;
  min: number | null;
  max: number | null;
  delta: number | null;
  deltaSentiment: DeltaSentiment;
  deltaText: string;
  formattedAvg: string;
  formattedMin: string;
  formattedMax: string;
  goalProgress: WeightGoalProgress | null;
  chartPoints: MeasureChartPoint[];
  xAxisTicks: string[];
}

export interface NormalizedMeasurePoint {
  entry: HabitEntry;
  value: number;
  timestampIso: string;
  timestampMs: number;
  effectiveDateKey: string;
  dateDMY: string;
  timeHM: string;
  dateTimeDMY: string;
}

/**
 * Format numeric weight value according to UI locale:
 * - up to `decimals` (default 1) decimal places
 * - drops trailing zero (e.g. 51.0 -> "51")
 * - uses comma in Vietnamese ("51,5") and dot in English ("51.5")
 * - uses real Unicode minus `−` for negative numbers
 */
export function formatMeasureNumber(
  value: number,
  lang: Lang = 'vi',
  decimals = 1,
): string {
  if (!Number.isFinite(value)) return '—';
  const factor = Math.pow(10, Math.max(0, Math.round(decimals)));
  const rounded = Math.round(value * factor) / factor;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  const negative = normalized < 0;
  const abs = Math.abs(normalized);
  const raw = Number.isInteger(abs) ? String(abs) : abs.toFixed(decimals).replace(/\.?0+$/, '');
  const localized = lang === 'vi' ? raw.replace('.', ',') : raw;
  return negative ? `${UNICODE_MINUS}${localized}` : localized;
}

export function formatWeightDisplay(
  value: number,
  lang: Lang = 'vi',
  unit = 'kg',
): string {
  return `${formatMeasureNumber(value, lang, 1)} ${unit}`;
}

export function formatRelativeDaysLabel(
  recordDateKey: string,
  referenceDateKey: string,
  lang: Lang = 'vi',
): string {
  const diffDays = Math.round(
    (parseDateKey(referenceDateKey).getTime() - parseDateKey(recordDateKey).getTime()) / 86400000,
  );
  if (diffDays <= 0) {
    return lang === 'vi' ? 'hôm nay' : 'today';
  }
  if (diffDays === 1) {
    return lang === 'vi' ? 'hôm qua' : 'yesterday';
  }
  return lang === 'vi' ? `${diffDays} ngày trước` : `${diffDays} days ago`;
}

function formatWeekPeriodLabel(startKey: string, endKey: string, lang: Lang): string {
  const [y1, m1, d1] = startKey.split('-').map(Number);
  const [y2, m2, d2] = endKey.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return `${startKey} – ${endKey}`;

  if (lang === 'vi') {
    if (y1 === y2 && m1 === m2) {
      return `${d1} – ${d2}/${m2}`;
    }
    if (y1 === y2) {
      return `${d1}/${m1} – ${d2}/${m2}`;
    }
    return `${d1}/${m1}/${y1} – ${d2}/${m2}/${y2}`;
  }

  const em1 = EN_SHORT_MONTHS[m1 - 1] || 'Jan';
  const em2 = EN_SHORT_MONTHS[m2 - 1] || 'Jan';
  if (y1 === y2 && m1 === m2) {
    return `${em1} ${d1} – ${d2}`;
  }
  if (y1 === y2) {
    return `${em1} ${d1} – ${em2} ${d2}`;
  }
  return `${em1} ${d1}, ${y1} – ${em2} ${d2}, ${y2}`;
}

export function getMeasurePeriodWindow(
  period: MeasurePeriod,
  anchorDateKey: string,
  todayKey: string,
  lang: Lang = 'vi',
  earliestDateKey?: string,
  latestDateKey?: string,
): MeasurePeriodWindow {
  const safeAnchor = anchorDateKey > todayKey ? todayKey : anchorDateKey;

  if (period === 'all') {
    const startKey = earliestDateKey || todayKey;
    const endKey = latestDateKey && latestDateKey > startKey ? latestDateKey : startKey;
    return {
      period,
      startKey,
      endKey,
      label: lang === 'vi' ? 'Toàn bộ thời gian' : 'All time',
      isCurrentPeriod: true,
      canGoPrev: false,
      canGoNext: false,
    };
  }

  if (period === 'day') {
    return {
      period,
      startKey: safeAnchor,
      endKey: safeAnchor,
      label: formatDateDMY(safeAnchor),
      isCurrentPeriod: safeAnchor >= todayKey,
      canGoPrev: true,
      canGoNext: safeAnchor < todayKey,
    };
  }

  if (period === 'week') {
    const startKey = getMondayKey(safeAnchor);
    const endKey = addDays(startKey, 6);
    const currentWeekMon = getMondayKey(todayKey);
    const isCurrentPeriod = startKey >= currentWeekMon;
    return {
      period,
      startKey,
      endKey,
      label: formatWeekPeriodLabel(startKey, endKey, lang),
      isCurrentPeriod,
      canGoPrev: true,
      canGoNext: startKey < currentWeekMon,
    };
  }

  if (period === 'month') {
    const dt = parseDateKey(safeAnchor);
    const y = dt.getFullYear();
    const m0 = dt.getMonth();
    const days = getDaysInMonth(y, m0);
    const ym = `${y}-${String(m0 + 1).padStart(2, '0')}`;
    const startKey = `${ym}-01`;
    const endKey = `${ym}-${String(days).padStart(2, '0')}`;
    const todayYm = todayKey.slice(0, 7);
    const isCurrentPeriod = ym >= todayYm;
    return {
      period,
      startKey,
      endKey,
      label: formatFullMonthYear(y, m0, lang),
      isCurrentPeriod,
      canGoPrev: true,
      canGoNext: ym < todayYm,
    };
  }

  // 'year'
  const yearNum = parseDateKey(safeAnchor).getFullYear();
  const todayYear = parseDateKey(todayKey).getFullYear();
  return {
    period: 'year',
    startKey: `${yearNum}-01-01`,
    endKey: `${yearNum}-12-31`,
    label: String(yearNum),
    isCurrentPeriod: yearNum >= todayYear,
    canGoPrev: true,
    canGoNext: yearNum < todayYear,
  };
}

export function shiftMeasurePeriodAnchor(
  period: MeasurePeriod,
  anchorDateKey: string,
  delta: -1 | 1,
  todayKey: string,
): string {
  if (period === 'all') return todayKey;

  if (period === 'day') {
    const next = addDays(anchorDateKey, delta);
    if (next > todayKey) return anchorDateKey;
    return next;
  }

  if (period === 'week') {
    const mon = getMondayKey(anchorDateKey);
    const nextMon = addDays(mon, delta * 7);
    const currentMon = getMondayKey(todayKey);
    if (nextMon > currentMon) return anchorDateKey;
    return nextMon === currentMon ? todayKey : nextMon;
  }

  if (period === 'month') {
    const dt = parseDateKey(anchorDateKey);
    const nextDt = new Date(dt.getFullYear(), dt.getMonth() + delta, 1, 12, 0, 0, 0);
    const nextStart = formatDateKey(nextDt);
    const nextYm = nextStart.slice(0, 7);
    const todayYm = todayKey.slice(0, 7);
    if (nextYm > todayYm) return anchorDateKey;
    return nextYm === todayYm ? todayKey : nextStart;
  }

  // 'year'
  const nextYear = parseDateKey(anchorDateKey).getFullYear() + delta;
  const todayYear = parseDateKey(todayKey).getFullYear();
  if (nextYear > todayYear) return anchorDateKey;
  return nextYear === todayYear ? todayKey : `${nextYear}-01-01`;
}

export function normalizeAndSortWeightEntries(
  entries: readonly HabitEntry[],
  habitId?: string,
  dayRolloverHour = 0,
): NormalizedMeasurePoint[] {
  const list: NormalizedMeasurePoint[] = [];
  for (const e of entries) {
    if (e.deletedAt || e.kind !== 'measure') continue;
    if (habitId && e.habitId !== habitId) continue;
    if (!Number.isFinite(e.value)) continue;

    const timestampIso = resolveEntryTimestampIso(e);
    const rawMs = new Date(timestampIso).getTime();
    const timestampMs = Number.isFinite(rawMs)
      ? rawMs
      : parseDateKey(e.dateKey).getTime();
    const effectiveDateKey = resolveEntryEffectiveDateKey(
      { ...e, timestamp: timestampIso },
      dayRolloverHour,
    );
    const parts = formatWeightRecordDateParts({
      timestamp: timestampIso,
      occurredAt: e.occurredAt,
      dateKey: effectiveDateKey,
      hasTime: e.hasTime,
    });

    list.push({
      entry: e,
      value: roundWeightKg(e.value),
      timestampIso,
      timestampMs,
      effectiveDateKey,
      dateDMY: parts.dateDMY,
      timeHM: parts.timeHM,
      dateTimeDMY: parts.dateTimeDMY,
    });
  }

  list.sort((a, b) => {
    if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
    if (a.entry.updatedAt !== b.entry.updatedAt) {
      return a.entry.updatedAt.localeCompare(b.entry.updatedAt);
    }
    return a.entry.id.localeCompare(b.entry.id);
  });

  return list;
}

export interface ComputeWeightStatsInput {
  entries: readonly HabitEntry[];
  habitId?: string;
  period: MeasurePeriod;
  anchorDateKey: string;
  todayKey: string;
  targetKg: number | null;
  dayRolloverHour?: number;
  lang?: Lang;
  unit?: string;
}

function buildWeightGoalProgress(
  sortedAsc: readonly NormalizedMeasurePoint[],
  targetKg: number | null,
  lang: Lang,
  unit: string,
): WeightGoalProgress | null {
  if (targetKg === null || !Number.isFinite(targetKg)) return null;
  const roundedTarget = roundWeightKg(targetKg);
  const formattedTarget = formatWeightDisplay(roundedTarget, lang, unit);

  if (sortedAsc.length === 0) {
    return {
      targetKg: roundedTarget,
      formattedTarget,
      initialKg: null,
      direction: null,
      remainingKg: null,
      formattedRemaining: '—',
      progressPct: 0,
      isReached: false,
    };
  }

  const initialKg = sortedAsc[0].value;
  const currentKg = sortedAsc[sortedAsc.length - 1].value;
  const direction: WeightGoalDirection =
    roundedTarget < initialKg
      ? 'lose'
      : roundedTarget > initialKg
        ? 'gain'
        : 'maintain';

  const remainingKg = roundWeightKg(Math.abs(roundedTarget - currentKg));
  const formattedRemaining = formatWeightDisplay(remainingKg, lang, unit);

  // Only one record in history -> progress 0%
  if (sortedAsc.length <= 1) {
    return {
      targetKg: roundedTarget,
      formattedTarget,
      initialKg,
      direction,
      remainingKg,
      formattedRemaining,
      progressPct: 0,
      isReached: false,
    };
  }

  let isReached = false;
  let progressPct = 0;

  if (direction === 'lose') {
    if (currentKg <= roundedTarget) {
      isReached = true;
      progressPct = 100;
    } else if (currentKg >= initialKg) {
      isReached = false;
      progressPct = 0;
    } else {
      const span = initialKg - roundedTarget;
      const done = initialKg - currentKg;
      progressPct = Math.min(100, Math.max(0, Math.round((done / span) * 1000) / 10));
    }
  } else if (direction === 'gain') {
    if (currentKg >= roundedTarget) {
      isReached = true;
      progressPct = 100;
    } else if (currentKg <= initialKg) {
      isReached = false;
      progressPct = 0;
    } else {
      const span = roundedTarget - initialKg;
      const done = currentKg - initialKg;
      progressPct = Math.min(100, Math.max(0, Math.round((done / span) * 1000) / 10));
    }
  } else {
    isReached = currentKg === roundedTarget;
    progressPct = isReached ? 100 : 0;
  }

  return {
    targetKg: roundedTarget,
    formattedTarget,
    initialKg,
    direction,
    remainingKg,
    formattedRemaining,
    progressPct,
    isReached,
  };
}

export function computeWeightStats(input: ComputeWeightStatsInput): WeightStatsResult {
  const {
    entries,
    habitId,
    period,
    anchorDateKey,
    todayKey,
    targetKg,
    dayRolloverHour = 0,
    lang = 'vi',
    unit = 'kg',
  } = input;

  const sortedAsc = normalizeAndSortWeightEntries(entries, habitId, dayRolloverHour);
  const earliestKey = sortedAsc[0]?.effectiveDateKey;
  const latestKey = sortedAsc[sortedAsc.length - 1]?.effectiveDateKey;
  const window = getMeasurePeriodWindow(
    period,
    anchorDateKey,
    todayKey,
    lang,
    earliestKey,
    latestKey,
  );

  const latestOverall = sortedAsc.length > 0 ? sortedAsc[sortedAsc.length - 1] : null;
  const current: WeightCurrentSummary | null = latestOverall
    ? {
        value: latestOverall.value,
        formattedValue: formatMeasureNumber(latestOverall.value, lang, 1),
        formattedWithUnit: formatWeightDisplay(latestOverall.value, lang, unit),
        timestampIso: latestOverall.timestampIso,
        dateKey: latestOverall.effectiveDateKey,
        dateTimeLabel: latestOverall.dateTimeDMY,
      }
    : null;

  const goalProgress = buildWeightGoalProgress(sortedAsc, targetKg, lang, unit);
  const goalDirection: WeightGoalDirection = goalProgress?.direction ?? null;

  const periodRecords =
    period === 'all'
      ? sortedAsc
      : sortedAsc.filter(
          (r) =>
            r.effectiveDateKey >= window.startKey && r.effectiveDateKey <= window.endKey,
        );

  let avg: number | null = null;
  let min: number | null = null;
  let max: number | null = null;

  if (periodRecords.length > 0) {
    let sum = 0;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const r of periodRecords) {
      sum += r.value;
      if (r.value < minV) minV = r.value;
      if (r.value > maxV) maxV = r.value;
    }
    avg = roundWeightKg(sum / periodRecords.length);
    min = minV;
    max = maxV;
  }

  let delta: number | null = null;
  if (period === 'all') {
    if (sortedAsc.length >= 2) {
      delta = roundWeightKg(sortedAsc[sortedAsc.length - 1].value - sortedAsc[0].value);
    }
  } else if (periodRecords.length > 0) {
    const beforePeriod = sortedAsc.filter((r) => r.effectiveDateKey < window.startKey);
    if (beforePeriod.length > 0) {
      const lastBefore = beforePeriod[beforePeriod.length - 1];
      const lastInPeriod = periodRecords[periodRecords.length - 1];
      delta = roundWeightKg(lastInPeriod.value - lastBefore.value);
    }
  }

  let deltaSentiment: DeltaSentiment = 'neutral';
  if (delta !== null && delta !== 0 && goalDirection && goalDirection !== 'maintain') {
    if (goalDirection === 'lose') {
      deltaSentiment = delta < 0 ? 'good' : 'bad';
    } else if (goalDirection === 'gain') {
      deltaSentiment = delta > 0 ? 'good' : 'bad';
    }
  }

  let deltaText = '—';
  if (delta !== null) {
    if (delta === 0) {
      deltaText = `0 ${unit}`;
    } else if (delta > 0) {
      deltaText = `↑ +${formatMeasureNumber(delta, lang, 1)} ${unit}`;
    } else {
      deltaText = `↓ ${UNICODE_MINUS}${formatMeasureNumber(Math.abs(delta), lang, 1)} ${unit}`;
    }
  }

  // Last record per effective dateKey (sortedAsc guarantees last write wins)
  const lastByDay = new Map<string, NormalizedMeasurePoint>();
  for (const r of periodRecords) {
    lastByDay.set(r.effectiveDateKey, r);
  }

  const chartPoints: MeasureChartPoint[] = [];
  const xAxisTicks: string[] = [];

  if (period === 'day') {
    for (const r of periodRecords) {
      chartPoints.push({
        key: r.entry.id,
        label: r.timeHM,
        tooltipLabel: r.dateTimeDMY,
        value: r.value,
        entryId: r.entry.id,
      });
    }
    if (chartPoints.length <= 6) {
      for (const p of chartPoints) xAxisTicks.push(p.key);
    } else {
      xAxisTicks.push(
        chartPoints[0].key,
        chartPoints[Math.floor(chartPoints.length / 2)].key,
        chartPoints[chartPoints.length - 1].key,
      );
    }
  } else if (period === 'week') {
    const weekDays = getMondayWeekDays(window.startKey, lang);
    for (const wd of weekDays) {
      const rec = lastByDay.get(wd.dateKey);
      chartPoints.push({
        key: wd.dateKey,
        label: wd.shortTop,
        tooltipLabel: rec ? rec.dateTimeDMY : `${wd.shortTop} ${formatDateDMY(wd.dateKey)}`,
        value: rec ? rec.value : null,
        entryId: rec?.entry.id,
      });
      xAxisTicks.push(wd.dateKey);
    }
  } else if (period === 'month') {
    const dt = parseDateKey(window.startKey);
    const y = dt.getFullYear();
    const m0 = dt.getMonth();
    const days = getDaysInMonth(y, m0);
    const prefix = `${y}-${String(m0 + 1).padStart(2, '0')}`;
    const tickDays = new Set([1, 8, 15, 22, days]);
    for (let d = 1; d <= days; d += 1) {
      const dk = `${prefix}-${String(d).padStart(2, '0')}`;
      const rec = lastByDay.get(dk);
      chartPoints.push({
        key: dk,
        label: String(d),
        tooltipLabel: rec ? rec.dateTimeDMY : formatDateDMY(dk),
        value: rec ? rec.value : null,
        entryId: rec?.entry.id,
      });
      if (tickDays.has(d)) {
        xAxisTicks.push(dk);
      }
    }
  } else if (period === 'year') {
    const y = parseDateKey(window.startKey).getFullYear();
    const lastByMonth = new Map<string, NormalizedMeasurePoint>();
    for (const r of periodRecords) {
      lastByMonth.set(r.effectiveDateKey.slice(0, 7), r);
    }
    const tickMonths = new Set([0, 2, 4, 6, 8, 10, 11]);
    for (let m0 = 0; m0 < 12; m0 += 1) {
      const ym = `${y}-${String(m0 + 1).padStart(2, '0')}`;
      const rec = lastByMonth.get(ym);
      const shortLabel = lang === 'vi' ? `T${m0 + 1}` : EN_SHORT_MONTHS[m0];
      chartPoints.push({
        key: ym,
        label: shortLabel,
        tooltipLabel: rec ? rec.dateTimeDMY : `${shortLabel} ${y}`,
        value: rec ? rec.value : null,
        entryId: rec?.entry.id,
      });
      if (tickMonths.has(m0)) {
        xAxisTicks.push(ym);
      }
    }
  } else {
    // 'all': 1 point per calendar year using the last record of each year
    if (sortedAsc.length > 0) {
      const startYear = parseDateKey(sortedAsc[0].effectiveDateKey).getFullYear();
      const endYear = parseDateKey(sortedAsc[sortedAsc.length - 1].effectiveDateKey).getFullYear();
      const lastByYear = new Map<number, NormalizedMeasurePoint>();
      for (const r of sortedAsc) {
        lastByYear.set(parseDateKey(r.effectiveDateKey).getFullYear(), r);
      }
      const totalYears = endYear - startYear + 1;
      for (let yr = startYear; yr <= endYear; yr += 1) {
        const rec = lastByYear.get(yr);
        const yrKey = String(yr);
        chartPoints.push({
          key: yrKey,
          label: yrKey,
          tooltipLabel: rec ? rec.dateTimeDMY : yrKey,
          value: rec ? rec.value : null,
          entryId: rec?.entry.id,
        });
      }
      if (totalYears <= 6) {
        for (const p of chartPoints) xAxisTicks.push(p.key);
      } else {
        xAxisTicks.push(
          chartPoints[0].key,
          chartPoints[Math.floor(chartPoints.length / 2)].key,
          chartPoints[chartPoints.length - 1].key,
        );
      }
    }
  }

  return {
    window,
    hasAnyRecords: sortedAsc.length > 0,
    hasPeriodData: periodRecords.length > 0,
    periodRecordsCount: periodRecords.length,
    current,
    avg,
    min,
    max,
    delta,
    deltaSentiment,
    deltaText,
    formattedAvg: avg !== null ? formatWeightDisplay(avg, lang, unit) : '—',
    formattedMin: min !== null ? formatWeightDisplay(min, lang, unit) : '—',
    formattedMax: max !== null ? formatWeightDisplay(max, lang, unit) : '—',
    goalProgress,
    chartPoints,
    xAxisTicks,
  };
}

export interface WeightSparklinePoint {
  dayIndex: number;
  dateKey: string;
  value: number | null;
}

export interface WeightMiniSparklineData {
  points: WeightSparklinePoint[];
  nonNullPoints: Array<{ dayIndex: number; dateKey: string; value: number }>;
  min: number;
  max: number;
}

/**
 * Extract the last-entry-per-day series across the trailing `days` (default 30)
 * ending at `endDateKey` for the Home HabitCard mini sparkline.
 */
export function computeWeightMiniSparkline(
  entries: readonly HabitEntry[],
  habitId: string,
  endDateKey: string,
  days = 30,
  dayRolloverHour = 0,
): WeightMiniSparklineData {
  const safeDays = Math.max(2, Math.round(days));
  const startKey = addDays(endDateKey, -(safeDays - 1));
  const sortedAsc = normalizeAndSortWeightEntries(entries, habitId, dayRolloverHour);

  const lastByDay = new Map<string, number>();
  for (const r of sortedAsc) {
    if (r.effectiveDateKey >= startKey && r.effectiveDateKey <= endDateKey) {
      lastByDay.set(r.effectiveDateKey, r.value);
    }
  }

  const points: WeightSparklinePoint[] = [];
  const nonNullPoints: Array<{ dayIndex: number; dateKey: string; value: number }> = [];
  let min = Infinity;
  let max = -Infinity;

  for (let i = 0; i < safeDays; i += 1) {
    const dk = addDays(startKey, i);
    const val = lastByDay.get(dk) ?? null;
    points.push({ dayIndex: i, dateKey: dk, value: val });
    if (val !== null) {
      nonNullPoints.push({ dayIndex: i, dateKey: dk, value: val });
      if (val < min) min = val;
      if (val > max) max = val;
    }
  }

  return {
    points,
    nonNullPoints,
    min: Number.isFinite(min) ? min : 0,
    max: Number.isFinite(max) ? max : 0,
  };
}
