import {
  addDays,
  formatDateDMY,
  formatDateKey,
  getMondayWeekDays,
  parseDateKey,
  resolveEntryTimestampIso,
} from '@/lib/date';
import type { Lang } from '@/lib/i18n';
import { formatWeightRecordDateParts, normalizeLegacyMeasureRecord } from '@/lib/measureRecords';
import {
  MOOD_BANDS,
  clampMoodScore,
  formatMoodScoreDisplay,
  getMoodBand,
  resolveMoodFactorLabel,
  resolveMoodFactorLabels,
  type MoodBand,
} from '@/lib/mood';
import { getDaysInMonth, resolveEntryEffectiveDateKey } from '@/lib/stats/periods';
import {
  UNICODE_MINUS,
  getMeasurePeriodWindow,
  type DeltaSentiment,
  type MeasureChartPoint,
  type MeasurePeriod,
  type MeasurePeriodWindow,
  type WeightMiniSparklineData,
  type WeightSparklinePoint,
} from '@/lib/weightStats';
import type { Habit, HabitEntry } from '@/types/habit';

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

const BANDS_HIGH_TO_LOW: readonly MoodBand[] = [...MOOD_BANDS].reverse();

export interface NormalizedMoodPoint {
  entry: HabitEntry;
  score: number;
  band: MoodBand;
  timestampIso: string;
  timestampMs: number;
  effectiveDateKey: string;
  dateDMY: string;
  timeHM: string;
  dateTimeDMY: string;
  factorIds: string[];
}

export interface MoodCurrentSummary {
  score: number;
  band: MoodBand;
  bandLabel: string;
  formattedScore: string;
  timestampIso: string;
  dateKey: string;
  dateTimeLabel: string;
  relativeTimeLabel: string;
  factorLabels: string[];
}

export interface MoodBandDistributionItem {
  band: MoodBand;
  label: string;
  count: number;
  pct: number;
}

export interface MoodFactorBreakdownItem {
  id: string;
  label: string;
  count: number;
  pct: number;
}

export interface MoodFactorsByBandGroup {
  band: MoodBand;
  bandLabel: string;
  totalEntries: number;
  items: MoodFactorBreakdownItem[];
}

export interface MoodStatsResult {
  window: MeasurePeriodWindow;
  hasAnyRecords: boolean;
  hasPeriodData: boolean;
  periodRecordsCount: number;
  current: MoodCurrentSummary | null;
  avg: number | null;
  avgBand: MoodBand | null;
  formattedAvg: string;
  delta: number | null;
  deltaSentiment: DeltaSentiment;
  deltaText: string;
  chartPoints: MeasureChartPoint[];
  xAxisTicks: string[];
  bandDistribution: MoodBandDistributionItem[];
  factorsByBand: MoodFactorsByBandGroup[];
}

export function formatMoodRelativeTime(
  timestampIso: string,
  nowMs = Date.now(),
  lang: Lang = 'vi',
): string {
  const tsMs = new Date(timestampIso).getTime();
  if (!Number.isFinite(tsMs)) return '';
  const diffMs = Math.max(0, nowMs - tsMs);
  if (diffMs < 60_000) {
    return lang === 'vi' ? 'vừa xong' : 'just now';
  }
  if (diffMs < 3_600_000) {
    const mins = Math.floor(diffMs / 60_000);
    return lang === 'vi' ? `${mins} phút trước` : `${mins}m ago`;
  }
  if (diffMs < 86_400_000) {
    const hrs = Math.floor(diffMs / 3_600_000);
    return lang === 'vi' ? `${hrs} giờ trước` : `${hrs}h ago`;
  }
  const days = Math.floor(diffMs / 86_400_000);
  return lang === 'vi' ? `${days} ngày trước` : `${days}d ago`;
}

