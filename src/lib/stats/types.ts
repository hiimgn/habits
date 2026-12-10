import type { StreakRun } from '../date';
import type { Habit } from '../../types/habit';

export type StatsPeriod = 'all' | 'year' | 'month' | 'week' | 'day';
export type TrackingStatGroup = 'binary' | 'cumulative' | 'average' | 'quit';
export type GoodnessDirection = 'higher' | 'lower' | 'neutral';
export type DeltaSentiment = 'positive' | 'negative' | 'neutral';
export type ChartVisualKind = 'line' | 'bar' | 'none';

export interface StatsChartPoint {
  key: string;
  label: string;
  tooltipLabel: string;
  current: number | null;
  previous: number | null;
}

export interface PeriodBounds {
  period: StatsPeriod;
  label: string;
  startKey: string;
  fullEndKey: string;
  evalEndKey: string;
  isIncomplete: boolean;
  prevBounds: {
    startKey: string;
    fullEndKey: string;
    evalEndKey: string;
    label: string;
  } | null;
  comparisonPhraseKey:
    | 'statsComparedPrevWeek'
    | 'statsComparedPrevMonth'
    | 'statsComparedPrevYear'
    | null;
}

export interface StatComparison {
  hasComparisonPeriod: boolean;
  hasPreviousData: boolean;
  delta: number | null;
  direction: 'up' | 'down' | 'flat' | null;
  sentiment: DeltaSentiment;
  formattedText: string;
}

export interface StatsKpiItem {
  id: string;
  label: string;
  value: string;
  ariaLabel?: string;
  subtext?: string;
  sentiment?: DeltaSentiment;
}

export interface HabitRecordsSummary {
  currentStreak: number;
  longestStreak: number;
  longestRun: StreakRun | null;
  streakRuns: StreakRun[];
  bestDayKey: string;
  bestDayVal: number;
  bestWeekMon: string;
  bestWeekVal: number;
  bestMonthYm: string;
  bestMonthVal: number;
  bestYearKey: string;
  bestYearVal: number;
  bestHour: number;
  bestHourAvg: number;
  bestWeekday: number;
  bestWeekdayAvg: number;
  bestMonthWeekIdx: number;
  bestMonthWeekAvg: number;
  bestCalMonth0: number;
  bestCalMonthAvg: number;
}

export interface HabitPeriodStats {
  group: TrackingStatGroup;
  goodness: GoodnessDirection;
  period: StatsPeriod;
  bounds: PeriodBounds;
  headlineValue: string;
  headlineUnit?: string;
  headlineNumeric: number | null;
  comparison: StatComparison;
  dayReferenceText: string | null;
  chartKind: ChartVisualKind;
  hasChartData: boolean;
  chartPoints: StatsChartPoint[];
  xAxisTicks: string[];
  yAxisDomain?: [number, number];
  yAxisTicks?: number[];
  goalLineValue: number | null;
  unitSuffix: string;
  kpis: StatsKpiItem[];
  records: HabitRecordsSummary;
}

export interface OverviewHabitRow {
  habit: Habit;
  group: TrackingStatGroup;
  ratePct: number;
  currentStreak: number;
  bestStreak: number;
  summaryText: string;
}

export interface OverviewPeriodStats {
  period: StatsPeriod;
  bounds: PeriodBounds;
  headlineValue: string;
  headlinePct: number;
  comparison: StatComparison;
  dayReferenceText: string | null;
  chartKind: ChartVisualKind;
  hasChartData: boolean;
  chartPoints: StatsChartPoint[];
  xAxisTicks: string[];
  kpis: StatsKpiItem[];
  habitRows: OverviewHabitRow[];
}
