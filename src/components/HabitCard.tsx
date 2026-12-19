import { memo, useEffect, useId, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  FastForward,
  Flame,
  NotebookPen,
  Pause,
  Plus,
  RotateCw,
  Scale,
  Smile,
  X,
} from 'lucide-react';
import { YearlyHeatmapGrid } from '@/components/YearlyHeatmapGrid';
import {
  ChipBadge,
  SegmentedProgressBorder,
  SlidingPillTrack,
  getIntensityBarStyle,
} from '@/components/app';
import { Card } from '@/components/ui';
import {
  formatCardTimeProgressParts,
  getHabitPeriodTotal,
  getHabitStartDateKey,
  getIntensityLevel,
  getLatestMeasureOnOrBefore,
  getMeasureIntensity,
  getMonthCalendarGrid,
  getQuitDayIntensity,
  getQuitElapsedMs,
  getYearWeekColumns,
  isHabitGoalSatisfied,
  isHabitQuitPaused,
  isTargetHabit,
  parseDateKey,
  type SkipMode,
  type WeekDayInfo,
} from '@/lib/date';
import {
  formatElapsedAriaLabel,
  formatElapsedTwoLines,
} from '@/lib/elapsed';
import { isHabitCompletedInPeriod, isHabitNamePillDimmed } from '@/lib/grouping';
import { displayHabitName, displayHabitUnit, useI18n } from '@/lib/i18n';
import { getLatestMoodEntry, getLatestWeightEntry } from '@/lib/measureRecords';
import { formatMoodScoreDisplay } from '@/lib/mood';
import { computeMoodMiniSparkline } from '@/lib/moodStats';
import { getProgressRingState } from '@/lib/progressRing';
import { useLongPress } from '@/lib/useLongPress';
import { cn } from '@/lib/utils';
import {
  computeWeightMiniSparkline,
  formatRelativeDaysLabel,
  formatWeightDisplay,
} from '@/lib/weightStats';
import type { Habit, HabitEntry, ViewMode } from '@/types/habit';

interface HabitCardProps {
  habit: Habit;
  viewMode: ViewMode;
  weekDays: WeekDayInfo[];
  selectedDateKey: string;
  todayKey: string;
  dayRolloverHour?: number;
  isFuture: boolean;
  quitLines: { line1: string; line2?: string; ariaLabel?: string } | null;
  totalsByDate: Map<string, number>;
  quitResetDates: Set<string>;
  measureByDate: Map<string, number>;
  habitEntries: HabitEntry[];
  streak: number;
  skipMode?: SkipMode;
  isTimerRunningHere: boolean;
  onSelectHabit: (habit: Habit) => void;
  onSelectDateKey: (dateKey: string) => void;
  onQuickAction: (habit: Habit) => void;
  onLongPressHabit?: (habit: Habit, anchor: HTMLElement) => void;
}