export function normalizeAndSortMoodEntries(
  entries: readonly HabitEntry[],
  habitId?: string,
  dayRolloverHour = 0,
): NormalizedMoodPoint[] {
  const list: NormalizedMoodPoint[] = [];
  for (const raw of entries) {
    if (raw.deletedAt || raw.kind !== 'measure') continue;
    if (habitId && raw.habitId !== habitId) continue;
    if (!Number.isFinite(raw.value)) continue;

    const e = normalizeLegacyMeasureRecord(raw, 'mood');
    const score = clampMoodScore(e.value);
    const band = getMoodBand(score);
    const timestampIso = resolveEntryTimestampIso(e);
    const rawMs = new Date(timestampIso).getTime();
    const timestampMs = Number.isFinite(rawMs) ? rawMs : parseDateKey(e.dateKey).getTime();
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
      score,
      band,
      timestampIso,
      timestampMs,
      effectiveDateKey,
      dateDMY: parts.dateDMY,
      timeHM: parts.timeHM,
      dateTimeDMY: parts.dateTimeDMY,
      factorIds: Array.isArray(e.factorIds) ? e.factorIds : [],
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

function getImmediatePreviousMoodWindowBounds(
  period: MeasurePeriod,
  currentStartKey: string,
): { startKey: string; endKey: string } | null {
  if (period === 'all') return null;

  if (period === 'day') {
    const prev = addDays(currentStartKey, -1);
    return { startKey: prev, endKey: prev };
  }

  if (period === 'week') {
    return {
      startKey: addDays(currentStartKey, -7),
      endKey: addDays(currentStartKey, -1),
    };
  }

  if (period === 'month') {
    const dt = parseDateKey(currentStartKey);
    const prevDt = new Date(dt.getFullYear(), dt.getMonth() - 1, 1, 12, 0, 0, 0);
    const py = prevDt.getFullYear();
    const pm0 = prevDt.getMonth();
    const days = getDaysInMonth(py, pm0);
    const ym = `${py}-${String(pm0 + 1).padStart(2, '0')}`;
    return {
      startKey: `${ym}-01`,
      endKey: `${ym}-${String(days).padStart(2, '0')}`,
    };
  }

  // 'year'
  const prevYear = parseDateKey(currentStartKey).getFullYear() - 1;
  return {
    startKey: `${prevYear}-01-01`,
    endKey: `${prevYear}-12-31`,
  };
}

export interface ComputeMoodStatsInput {
  entries: readonly HabitEntry[];
  habit: Pick<Habit, 'id' | 'moodFactors'>;
  period: MeasurePeriod;
  anchorDateKey: string;
  todayKey: string;
  dayRolloverHour?: number;
  nowMs?: number;
  lang?: Lang;
}

export function computeMoodStats(input: ComputeMoodStatsInput): MoodStatsResult {
  const {
    entries,
    habit,
    period,
    anchorDateKey,
    todayKey,
    dayRolloverHour = 0,
    nowMs = Date.now(),
    lang = 'vi',
  } = input;

  const sortedAsc = normalizeAndSortMoodEntries(entries, habit.id, dayRolloverHour);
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
  const current: MoodCurrentSummary | null = latestOverall
    ? {
        score: latestOverall.score,
        band: latestOverall.band,
        bandLabel: latestOverall.band.label[lang],
        formattedScore: formatMoodScoreDisplay(latestOverall.score, lang),
        timestampIso: latestOverall.timestampIso,
        dateKey: latestOverall.effectiveDateKey,
        dateTimeLabel: latestOverall.dateTimeDMY,
        relativeTimeLabel: formatMoodRelativeTime(latestOverall.timestampIso, nowMs, lang),
        factorLabels: resolveMoodFactorLabels(latestOverall.factorIds, habit, lang),
      }
    : null;

  const periodRecords =
    period === 'all'
      ? sortedAsc
      : sortedAsc.filter(
          (r) =>
            r.effectiveDateKey >= window.startKey && r.effectiveDateKey <= window.endKey,
        );

  let avg: number | null = null;
  if (periodRecords.length > 0) {
    let sum = 0;
    for (const r of periodRecords) sum += r.score;
    avg = clampMoodScore(sum / periodRecords.length);
  }
  const avgBand = avg !== null ? getMoodBand(avg) : null;
  const formattedAvg = avg !== null ? formatMoodScoreDisplay(avg, lang) : '—';

  // Delta compares current period integer average vs immediately preceding period integer average.
  let delta: number | null = null;
  const prevBounds = getImmediatePreviousMoodWindowBounds(period, window.startKey);
  if (avg !== null && prevBounds) {
    const prevRecords = sortedAsc.filter(
      (r) =>
        r.effectiveDateKey >= prevBounds.startKey && r.effectiveDateKey <= prevBounds.endKey,
    );
    if (prevRecords.length > 0) {
      let prevSum = 0;
      for (const r of prevRecords) prevSum += r.score;
      const prevAvg = clampMoodScore(prevSum / prevRecords.length);
      delta = avg - prevAvg;
    }
  }

  let deltaSentiment: DeltaSentiment = 'neutral';
  if (delta !== null && delta !== 0) {
    deltaSentiment = delta > 0 ? 'good' : 'bad';
  }

  const unit = lang === 'vi' ? 'điểm' : 'pts';
  let deltaText = '—';
  if (delta !== null) {
    if (delta === 0) {
      deltaText = `0 ${unit}`;
    } else if (delta > 0) {
      deltaText = `↑ +${delta} ${unit}`;
    } else {
      deltaText = `↓ ${UNICODE_MINUS}${Math.abs(delta)} ${unit}`;
    }
  }

  // Average by effective dateKey
  const dayBuckets = new Map<string, { sum: number; count: number; lastEntryId: string }>();
  for (const r of periodRecords) {
    const prev = dayBuckets.get(r.effectiveDateKey);
    if (prev) {
      prev.sum += r.score;
      prev.count += 1;
      prev.lastEntryId = r.entry.id;
    } else {
      dayBuckets.set(r.effectiveDateKey, { sum: r.score, count: 1, lastEntryId: r.entry.id });
    }
  }

  const chartPoints: MeasureChartPoint[] = [];
  const xAxisTicks: string[] = [];

  if (period === 'day') {
    for (const r of periodRecords) {
      chartPoints.push({
        key: r.entry.id,
        label: r.timeHM,
        tooltipLabel: r.dateTimeDMY,
        value: r.score,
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
      const bucket = dayBuckets.get(wd.dateKey);
      const dayAvg = bucket ? clampMoodScore(bucket.sum / bucket.count) : null;
      chartPoints.push({
        key: wd.dateKey,
        label: wd.shortTop,
        tooltipLabel: `${wd.shortTop} ${formatDateDMY(wd.dateKey)}`,
        value: dayAvg,
        entryId: bucket?.lastEntryId,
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
      const bucket = dayBuckets.get(dk);
      const dayAvg = bucket ? clampMoodScore(bucket.sum / bucket.count) : null;
      chartPoints.push({
        key: dk,
        label: String(d),
        tooltipLabel: formatDateDMY(dk),
        value: dayAvg,
        entryId: bucket?.lastEntryId,
      });
      if (tickDays.has(d)) xAxisTicks.push(dk);
    }
  } else if (period === 'year') {
    const y = parseDateKey(window.startKey).getFullYear();
    const monthBuckets = new Map<string, { sum: number; count: number }>();
    for (const r of periodRecords) {
      const ym = r.effectiveDateKey.slice(0, 7);
      const prev = monthBuckets.get(ym);
      if (prev) {
        prev.sum += r.score;
        prev.count += 1;
      } else {
        monthBuckets.set(ym, { sum: r.score, count: 1 });
      }
    }
    const tickMonths = new Set([0, 2, 4, 6, 8, 10, 11]);
    for (let m0 = 0; m0 < 12; m0 += 1) {
      const ym = `${y}-${String(m0 + 1).padStart(2, '0')}`;
      const bucket = monthBuckets.get(ym);
      const monthAvg = bucket ? clampMoodScore(bucket.sum / bucket.count) : null;
      const shortLabel = lang === 'vi' ? `T${m0 + 1}` : EN_SHORT_MONTHS[m0];
      chartPoints.push({
        key: ym,
        label: shortLabel,
        tooltipLabel: `${shortLabel} ${y}`,
        value: monthAvg,
      });
      if (tickMonths.has(m0)) xAxisTicks.push(ym);
    }
  } else {
    // 'all': 1 point per calendar year using yearly average
    if (sortedAsc.length > 0) {
      const startYear = parseDateKey(sortedAsc[0].effectiveDateKey).getFullYear();
      const endYear = parseDateKey(sortedAsc[sortedAsc.length - 1].effectiveDateKey).getFullYear();
      const yearBuckets = new Map<number, { sum: number; count: number }>();
      for (const r of sortedAsc) {
        const yr = parseDateKey(r.effectiveDateKey).getFullYear();
        const prev = yearBuckets.get(yr);
        if (prev) {
          prev.sum += r.score;
          prev.count += 1;
        } else {
          yearBuckets.set(yr, { sum: r.score, count: 1 });
        }
      }
      const totalYears = endYear - startYear + 1;
      for (let yr = startYear; yr <= endYear; yr += 1) {
        const bucket = yearBuckets.get(yr);
        const yrAvg = bucket ? clampMoodScore(bucket.sum / bucket.count) : null;
        const yrKey = String(yr);
        chartPoints.push({
          key: yrKey,
          label: yrKey,
          tooltipLabel: yrKey,
          value: yrAvg,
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

  // Band distribution across all 5 bands
  const countByBand = new Map<MoodBand['id'], number>();
  const recordsByBand = new Map<MoodBand['id'], NormalizedMoodPoint[]>();
  for (const b of BANDS_HIGH_TO_LOW) {
    countByBand.set(b.id, 0);
    recordsByBand.set(b.id, []);
  }
  for (const r of periodRecords) {
    countByBand.set(r.band.id, (countByBand.get(r.band.id) ?? 0) + 1);
    recordsByBand.get(r.band.id)?.push(r);
  }

  const totalCount = periodRecords.length;
  const bandDistribution: MoodBandDistributionItem[] = BANDS_HIGH_TO_LOW.map((band) => {
    const count = countByBand.get(band.id) ?? 0;
    const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
    return {
      band,
      label: band.label[lang],
      count,
      pct,
    };
  });

  // Factors per band (top 5, hide bands without logged factors)
  const factorsByBand: MoodFactorsByBandGroup[] = [];
  for (const band of BANDS_HIGH_TO_LOW) {
    const groupRecords = recordsByBand.get(band.id) ?? [];
    if (groupRecords.length === 0) continue;

    const factorCounts = new Map<string, { id: string; label: string; count: number }>();
    for (const rec of groupRecords) {
      const seenInEntry = new Set<string>();
      for (const fId of rec.factorIds) {
        if (seenInEntry.has(fId)) continue;
        seenInEntry.add(fId);
        const label = resolveMoodFactorLabel(fId, habit, lang);
        if (!label) continue;
        const existing = factorCounts.get(fId);
        if (existing) {
          existing.count += 1;
        } else {
          factorCounts.set(fId, { id: fId, label, count: 1 });
        }
      }
    }

    if (factorCounts.size === 0) continue;

    const totalForBandEntries = groupRecords.length;
    const sortedItems: MoodFactorBreakdownItem[] = Array.from(factorCounts.values())
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.label.localeCompare(b.label, lang);
      })
      .slice(0, 5)
      .map((item) => ({
        id: item.id,
        label: item.label,
        count: item.count,
        pct: Math.round((item.count / totalForBandEntries) * 100),
      }));

    factorsByBand.push({
      band,
      bandLabel: band.label[lang],
      totalEntries: totalForBandEntries,
      items: sortedItems,
    });
  }

  return {
    window,
    hasAnyRecords: sortedAsc.length > 0,
    hasPeriodData: periodRecords.length > 0,
    periodRecordsCount: periodRecords.length,
    current,
    avg,
    avgBand,
    formattedAvg,
    delta,
    deltaSentiment,
    deltaText,
    chartPoints,
    xAxisTicks,
    bandDistribution,
    factorsByBand,
  };
}

/**
 * Extract daily-average mood scores across the trailing `days` (default 30)
 * ending at `endDateKey` for the Home HabitCard mini sparkline.
 */
export function computeMoodMiniSparkline(
  entries: readonly HabitEntry[],
  habitId: string,
  endDateKey: string,
  days = 30,
  dayRolloverHour = 0,
): WeightMiniSparklineData {
  const safeDays = Math.max(2, Math.round(days));
  const startKey = addDays(endDateKey, -(safeDays - 1));
  const sortedAsc = normalizeAndSortMoodEntries(entries, habitId, dayRolloverHour);

  const buckets = new Map<string, { sum: number; count: number }>();
  for (const r of sortedAsc) {
    if (r.effectiveDateKey >= startKey && r.effectiveDateKey <= endDateKey) {
      const prev = buckets.get(r.effectiveDateKey);
      if (prev) {
        prev.sum += r.score;
        prev.count += 1;
      } else {
        buckets.set(r.effectiveDateKey, { sum: r.score, count: 1 });
      }
    }
  }

  const points: WeightSparklinePoint[] = [];
  const nonNullPoints: Array<{ dayIndex: number; dateKey: string; value: number }> = [];
  let min = Infinity;
  let max = -Infinity;

  for (let i = 0; i < safeDays; i += 1) {
    const dk = addDays(startKey, i);
    const bucket = buckets.get(dk);
    const val = bucket ? clampMoodScore(bucket.sum / bucket.count) : null;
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
    max: Number.isFinite(max) ? max : 100,
  };
}

export { formatDateKey };
