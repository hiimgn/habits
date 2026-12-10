import { useMemo } from 'react';
import { Check, Plus } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { MeasureLineChart } from '@/components/measure/MeasureLineChart';
import {
  MeasurePeriodNavigator,
  MeasurePeriodSelector,
} from '@/components/measure/MeasurePeriodControls';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import {
  computeWeightStats,
  formatWeightDisplay,
  shiftMeasurePeriodAnchor,
  type MeasurePeriod,
} from '@/lib/weightStats';
import type { Habit, HabitEntry } from '@/types/habit';

interface WeightTrackTabProps {
  habit: Habit;
  entries: readonly HabitEntry[];
  period: MeasurePeriod;
  anchorDateKey: string;
  todayKey: string;
  dayRolloverHour?: number;
  isReadOnly?: boolean;
  onPeriodChange: (next: MeasurePeriod) => void;
  onAnchorDateChange: (next: string) => void;
  onSetTarget?: () => void;
  onOpenWeightEntry?: () => void;
}

/**
 * Rebuilt "Theo dõi" tab for Weight habits:
 * 1. 5-period SegmentedControl (All | Year | Month | Week | Day)
 * 2. Period navigator (< | Today | >)
 * 3. Weight line chart
 * 4. Goal progress card (or Set target prompt)
 * 5. Period statistics 2x2 grid (Avg, Delta, Min, Max)
 * 6. Log weight entry button
 */
export function WeightTrackTab({
  habit,
  entries,
  period,
  anchorDateKey,
  todayKey,
  dayRolloverHour = 0,
  isReadOnly = false,
  onPeriodChange,
  onAnchorDateChange,
  onSetTarget,
  onOpenWeightEntry,
}: WeightTrackTabProps) {
  const { lang, t } = useI18n();
  const unit = habit.unit || 'kg';
  const targetKg =
    habit.weightGoalEnabled &&
    typeof habit.weightGoalKg === 'number' &&
    Number.isFinite(habit.weightGoalKg)
      ? habit.weightGoalKg
      : null;

  const stats = useMemo(
    () =>
      computeWeightStats({
        entries,
        habitId: habit.id,
        period,
        anchorDateKey,
        todayKey,
        targetKg,
        dayRolloverHour,
        lang,
        unit,
      }),
    [entries, habit.id, period, anchorDateKey, todayKey, targetKg, dayRolloverHour, lang, unit],
  );

  const deltaColorClass =
    stats.delta === null
      ? 'text-[var(--text-muted)]'
      : stats.deltaSentiment === 'good'
        ? 'text-[var(--success)]'
        : stats.deltaSentiment === 'bad'
          ? 'text-[var(--destructive)]'
          : 'text-[var(--text-secondary)]';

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

      <MeasureLineChart
        points={stats.chartPoints}
        xAxisTicks={stats.xAxisTicks}
        hasData={stats.hasPeriodData}
        seriesLabel={t('weightChartSeriesLabel')}
        unit={unit}
        emptyText={t('weightChartEmpty')}
        valueFormatter={(v) => formatWeightDisplay(v, lang, unit)}
      />

      {/* Goal Progress or Current + Set Target */}
      <Card className="p-3.5 sm:p-4">
        {stats.goalProgress ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 items-start">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {t('weightCurrentLabel')}
                </div>
                <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)] mt-0.5 truncate">
                  {stats.current ? stats.current.formattedWithUnit : '—'}
                </div>
                {stats.current ? (
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5 truncate">
                    {stats.current.dateTimeLabel}
                  </div>
                ) : null}
              </div>

              <div className="min-w-0 text-center">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {stats.goalProgress.isReached
                    ? t('weightReachedLabel')
                    : t('weightRemainingLabel')}
                </div>
                <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)] mt-0.5 inline-flex items-center justify-center gap-1">
                  {stats.goalProgress.isReached ? (
                    <>
                      <Check
                        className="w-4 h-4 text-[var(--success)] shrink-0"
                        strokeWidth={2.25}
                      />
                      <span>{t('weightReachedLabel')}</span>
                    </>
                  ) : (
                    <span>{stats.goalProgress.formattedRemaining}</span>
                  )}
                </div>
              </div>

              <div className="min-w-0 text-right">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {t('weightTargetLabel')}
                </div>
                <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)] mt-0.5 truncate">
                  {stats.goalProgress.formattedTarget}
                </div>
              </div>
            </div>

            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(stats.goalProgress.progressPct)}
              className="h-2 w-full rounded-full bg-[var(--bg-surface-2)] overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-[var(--text-primary)] transition-[width] duration-300 ease-out motion-reduce:transition-none"
                style={{ width: `${stats.goalProgress.progressPct}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                {t('weightCurrentLabel')}
              </div>
              <div className="text-[16px] font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
                {stats.current ? stats.current.formattedWithUnit : '—'}
              </div>
              {stats.current ? (
                <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5">
                  {stats.current.dateTimeLabel}
                </div>
              ) : null}
            </div>

            {!isReadOnly && onSetTarget ? (
              <button
                type="button"
                onClick={onSetTarget}
                className="min-h-[44px] px-4 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-95 transition-all cursor-pointer shrink-0"
              >
                {t('weightSetTargetBtn')}
              </button>
            ) : null}
          </div>
        )}
      </Card>

      {/* Period Statistics */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--text-secondary)] px-0.5">
          {t('weightStatsSectionTitle')}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Card className="p-3.5">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              {t('weightStatAvgLabel')}
            </div>
            <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)] mt-1">
              {stats.formattedAvg}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              {t('weightStatDeltaLabel')}
            </div>
            <div className={cn('text-[15px] font-bold tabular-nums mt-1', deltaColorClass)}>
              {stats.deltaText}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              {t('weightStatMinLabel')}
            </div>
            <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)] mt-1">
              {stats.formattedMin}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              {t('weightStatMaxLabel')}
            </div>
            <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)] mt-1">
              {stats.formattedMax}
            </div>
          </Card>
        </div>
      </div>

      {!isReadOnly && onOpenWeightEntry ? (
        <Button
          type="button"
          variant="secondary"
          onClick={onOpenWeightEntry}
          className="w-full min-h-[44px] h-11 rounded-full text-sm font-semibold"
        >
          <Plus className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
          <span>{t('weightEntryBtn')}</span>
        </Button>
      ) : null}
    </div>
  );
}
