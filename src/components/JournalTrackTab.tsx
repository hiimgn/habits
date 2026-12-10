import { useMemo } from 'react';
import { BookOpen, Plus } from 'lucide-react';
import {
  MeasurePeriodNavigator,
  MeasurePeriodSelector,
} from '@/components/measure/MeasurePeriodControls';
import { PeriodStatsChart } from '@/components/stats/PeriodStatsChart';
import { Button, Card } from '@/components/ui';
import { formatGoalPillNumber } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { computeJournalStats } from '@/lib/journalStats';
import { cn } from '@/lib/utils';
import {
  formatMeasureNumber,
  shiftMeasurePeriodAnchor,
  type MeasurePeriod,
} from '@/lib/weightStats';
import type { Habit, HabitEntry } from '@/types/habit';

interface JournalTrackTabProps {
  habit: Habit;
  entries: readonly HabitEntry[];
  period: MeasurePeriod;
  anchorDateKey: string;
  todayKey: string;
  dayRolloverHour?: number;
  nowMs: number;
  isReadOnly?: boolean;
  onPeriodChange: (next: MeasurePeriod) => void;
  onAnchorDateChange: (next: string) => void;
  onWriteNote?: () => void;
  onOpenJournalTab?: () => void;
}

/**
 * Single-panel "Theo dõi" screen for Journal habits inside HabitDetailSheet:
 * 1. MeasurePeriodSelector (All | Year | Month | Week | Day)
 * 2. MeasurePeriodNavigator (< | Today | >)
 * 3. Daily/period bar chart (--chart-line) with optional dashed goal line (--chart-previous)
 * 4. Today's progress bar (words or notes vs habit goal)
 * 5. 2x2 summary grid (Total, Daily avg, Writing days, Current & Best streak)
 * 6. Bottom actions: "Viết ghi chú" + "Mở Nhật ký"
 */
export function JournalTrackTab({
  habit,
  entries,
  period,
  anchorDateKey,
  todayKey,
  dayRolloverHour = 0,
  nowMs,
  isReadOnly = false,
  onPeriodChange,
  onAnchorDateChange,
  onWriteNote,
  onOpenJournalTab,
}: JournalTrackTabProps) {
  const { lang, t } = useI18n();

  const stats = useMemo(
    () =>
      computeJournalStats({
        habit,
        entries,
        period,
        anchorDateKey,
        todayKey,
        dayRolloverHour,
        lang,
        nowMs,
      }),
    [habit, entries, period, anchorDateKey, todayKey, dayRolloverHour, lang, nowMs],
  );

  const goalPeriod = habit.goalPeriod || 'day';
  const periodSuffix =
    goalPeriod === 'week'
      ? ` ${t('periodWeekSuffix')}`
      : goalPeriod === 'month'
        ? ` ${t('periodMonthSuffix')}`
        : goalPeriod === 'year'
          ? ` ${t('periodYearSuffix')}`
          : goalPeriod === 'custom'
            ? ` ${t('periodCustomSuffix', { n: habit.customPeriodDays || 2 })}`
            : '';

  const formattedVal = formatGoalPillNumber(stats.todayProgressValue, lang);
  const formattedTarget = formatGoalPillNumber(stats.todayTarget, lang);

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <MeasurePeriodSelector
          period={period}
          onChange={(next) => {
            onPeriodChange(next);
            onAnchorDateChange(todayKey);
          }}
        />
        <MeasurePeriodNavigator
          window={stats.window}
          onPrev={() =>
            onAnchorDateChange(shiftMeasurePeriodAnchor(period, anchorDateKey, -1, todayKey))
          }
          onNext={() =>
            onAnchorDateChange(shiftMeasurePeriodAnchor(period, anchorDateKey, 1, todayKey))
          }
          onToday={() => onAnchorDateChange(todayKey)}
        />
      </div>

      <PeriodStatsChart
        chartKind="bar"
        hasChartData={stats.hasPeriodData}
        chartPoints={stats.chartPoints}
        xAxisTicks={stats.xAxisTicks}
        yAxisDomain={stats.yAxisDomain}
        goalLineValue={stats.goalLineValue}
        hasPreviousData={false}
        hasComparisonPeriod={false}
        unitSuffix={stats.unitLabel}
        valueFormatter={(v) => `${formatMeasureNumber(v, lang, 0)} ${stats.unitLabel}`}
      />

      {/* Today's progress block */}
      <Card className="p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {goalPeriod === 'day'
              ? t('journalTodayProgressLabel')
              : t('journalPeriodProgressLabel')}
          </span>
          <span className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
            {formattedVal} / {formattedTarget} {stats.unitLabel}
            {periodSuffix}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(stats.todayProgressPct)}
          className="h-2 w-full rounded-full bg-[var(--bg-surface-2)] overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-[var(--text-primary)] transition-[width] duration-300 ease-out motion-reduce:transition-none"
            style={{ width: `${stats.todayProgressPct}%` }}
          />
        </div>
      </Card>

      {/* 2x2 Summary Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            {t('journalStatTotal')}
          </div>
          <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)] mt-1">
            {stats.formattedTotal}
          </div>
        </Card>

        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            {t('journalStatDailyAvg')}
          </div>
          <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)] mt-1">
            {stats.formattedDailyAvg}
          </div>
        </Card>

        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            {t('journalStatActiveDays')}
          </div>
          <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)] mt-1">
            {stats.writingDaysCount} {t('statsDaysUnitShort')}
          </div>
        </Card>

        <Card className="p-3.5">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            {t('journalStatStreaks')}
          </div>
          <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)] mt-1">
            {stats.currentStreak} / {stats.bestStreak} {stats.streakUnitLabel}
          </div>
        </Card>
      </div>

      {/* Bottom Action Buttons */}
      <div
        className={cn(
          'grid gap-2.5 pt-1',
          !isReadOnly && onWriteNote && onOpenJournalTab ? 'grid-cols-2' : 'grid-cols-1',
        )}
      >
        {!isReadOnly && onWriteNote ? (
          <Button
            type="button"
            variant="primary"
            onClick={onWriteNote}
            className="w-full min-h-[44px] h-11 rounded-full text-sm font-semibold"
          >
            <Plus className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span className="truncate">{t('journalWriteNoteBtn')}</span>
          </Button>
        ) : null}

        {onOpenJournalTab ? (
          <Button
            type="button"
            variant="secondary"
            onClick={onOpenJournalTab}
            className="w-full min-h-[44px] h-11 rounded-full text-sm font-semibold"
          >
            <BookOpen className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span className="truncate">{t('journalOpenTabBtn')}</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
