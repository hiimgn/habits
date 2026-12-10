import { useMemo } from 'react';
import { Ban, ChevronLeft, ChevronRight, Flame, Trash2 } from 'lucide-react';
import { EmptyState, HelpBubble, IconButton, SegmentedControl } from '@/components/app';
import { Button, Card } from '@/components/ui';
import {
  addDays,
  formatDateDMY,
  formatHoursCompact,
  formatMonthYear,
  hasFractionalMinutes,
  isHoursUnit,
  parseDateKey,
} from '@/lib/date';
import { formatElapsedAriaLabel, formatElapsedFromSeconds } from '@/lib/elapsed';
import { displayHabitUnit, useI18n } from '@/lib/i18n';
import {
  computeHabitPeriodStats,
  formatStatNumber,
  type StatsPeriod,
} from '@/lib/stats';
import type { Habit, HabitEntry } from '@/types/habit';
import { KpiCardStrip } from './KpiCardStrip';
import { PeriodStatsChart } from './PeriodStatsChart';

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

interface HabitStatsPanelProps {
  habit: Habit;
  entries: HabitEntry[];
  todayKey: string;
  dayRolloverHour?: number;
  nowMs?: number;
  period: StatsPeriod;
  anchorKey: string;
  onPeriodChange: (period: StatsPeriod) => void;
  onAnchorKeyChange: (key: string) => void;
  onOpenAllStreaks: () => void;
  resetHistory?: HabitEntry[];
  isReadOnly?: boolean;
  onDeleteEntry?: (entryId: string) => void;
  hideRecords?: boolean;
}

/**
 * Unified single-habit statistics panel following the vertical stack:
 * Period SegmentedControl -> Period Nav -> Headline & Delta -> Chart Card -> KPI Strip -> Records.
 * Used identically inside HabitDetailSheet ("Thống kê") and StatsView (when inspecting a habit).
 */