function LiveQuitSubtitle({
  habit,
  isTodaySelected,
  fallbackLines,
  lang,
}: {
  habit: Habit;
  isTodaySelected: boolean;
  fallbackLines: { line1: string; line2?: string; ariaLabel?: string };
  lang: 'vi' | 'en';
}) {
  const [tickMs, setTickMs] = useState(() => Date.now());
  const shouldTick1s =
    isTodaySelected &&
    Boolean(habit.quitStartedAt) &&
    !isHabitQuitPaused(habit, tickMs) &&
    getQuitElapsedMs(habit, tickMs) < 86_400_000;

  useEffect(() => {
    if (!shouldTick1s) return;
    let timeoutId: number | null = null;
    let cancelled = false;
    const schedule = () => {
      if (cancelled) return;
      const now = Date.now();
      const elapsedMs = getQuitElapsedMs(habit, now);
      if (elapsedMs >= 86_400_000) return;
      const delay = Math.max(100, 1000 - (elapsedMs % 1000) + 15);
      timeoutId = window.setTimeout(() => {
        if (cancelled) return;
        setTickMs(Date.now());
        schedule();
      }, delay);
    };
    schedule();
    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [shouldTick1s, habit]);

  const lines = useMemo(() => {
    if (!shouldTick1s) return fallbackLines;
    const elapsedMs = getQuitElapsedMs(habit, tickMs);
    const live = formatElapsedTwoLines(elapsedMs);
    return {
      line1: live.line1,
      line2: live.line2,
      ariaLabel: formatElapsedAriaLabel(elapsedMs, lang),
    };
  }, [shouldTick1s, habit, tickMs, fallbackLines, lang]);

  return (
    <div
      className="text-right text-[12px] font-medium leading-[1.25] tabular-nums"
      aria-label={lines.ariaLabel}
    >
      <div className="text-[var(--text-primary)]">{lines.line1}</div>
      <div
        aria-hidden={!lines.line2 ? 'true' : undefined}
        className="text-[var(--text-secondary)] min-h-[1.25em]"
      >
        {lines.line2 || '\u00A0'}
      </div>
    </div>
  );
}

/**
 * Monochrome Habit Card supporting all 4 display modes:
 * - compact: top row only
 * - weekly: 7-bar weekday strip
 * - monthly: 7-column full-month bar calendar
 * - yearly: 52–53 week full-year heatmap strip
 */
export const HabitCard = memo(function HabitCard({
  habit,
  viewMode,
  weekDays,
  selectedDateKey,
  todayKey,
  dayRolloverHour = 0,
  isFuture,
  quitLines,
  totalsByDate,
  quitResetDates,
  measureByDate,
  habitEntries,
  streak,
  skipMode,
  isTimerRunningHere,
  onSelectHabit,
  onSelectDateKey,
  onQuickAction,
  onLongPressHabit,
}: HabitCardProps) {
  const { lang, t } = useI18n();
  const { handlers: longPressHandlers, consumeLongPressClick } = useLongPress({
    disabled: !onLongPressHabit,
    onLongPress: (anchor) => onLongPressHabit?.(habit, anchor),
  });
  const sparklineGradId = useId().replace(/:/g, '');
  const goalType = habit.goalType || 'positive';
  const targetBased = isTargetHabit(habit);
  const periodValue = getHabitPeriodTotal(habit, totalsByDate, selectedDateKey);
  const target =
    goalType === 'negative'
      ? Math.max(0, habit.target)
      : habit.target > 0
        ? habit.target
        : 1;
  const startDateKey = getHabitStartDateKey(habit, dayRolloverHour);
  const isValidCardDate =
    goalType === 'negative'
      ? selectedDateKey <= todayKey && selectedDateKey >= startDateKey
      : selectedDateKey <= todayKey;
  const ringState = targetBased
    ? getProgressRingState(habit, periodValue, { isValidDate: isValidCardDate, lang })
    : null;
  const effectiveMeasureRefDateKey = isFuture ? todayKey : selectedDateKey;
  const latestWeightEntry = useMemo(
    () =>
      habit.type === 'weight'
        ? getLatestWeightEntry(habitEntries, habit.id, effectiveMeasureRefDateKey)
        : null,
    [habit.type, habit.id, habitEntries, effectiveMeasureRefDateKey],
  );
  const latestWeight = latestWeightEntry
    ? { dateKey: latestWeightEntry.dateKey, value: latestWeightEntry.value }
    : habit.type === 'weight'
      ? getLatestMeasureOnOrBefore(measureByDate, effectiveMeasureRefDateKey)
      : null;
  const latestMoodEntry = useMemo(
    () =>
      habit.type === 'mood'
        ? getLatestMoodEntry(habitEntries, habit.id, effectiveMeasureRefDateKey)
        : null,
    [habit.type, habit.id, habitEntries, effectiveMeasureRefDateKey],
  );
  const latestMood = latestMoodEntry
    ? { dateKey: latestMoodEntry.dateKey, value: latestMoodEntry.value }
    : habit.type === 'mood'
      ? getLatestMeasureOnOrBefore(measureByDate, effectiveMeasureRefDateKey)
      : null;
  const weightSparkline = useMemo(
    () =>
      habit.type === 'weight' && viewMode !== 'compact'
        ? computeWeightMiniSparkline(
            habitEntries,
            habit.id,
            effectiveMeasureRefDateKey,
            30,
            dayRolloverHour,
          )
        : null,
    [habit.type, viewMode, habitEntries, habit.id, effectiveMeasureRefDateKey, dayRolloverHour],
  );
  const moodSparkline = useMemo(
    () =>
      habit.type === 'mood' && viewMode !== 'compact'
        ? computeMoodMiniSparkline(
            habitEntries,
            habit.id,
            effectiveMeasureRefDateKey,
            30,
            dayRolloverHour,
          )
        : null,
    [habit.type, viewMode, habitEntries, habit.id, effectiveMeasureRefDateKey, dayRolloverHour],
  );

  const measureStreakTooltipKey =
    habit.goalPeriod === 'week'
      ? 'measureStreakWeekTooltip'
      : habit.goalPeriod === 'month'
        ? 'measureStreakMonthTooltip'
        : habit.goalPeriod === 'year'
          ? 'measureStreakYearTooltip'
          : habit.goalPeriod === 'custom'
            ? 'measureStreakCustomTooltip'
            : 'measureStreakDayTooltip';

  const isCompleted =
    habit.type === 'mood' || habit.type === 'weight'
      ? isHabitCompletedInPeriod(habit, habitEntries, selectedDateKey, {
          totalsByDate,
          measureByDate,
        })
      : habit.type !== 'quit' && isHabitGoalSatisfied(habit, periodValue);

  const isPillDimmed = isHabitNamePillDimmed(habit, periodValue);

  const isQuitDimmed = habit.type === 'quit' && selectedDateKey !== todayKey;
  const actionDimmed = isFuture || isQuitDimmed;

  const selectedParsed = parseDateKey(selectedDateKey);
  const selectedYear = selectedParsed.getFullYear();
  const selectedMonth0 = selectedParsed.getMonth();

  const monthGrid = useMemo(
    () => (viewMode === 'monthly' ? getMonthCalendarGrid(selectedYear, selectedMonth0) : []),
    [viewMode, selectedYear, selectedMonth0],
  );
  const yearCols = useMemo(
    () => (viewMode === 'yearly' ? getYearWeekColumns(selectedYear) : []),
    [viewMode, selectedYear],
  );

  const getCellIntensity = (dateKey: string): 0 | 1 | 2 | 3 | 4 => {
    if (dateKey > todayKey) return 0;
    if (habit.type === 'quit') {
      return getQuitDayIntensity(habit, dateKey, todayKey, quitResetDates, habitEntries);
    }
    if (habit.type === 'mood' || habit.type === 'weight') {
      return getMeasureIntensity(habit.type, measureByDate.get(dateKey));
    }
    const val = totalsByDate.get(dateKey) || 0;
    if (goalType === 'negative') {
      return val <= target + 1e-6 ? 4 : 1;
    }
    if ((habit.goalPeriod || 'day') !== 'day') {
      const perDayStep = Math.max(1e-6, habit.stepAmount && habit.stepAmount > 0 ? habit.stepAmount : 1);
      return getIntensityLevel(val / perDayStep);
    }
    return getIntensityLevel(val / Math.max(1e-6, target));
  };

  const unitLabel = displayHabitUnit(
    habit.unit,
    habit.unitPlural,
    habit.target,
    lang,
  );

  return (
    <Card
      {...longPressHandlers}
      onContextMenu={(e) => {
        // Right-click on desktop, and the native long-press menu on touch devices.
        if (!onLongPressHabit) return;
        e.preventDefault();
        onLongPressHabit(habit, e.currentTarget);
      }}
      onClick={() => {
        if (consumeLongPressClick()) return;
        onSelectHabit(habit);
      }}
      className={cn(
        'hover:border-[var(--border-strong)]/80 transition-colors overflow-hidden cursor-pointer',
        viewMode === 'compact' ? 'px-3.5 py-2.5' : 'p-3.5',
      )}
    >
      {/* Top Row */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (consumeLongPressClick()) return;
            onSelectHabit(habit);
          }}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
        >
          <span
            className={cn(
              'inline-flex items-center rounded-full px-3.5 py-1.5 text-[13px] font-semibold leading-none tracking-[-0.01em] truncate max-w-[148px] sm:max-w-[230px] group-hover:opacity-90 transition-[background-color,color,opacity] duration-300 ease-out motion-reduce:transition-none',
              isPillDimmed
                ? 'bg-[var(--bar-1)] text-[var(--text-primary)]'
                : 'bg-[var(--pill-bg)] text-[var(--pill-fg)]',
            )}
          >
            {displayHabitName(habit.name, lang)}
          </span>

          {habit.type === 'quit' ? (
            <ChipBadge
              variant="default"
              size="sm"
              title={t(
                habit.goalPeriod && habit.goalPeriod !== 'day'
                  ? measureStreakTooltipKey
                  : 'streakTooltip',
                { n: streak },
              )}
              className="bg-[var(--bg-surface-2)] px-2.5 text-[12px] tabular-nums"
            >
              <Ban
                strokeWidth={1.75}
                className={cn(
                  'w-3.5 h-3.5',
                  streak > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                )}
              />
              <span className={streak > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}>
                {streak}
              </span>
            </ChipBadge>
          ) : habit.type === 'mood' ? (
            <ChipBadge
              variant="default"
              size="sm"
              title={t(measureStreakTooltipKey, { n: streak })}
              className="bg-[var(--bg-surface-2)] px-2.5 text-[12px] tabular-nums"
            >
              <Smile
                className={cn(
                  'w-3.5 h-3.5',
                  streak > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                )}
                strokeWidth={1.75}
              />
              <span className={streak > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}>
                {streak}
              </span>
            </ChipBadge>
          ) : habit.type === 'weight' ? (
            <ChipBadge
              variant="default"
              size="sm"
              title={t(measureStreakTooltipKey, { n: streak })}
              className="bg-[var(--bg-surface-2)] px-2.5 text-[12px] tabular-nums"
            >
              <Scale
                className={cn(
                  'w-3.5 h-3.5',
                  streak > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                )}
                strokeWidth={1.75}
              />
              <span className={streak > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}>
                {streak}
              </span>
            </ChipBadge>
          ) : (
            <ChipBadge
              variant="default"
              size="sm"
              title={t(
                habit.goalPeriod && habit.goalPeriod !== 'day'
                  ? measureStreakTooltipKey
                  : 'streakTooltip',
                { n: streak },
              )}
              className="bg-[var(--bg-surface-2)] px-2.5 text-[12px] tabular-nums"
            >
              {habit.type === 'journal' ? (
                <NotebookPen className="w-3 h-3 text-[var(--text-secondary)]" strokeWidth={1.75} />
              ) : null}
              <span className={streak > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}>
                {streak}
              </span>
              <Flame
                strokeWidth={1.75}
                className={cn(
                  'w-3.5 h-3.5',
                  streak > 0 ? 'fill-current text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                )}
              />
            </ChipBadge>
          )}
        </button>

        <div className="flex items-center gap-2.5 shrink-0">
          {habit.type === 'quit' && quitLines ? (
            <LiveQuitSubtitle
              habit={habit}
              isTodaySelected={selectedDateKey === todayKey}
              fallbackLines={quitLines}
              lang={lang}
            />
          ) : habit.type === 'mood' ? (
            latestMood ? (
              <div className="text-right leading-[1.25] tabular-nums">
                <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                  {formatMoodScoreDisplay(latestMood.value, lang)}
                </div>
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {formatRelativeDaysLabel(
                    latestMood.dateKey,
                    effectiveMeasureRefDateKey,
                    lang,
                  )}
                </div>
              </div>
            ) : (
              <span className="text-[12px] font-medium text-[var(--text-muted)]">
                {t('weightCardNoData')}
              </span>
            )
          ) : habit.type === 'weight' ? (
            latestWeight ? (
              <div className="text-right leading-[1.25] tabular-nums">
                <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                  {formatWeightDisplay(latestWeight.value, lang, habit.unit || 'kg')}
                </div>
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {formatRelativeDaysLabel(
                    latestWeight.dateKey,
                    effectiveMeasureRefDateKey,
                    lang,
                  )}
                </div>
              </div>
            ) : (
              <span className="text-[12px] font-medium text-[var(--text-muted)]">
                {t('weightCardNoData')}
              </span>
            )
          ) : (
            <div className="text-right">
              <span
                className={cn(
                  'text-[13px] font-medium tabular-nums',
                  isCompleted ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
                )}
              >
                {(() => {
                  const valueColorClass =
                    goalType === 'negative'
                      ? ringState && ringState.overAmount > 0
                        ? 'text-[var(--destructive)] font-semibold'
                        : ''
                      : ringState && ringState.cycle >= 2
                        ? ringState.badgeTone === 'warning'
                          ? 'text-[var(--warning-text)] font-semibold'
                          : 'text-[var(--progress-over)] font-semibold'
                        : '';
                  const progressParts = formatCardTimeProgressParts(
                    periodValue,
                    habit.target,
                    habit.unit,
                    lang,
                    unitLabel,
                  );
                  return (
                    <>
                      <span
                        className={cn(
                          'transition-colors duration-300 ease-out motion-reduce:transition-none',
                          valueColorClass,
                        )}
                      >
                        {progressParts.valueText}
                      </span>
                      {progressParts.targetSuffix}
                    </>
                  );
                })()}
              </span>
              {skipMode && !isCompleted ? (
                <div className="text-[10px] font-medium text-[var(--text-muted)] leading-none mt-0.5">
                  {skipMode === 'preserve' ? t('skipStatusPreserveBadge') : t('skipStatusFailBadge')}
                </div>
              ) : null}
            </div>
          )}

          {(() => {
            const hasProgressRing = habit.type !== 'quit';
            const segments = ringState ? ringState.segments : 1;
            const measureRatio =
              habit.type === 'mood' || habit.type === 'weight'
                ? isCompleted
                  ? 1
                  : 0
                : 0;

            const showCheckStyle =
              goalType === 'negative' ? false : isCompleted;
            const isNegativeOver =
              goalType === 'negative' && Boolean(ringState && ringState.overAmount > 0);
            const isNegativeAtLimit =
              goalType === 'negative' &&
              Boolean(ringState && ringState.overAmount <= 0 && ringState.remainingRatio <= 0);
            const cardRingLayers =
              showCheckStyle && ringState ? ringState.layers.slice(0, 1) : ringState?.layers;

            return (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickAction(habit);
                }}
                aria-label={t('quickActionAria', { name: displayHabitName(habit.name, lang) })}
                className={cn(
                  'relative w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-[background-color,color,border-color,transform,opacity] duration-300 ease-out motion-reduce:transition-none active:scale-95 cursor-pointer',
                  actionDimmed && 'opacity-40',
                  habit.type === 'timer' &&
                    isTimerRunningHere &&
                    'bg-[var(--pill-bg)] text-[var(--pill-fg)] animate-pulse',
                  habit.type === 'timer' &&
                    !isTimerRunningHere &&
                    (showCheckStyle
                      ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)]'
                      : isNegativeOver
                        ? 'bg-[var(--destructive)]/12 text-[var(--destructive)] hover:bg-[var(--destructive)]/20'
                        : isNegativeAtLimit
                          ? 'bg-[var(--warning)]/12 text-[var(--warning-text)] hover:bg-[var(--warning)]/20'
                          : 'bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'),
                  (habit.type === 'count' ||
                    habit.type === 'journal' ||
                    habit.type === 'mood' ||
                    habit.type === 'weight') &&
                    (showCheckStyle
                      ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)]'
                      : isNegativeOver
                        ? 'bg-[var(--destructive)]/12 text-[var(--destructive)] hover:bg-[var(--destructive)]/20'
                        : isNegativeAtLimit
                          ? 'bg-[var(--warning)]/12 text-[var(--warning-text)] hover:bg-[var(--warning)]/20'
                          : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'),
                  habit.type === 'quit' &&
                    'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                )}
              >
                {hasProgressRing && !isTimerRunningHere ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out motion-reduce:transition-none',
                      isNegativeOver || isNegativeAtLimit ? 'opacity-0' : 'opacity-100',
                    )}
                  >
                    <SegmentedProgressBorder
                      size={44}
                      radius={22}
                      strokeWidth={2.4}
                      segments={segments}
                      ratio={ringState ? undefined : measureRatio}
                      layers={isNegativeOver || isNegativeAtLimit ? [] : cardRingLayers}
                      trackColor={segments > 1 ? 'var(--border-strong)' : 'var(--border-subtle)'}
                      progressColor={showCheckStyle ? 'var(--pill-bg)' : 'var(--text-primary)'}
                      trackOpacity={segments > 1 ? 0.65 : 1}
                      hideTrackWhenComplete
                    />
                  </span>
                ) : null}

                {habit.type === 'quit' ? (
                  <RotateCw className="w-4 h-4 relative z-10" strokeWidth={1.75} />
                ) : habit.type === 'mood' || habit.type === 'weight' ? (
                  isCompleted ? (
                    <Check className="w-5 h-5 stroke-[2.5] relative z-10" />
                  ) : (
                    <Plus className="w-5 h-5 relative z-10" strokeWidth={1.75} />
                  )
                ) : isTimerRunningHere ? (
                  <Pause className="w-4 h-4 fill-current relative z-10" />
                ) : showCheckStyle ? (
                  <Check className="w-5 h-5 stroke-[2.5] relative z-10" />
                ) : skipMode === 'preserve' ? (
                  <FastForward className="w-4 h-4 relative z-10 text-[var(--text-secondary)]" strokeWidth={1.75} />
                ) : skipMode === 'fail' ? (
                  <X className="w-4 h-4 relative z-10 text-[var(--text-muted)]" strokeWidth={1.75} />
                ) : habit.type === 'journal' ? (
                  isNegativeOver ? (
                    <X className="w-5 h-5 relative z-10" strokeWidth={2.25} />
                  ) : (
                    <NotebookPen className="w-4 h-4 relative z-10" strokeWidth={1.75} />
                  )
                ) : (
                  <Plus
                    className={cn(
                      'w-5 h-5 relative z-10 transition-transform duration-300 ease-out motion-reduce:transition-none',
                      isNegativeOver && 'rotate-45 scale-105',
                    )}
                    strokeWidth={isNegativeOver || isNegativeAtLimit ? 2.15 : 1.75}
                  />
                )}
              </button>
            );
          })()}
        </div>
      </div>

      {/* Weight & Mood Cards: 30-day Mini Sparkline replaces 7-bar / month / year grids */}
      {viewMode !== 'compact' &&
      (habit.type === 'weight' || habit.type === 'mood') &&
      (weightSparkline || moodSparkline) ? (
        <div className="mt-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]/50 px-3 py-1.5">
          {(() => {
            const sparkData = habit.type === 'mood' ? moodSparkline! : weightSparkline!;
            const pts = sparkData.nonNullPoints;
            const totalDays = Math.max(2, sparkData.points.length);
            const padX = 6;
            const padY = 6;
            const width = 300;
            const height = 40;
            const innerW = width - padX * 2;
            const innerH = height - padY * 2;
            const minBound = habit.type === 'mood' ? 0 : sparkData.min;
            const maxBound = habit.type === 'mood' ? 100 : sparkData.max;
            const span = maxBound - minBound;

            const coords = pts.map((p) => {
              const x = padX + (p.dayIndex / (totalDays - 1)) * innerW;
              const y =
                span < 1e-6
                  ? height / 2
                  : padY + (1 - (p.value - minBound) / span) * innerH;
              return { x, y };
            });

            let linePath = '';
            let areaPath = '';
            if (coords.length >= 2) {
              const parts: string[] = [`M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`];
              for (let i = 0; i < coords.length - 1; i += 1) {
                const p0 = coords[i];
                const p1 = coords[i + 1];
                const cx = ((p0.x + p1.x) / 2).toFixed(2);
                parts.push(
                  `C ${cx} ${p0.y.toFixed(2)}, ${cx} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
                );
              }
              linePath = parts.join(' ');
              const first = coords[0];
              const last = coords[coords.length - 1];
              areaPath = `${linePath} L ${last.x.toFixed(2)} ${height} L ${first.x.toFixed(2)} ${height} Z`;
            }

            return (
              <svg
                viewBox={`0 0 ${width} ${height}`}
                preserveAspectRatio="none"
                aria-hidden="true"
                className="w-full h-10 block overflow-visible"
              >
                {coords.length >= 2 ? (
                  <>
                    <defs>
                      <linearGradient id={sparklineGradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--chart-line)" stopOpacity={0.16} />
                        <stop offset="100%" stopColor="var(--chart-line)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <path d={areaPath} fill={`url(#${sparklineGradId})`} stroke="none" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="var(--chart-line)"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </>
                ) : coords.length === 1 ? (
                  <line
                    x1={coords[0].x}
                    y1={coords[0].y}
                    x2={coords[0].x + 0.001}
                    y2={coords[0].y}
                    stroke="var(--chart-line)"
                    strokeWidth={7}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ) : (
                  <line
                    x1={padX}
                    y1={height / 2}
                    x2={width - padX}
                    y2={height / 2}
                    stroke="var(--border-strong)"
                    strokeOpacity={0.45}
                    strokeWidth={1.25}
                    strokeDasharray="3 4"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
            );
          })()}
        </div>
      ) : null}

      {/* Mode 2: Weekly 7-bar Strip */}
      {viewMode === 'weekly' && habit.type !== 'weight' && habit.type !== 'mood' ? (
        <SlidingPillTrack
          activeKey={weekDays.some((d) => d.dateKey === selectedDateKey) ? selectedDateKey : null}
          resetKey={weekDays[0]?.dateKey}
          onClick={(e) => e.stopPropagation()}
          className="mt-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]/50 px-2.5 py-2.5 grid grid-cols-7 gap-2 cursor-default"
          pillClassName="z-10 rounded-full bg-transparent ring-1 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface-2)]"
        >
          {weekDays.map((day) => {
            const level = getCellIntensity(day.dateKey);
            const isSelected = day.dateKey === selectedDateKey;

            return (
              <button
                key={day.dateKey}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectDateKey(day.dateKey);
                }}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
                title={day.dateKey}
              >
                <span
                  data-pill-active={isSelected ? 'true' : undefined}
                  style={{ backgroundColor: getIntensityBarStyle(level) }}
                  className="h-4 w-full rounded-full transition-colors block"
                />
                <span
                  className={cn(
                    'text-[11px] leading-none font-medium transition-colors',
                    isSelected ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                  )}
                >
                  {day.shortBottom}
                </span>
              </button>
            );
          })}
        </SlidingPillTrack>
      ) : null}

      {/* Mode 3: Monthly Full-Month 7-Column Bar Calendar */}
      {viewMode === 'monthly' && habit.type !== 'weight' && habit.type !== 'mood' ? (
        <SlidingPillTrack
          activeKey={
            monthGrid.some((c) => c.inMonth && c.dateKey === selectedDateKey)
              ? selectedDateKey
              : null
          }
          resetKey={monthGrid[15]?.dateKey}
          onClick={(e) => e.stopPropagation()}
          className="mt-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]/50 p-2.5 grid grid-cols-7 gap-1.5 cursor-default"
          pillClassName="z-10 rounded-full bg-transparent ring-1 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface-2)]"
        >
          {monthGrid.map((cell) => {
            if (!cell.inMonth) {
              return (
                <div
                  key={cell.dateKey}
                  style={{ backgroundColor: getIntensityBarStyle(0) }}
                  className="h-3 sm:h-3.5 w-full rounded-full opacity-30"
                />
              );
            }
            const level = getCellIntensity(cell.dateKey);
            const isSelected = cell.dateKey === selectedDateKey;
            const isFutureCell = cell.dateKey > todayKey;

            return (
              <button
                key={cell.dateKey}
                type="button"
                data-pill-active={isSelected ? 'true' : undefined}
                onClick={() => onSelectDateKey(cell.dateKey)}
                title={cell.dateKey}
                style={{ backgroundColor: getIntensityBarStyle(level) }}
                className={cn(
                  'h-3 sm:h-3.5 w-full rounded-full transition-colors cursor-pointer block',
                  isFutureCell && 'opacity-45',
                )}
              />
            );
          })}
        </SlidingPillTrack>
      ) : null}

      {/* Mode 4: Yearly Full-Year Heatmap Strip */}
      {viewMode === 'yearly' && habit.type !== 'weight' && habit.type !== 'mood' ? (
        <div className="mt-2.5 -mx-1.5 sm:-mx-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]/50 p-1.5">
          <YearlyHeatmapGrid
            columns={yearCols}
            renderCell={(cell, radiusClass) => {
              if (!cell.inYear) {
                return (
                  <div
                    key={cell.dateKey}
                    style={{ backgroundColor: getIntensityBarStyle(0) }}
                    className={cn('w-full h-full opacity-30', radiusClass)}
                  />
                );
              }
              const isFutureCell = cell.dateKey > todayKey;
              const level = isFutureCell ? 0 : getCellIntensity(cell.dateKey);
              const isSelected = cell.dateKey === selectedDateKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectDateKey(cell.dateKey);
                  }}
                  title={cell.dateKey}
                  style={{ backgroundColor: getIntensityBarStyle(level) }}
                  className={cn(
                    'yearly-cell-btn w-full h-full lg:cursor-pointer block transition-opacity lg:hover:opacity-85',
                    radiusClass,
                    isFutureCell && 'opacity-50',
                    isSelected && 'ring-1 ring-[var(--text-primary)]',
                  )}
                />
              );
            }}
          />
        </div>
      ) : null}
    </Card>
  );
});
