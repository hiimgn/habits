import { useMemo } from 'react';
import { Plus } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { MeasureLineChart } from '@/components/measure/MeasureLineChart';
import {
  MeasurePeriodNavigator,
  MeasurePeriodSelector,
} from '@/components/measure/MeasurePeriodControls';
import { useI18n } from '@/lib/i18n';
import { formatMoodScoreDisplay } from '@/lib/mood';
import { computeMoodStats } from '@/lib/moodStats';
import { cn } from '@/lib/utils';
import { shiftMeasurePeriodAnchor, type MeasurePeriod } from '@/lib/weightStats';
import type { Habit, HabitEntry } from '@/types/habit';

interface MoodTrackTabProps {
  habit: Habit;
  entries: readonly HabitEntry[];
  period: MeasurePeriod;
  anchorDateKey: string;
  todayKey: string;
  dayRolloverHour?: number;
  isReadOnly?: boolean;
  onPeriodChange: (next: MeasurePeriod) => void;
  onAnchorDateChange: (next: string) => void;
  onOpenMoodEntry?: () => void;
}

const MOOD_Y_DOMAIN: [number, number] = [0, 100];
const MOOD_Y_TICKS = [0, 20, 40, 60, 80, 100];
const MOOD_BAND_REFERENCE_LINES = [20, 40, 60, 80];

/**
 * Rebuilt "Theo dõi" tab for Mood habits:
 * 1. 5-period SegmentedControl (All | Year | Month | Week | Day)
 * 2. Period navigator (< | Today | >)
 * 3. Mood line chart (Y fixed 0–100 with dashed band thresholds)
 * 4. "Hiện tại" block (latest score · band + relative time + date/time)
 * 5. Period statistics (Trung bình + Chênh lệch vs immediately preceding period)
 * 6. 5-band distribution in period
 * 7. Factors grouped by mood band (top 5, hidden when none logged)
 * 8. Log mood CTA button
 */
export function MoodTrackTab({
  habit,
  entries,
  period,
  anchorDateKey,
  todayKey,
  dayRolloverHour = 0,
  isReadOnly = false,
  onPeriodChange,
  onAnchorDateChange,
  onOpenMoodEntry,
}: MoodTrackTabProps) {
  const { lang, t } = useI18n();

  const stats = useMemo(
    () =>
      computeMoodStats({
        entries,
        habit,
        period,
        anchorDateKey,
        todayKey,
        dayRolloverHour,
        lang,
      }),
    [entries, habit, period, anchorDateKey, todayKey, dayRolloverHour, lang],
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
        seriesLabel={t('moodChartSeriesLabel')}
        emptyText={t('weightChartEmpty')}
        yDomainOverride={MOOD_Y_DOMAIN}
        yTicksOverride={MOOD_Y_TICKS}
        referenceLines={MOOD_BAND_REFERENCE_LINES}
        yAxisTickFormatter={(v) => String(Math.round(v))}
        valueFormatter={(v) => formatMoodScoreDisplay(v, lang)}
      />

      {/* Hiện tại */}
      <Card className="p-3.5 sm:p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              {t('weightCurrentLabel')}
            </div>
            <div className="text-[16px] font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
              {stats.current ? stats.current.formattedScore : '—'}
            </div>
            {stats.current && stats.current.factorLabels.length > 0 ? (
              <div className="text-xs text-[var(--text-secondary)] truncate mt-1">
                {stats.current.factorLabels.join(', ')}
              </div>
            ) : null}
          </div>

          {stats.current ? (
            <div className="text-right shrink-0">
              <div className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                {stats.current.relativeTimeLabel}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5">
                {stats.current.dateTimeLabel}
              </div>
            </div>
          ) : null}
        </div>
      </Card>

      {/* Period Statistics: Trung bình & Chênh lệch */}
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
        </div>
      </div>

      {/* 5-Band Distribution */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--text-secondary)] px-0.5">
          {t('moodDistributionTitle')}
        </div>
        <Card className="p-3.5 sm:p-4 space-y-2.5">
          {stats.bandDistribution.map((row) => (
            <div key={row.band.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">{row.label}</span>
                <span className="text-[var(--text-secondary)] tabular-nums">
                  {row.count} ({row.pct}%)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--text-primary)] transition-[width] duration-300 ease-out motion-reduce:transition-none"
                  style={{ width: `${row.pct}%` }}
                />
              </div>
            </div>
          ))}
        </Card>
      </div>

      {/* Factors grouped by mood band (only bands with >= 1 factor) */}
      {stats.factorsByBand.length > 0 ? (
        <div className="space-y-2.5">
          {stats.factorsByBand.map((group) => (
            <Card key={group.band.id} className="p-3.5 sm:p-4 space-y-2.5">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                {t('moodFactorsByBandTitle', { band: group.bandLabel })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {group.items.map((item) => (
                  <span
                    key={item.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-1 text-xs text-[var(--text-primary)] tabular-nums"
                  >
                    <span className="font-medium">{item.label}</span>
                    <span className="text-[var(--text-muted)]">
                      {item.count} ({item.pct}%)
                    </span>
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {!isReadOnly && onOpenMoodEntry ? (
        <Button
          type="button"
          variant="secondary"
          onClick={onOpenMoodEntry}
          className="w-full min-h-[44px] h-11 rounded-full text-sm font-semibold"
        >
          <Plus className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
          <span>{t('moodEntryBtn')}</span>
        </Button>
      ) : null}
    </div>
  );
}