export function HabitStatsPanel({
  habit,
  entries,
  todayKey,
  dayRolloverHour = 0,
  nowMs,
  period,
  anchorKey,
  onPeriodChange,
  onAnchorKeyChange,
  onOpenAllStreaks,
  resetHistory = [],
  isReadOnly = false,
  onDeleteEntry,
  hideRecords = false,
}: HabitStatsPanelProps) {
  const { lang, t } = useI18n();

  const stats = useMemo(
    () =>
      computeHabitPeriodStats(habit, entries, {
        period,
        anchorKey,
        todayKey,
        dayRolloverHour,
        nowMs,
        lang,
      }),
    [habit, entries, period, anchorKey, todayKey, dayRolloverHour, nowMs, lang],
  );

  const shiftAnchor = (delta: number) => {
    if (period === 'day') {
      onAnchorKeyChange(addDays(anchorKey, delta));
    } else if (period === 'week') {
      onAnchorKeyChange(addDays(anchorKey, delta * 7));
    } else if (period === 'month') {
      const dt = parseDateKey(anchorKey);
      const shifted = new Date(dt.getFullYear(), dt.getMonth() + delta, 1, 12, 0, 0, 0);
      onAnchorKeyChange(
        `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}-01`,
      );
    } else if (period === 'year') {
      const dt = parseDateKey(anchorKey);
      onAnchorKeyChange(`${dt.getFullYear() + delta}-01-01`);
    }
  };

  const recordUnit = useMemo(() => {
    if (habit.type === 'quit' || stats.group === 'binary') return t('daysUnit');
    if (habit.type === 'mood') return '/ 100';
    if (habit.type === 'weight') return 'kg';
    return displayHabitUnit(habit.unit, habit.unitPlural, 2, lang);
  }, [habit.type, habit.unit, habit.unitPlural, stats.group, t, lang]);

  const useHoursDisplay =
    stats.group === 'cumulative' &&
    isHoursUnit(habit.unit) &&
    (hasFractionalMinutes(habit.target) || (habit.target > 0 && habit.target < 1));

  const deltaColorClass =
    stats.period === 'day'
      ? 'text-[var(--text-muted)]'
      : stats.comparison.sentiment === 'positive'
        ? 'text-[var(--success)]'
        : stats.comparison.sentiment === 'negative'
          ? 'text-[var(--destructive)]'
          : 'text-[var(--text-muted)]';

  const comparisonLine =
    stats.period === 'day' ? stats.dayReferenceText : stats.comparison.formattedText;

  return (
    <div className="space-y-4">
      {/* 1. Segmented Period Selector */}
      <SegmentedControl
        value={period}
        onValueChange={onPeriodChange}
        size="sm"
        className="w-full"
        itemClassName="px-1.5 sm:px-3 sm:text-[13px]"
        options={[
          { value: 'all', label: t('statsPeriodAll') },
          { value: 'year', label: t('statsPeriodYear') },
          { value: 'month', label: t('statsPeriodMonth') },
          { value: 'week', label: t('statsPeriodWeek') },
          { value: 'day', label: t('statsPeriodDay') },
        ]}
      />

      {/* 2. Period Label + Navigator */}
      <div className="flex items-center justify-between gap-3">
        <div className="text-[15px] font-semibold tracking-[-0.01em] truncate">
          {stats.bounds.label}
        </div>
        {period !== 'all' ? (
          <div className="h-9 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] inline-flex items-center p-1 gap-0.5 shrink-0">
            <IconButton
              variant="ghost"
              size="xs"
              onClick={() => shiftAnchor(-1)}
              aria-label={t('prevWeek')}
              className="hover:bg-[var(--bg-surface)]"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onAnchorKeyChange(todayKey)}
              className="px-3 h-7 text-xs"
            >
              {t('today')}
            </Button>
            <IconButton
              variant="ghost"
              size="xs"
              onClick={() => shiftAnchor(1)}
              aria-label={t('nextWeek')}
              className="hover:bg-[var(--bg-surface)]"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
            </IconButton>
          </div>
        ) : null}
      </div>

      {/* 3. Headline Metric + Comparison Delta */}
      <div className="space-y-0.5">
        <div className="flex items-baseline gap-1.5">
          <span className="text-3xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
            {stats.headlineValue}
          </span>
          {stats.headlineUnit ? (
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              {stats.headlineUnit}
            </span>
          ) : null}
        </div>
        {comparisonLine ? (
          <div className={`text-xs font-medium tabular-nums ${deltaColorClass}`}>
            {comparisonLine}
          </div>
        ) : null}
      </div>

      {/* 4. Single Chart Card (omitted on Day / empty charts handled frameless inside) */}
      <PeriodStatsChart
        chartKind={stats.chartKind}
        hasChartData={stats.hasChartData}
        chartPoints={stats.chartPoints}
        xAxisTicks={stats.xAxisTicks}
        yAxisDomain={stats.yAxisDomain}
        yAxisTicks={stats.yAxisTicks}
        goalLineValue={stats.goalLineValue}
        hasPreviousData={stats.comparison.hasPreviousData}
        hasComparisonPeriod={stats.comparison.hasComparisonPeriod}
        unitSuffix={stats.unitSuffix}
        valueFormatter={
          useHoursDisplay
            ? (v) => formatHoursCompact(v, lang, habit.target)
            : undefined
        }
        connectNulls={stats.group === 'average'}
      />

      {/* 5. Horizontal KPI Card Strip */}
      <KpiCardStrip kpis={stats.kpis} />

      {/* 6. Habit Records ("Kỷ lục thói quen") */}
      {!hideRecords ? (
        <div className="pt-2 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                {t('statsRecordsTitle')}
              </h2>
              <HelpBubble
                variant="pill"
                helpText={t('statsRecordsHelp')}
                ariaLabel={t('statsRecordsTitle')}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            <Card className="lg:col-span-8 px-4 py-4 text-center lg:text-left lg:flex lg:items-center lg:justify-between">
              <div>
                <div className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('statsLongestStreak')}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums hidden lg:block">
                  {stats.records.longestRun && stats.records.longestStreak > 0
                    ? `(${formatDateDMY(stats.records.longestRun.startKey)} - ${formatDateDMY(stats.records.longestRun.endKey)})`
                    : t('statsNoStreakYet')}
                </div>
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1.5 lg:mt-0">
                {stats.records.longestStreak}{' '}
                <span className="text-sm font-medium text-[var(--text-secondary)]">
                  {t('daysUnit')}
                </span>
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums lg:hidden">
                {stats.records.longestRun && stats.records.longestStreak > 0
                  ? `(${formatDateDMY(stats.records.longestRun.startKey)} - ${formatDateDMY(stats.records.longestRun.endKey)})`
                  : t('statsNoStreakYet')}
              </div>
            </Card>

            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={onOpenAllStreaks}
              className="lg:col-span-4 w-full h-11 lg:h-auto px-5"
            >
              {habit.type === 'quit' ? (
                <Ban className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <Flame className="w-4 h-4 fill-current" />
              )}
              <span>{t('statsViewAllStreaks')}</span>
            </Button>
          </div>

          <div className="h-px bg-[var(--border-subtle)]" />

          {/* 4 Period Record Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3">
            <Card className="px-4 py-4 text-center">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('statsDailyRecord')}
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1.5">
                {stats.records.bestDayVal > 0 ? (
                  <>
                    {formatStatNumber(stats.records.bestDayVal)}{' '}
                    <span className="text-sm font-medium text-[var(--text-secondary)]">
                      {habit.type === 'weight'
                        ? 'kg'
                        : habit.type === 'mood'
                          ? '/ 100'
                          : recordUnit}
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                {stats.records.bestDayKey
                  ? t('statsRecordDateLabel', { val: formatDateDMY(stats.records.bestDayKey) })
                  : t('statsNoRecordYet')}
              </div>
            </Card>

            <Card className="px-4 py-4 text-center">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('statsWeeklyRecord')}
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1.5">
                {stats.records.bestWeekVal > 0 ? (
                  <>
                    {formatStatNumber(stats.records.bestWeekVal)}{' '}
                    <span className="text-sm font-medium text-[var(--text-secondary)]">
                      {recordUnit}
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                {stats.records.bestWeekMon
                  ? t('statsRecordWeekLabel', {
                      val: `${formatDateDMY(stats.records.bestWeekMon)} - ${formatDateDMY(addDays(stats.records.bestWeekMon, 6))}`,
                    })
                  : t('statsNoRecordYet')}
              </div>
            </Card>

            <Card className="px-4 py-4 text-center">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('statsMonthlyRecord')}
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1.5">
                {stats.records.bestMonthVal > 0 ? (
                  <>
                    {formatStatNumber(stats.records.bestMonthVal)}{' '}
                    <span className="text-sm font-medium text-[var(--text-secondary)]">
                      {recordUnit}
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                {stats.records.bestMonthYm
                  ? (() => {
                      const [y, m] = stats.records.bestMonthYm.split('-').map(Number);
                      return t('statsRecordMonthLabel', {
                        val: formatMonthYear(y, (m || 1) - 1, lang),
                      });
                    })()
                  : t('statsNoRecordYet')}
              </div>
            </Card>

            <Card className="px-4 py-4 text-center">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('statsYearlyRecord')}
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1.5">
                {stats.records.bestYearVal > 0 ? (
                  <>
                    {formatStatNumber(stats.records.bestYearVal)}{' '}
                    <span className="text-sm font-medium text-[var(--text-secondary)]">
                      {recordUnit}
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                {stats.records.bestYearKey
                  ? t('statsRecordYearLabel', { val: stats.records.bestYearKey })
                  : t('statsNoRecordYet')}
              </div>
            </Card>
          </div>

          {/* 4 Peak Activity Insight Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3 pt-1">
            <Card className="px-4 py-4 text-center">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('statsPeakHourTitle')}
              </div>
              <div className="text-xl font-bold tabular-nums mt-1.5">
                {stats.records.bestHour >= 0
                  ? `${String(stats.records.bestHour).padStart(2, '0')}:00 - ${String((stats.records.bestHour + 1) % 24).padStart(2, '0')}:00`
                  : '—'}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                {stats.records.bestHour >= 0
                  ? t('statsAvgHourly', {
                      val: formatStatNumber(stats.records.bestHourAvg),
                      unit: recordUnit,
                    })
                  : t('statsNoRecordYet')}
              </div>
            </Card>

            <Card className="px-4 py-4 text-center">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('statsPeakWeekdayTitle')}
              </div>
              <div className="text-xl font-bold mt-1.5">
                {stats.records.bestWeekday >= 0
                  ? lang === 'vi'
                    ? VI_FULL_WEEKDAYS[stats.records.bestWeekday]
                    : EN_FULL_WEEKDAYS[stats.records.bestWeekday]
                  : '—'}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                {stats.records.bestWeekday >= 0
                  ? t('statsAvgDaily', {
                      val: formatStatNumber(stats.records.bestWeekdayAvg),
                      unit: recordUnit,
                    })
                  : t('statsNoRecordYet')}
              </div>
            </Card>

            <Card className="px-4 py-4 text-center">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('statsPeakMonthWeekTitle')}
              </div>
              <div className="text-xl font-bold mt-1.5">
                {stats.records.bestMonthWeekIdx >= 0
                  ? t('statsWeekNum', { n: stats.records.bestMonthWeekIdx + 1 })
                  : '—'}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                {stats.records.bestMonthWeekIdx >= 0
                  ? t('statsAvgWeekly', {
                      val: formatStatNumber(stats.records.bestMonthWeekAvg),
                      unit: recordUnit,
                    })
                  : t('statsNoRecordYet')}
              </div>
            </Card>

            <Card className="px-4 py-4 text-center">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {t('statsPeakYearMonthTitle')}
              </div>
              <div className="text-xl font-bold mt-1.5">
                {stats.records.bestCalMonth0 >= 0
                  ? lang === 'vi'
                    ? t('statsMonthNum', { n: stats.records.bestCalMonth0 + 1 })
                    : EN_FULL_MONTHS[stats.records.bestCalMonth0]
                  : '—'}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                {stats.records.bestCalMonth0 >= 0
                  ? t('statsAvgMonthly', {
                      val: formatStatNumber(stats.records.bestCalMonthAvg),
                      unit: recordUnit,
                    })
                  : t('statsNoRecordYet')}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {/* Quit Reset History */}
      {!hideRecords && habit.type === 'quit' ? (
        <div className="space-y-2 pt-2">
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            {t('quitHistoryTitle', { count: resetHistory.length })}
          </div>
          {resetHistory.length === 0 ? (
            <EmptyState compact description={t('quitHistoryEmpty')} />
          ) : (
            <div className="space-y-1.5">
              {resetHistory.map((item) => (
                <Card
                  key={item.id}
                  className="rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-none"
                >
                  <div className="min-w-0">
                    <div
                      className="text-xs font-semibold tabular-nums"
                      aria-label={t('keptForDuration', {
                        duration: formatElapsedAriaLabel(Math.max(0, item.value) * 1000, lang),
                      })}
                    >
                      {t('keptForDuration', {
                        duration: formatElapsedFromSeconds(item.value),
                      })}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {item.dateKey} {item.note ? `· ${item.note}` : ''}
                    </div>
                  </div>
                  {!isReadOnly && onDeleteEntry ? (
                    <IconButton
                      variant="ghost"
                      size="xs"
                      onClick={() => onDeleteEntry(item.id)}
                      title={t('deleteRecord')}
                      aria-label={t('deleteRecord')}
                      className="text-[var(--text-muted)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>
                  ) : null}
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
