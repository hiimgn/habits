import { useMemo } from 'react';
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
import { SegmentedProgressBorder, getIntensityBarStyle } from '@/components/ui';
import { getAccentContrastText } from '@/lib/colors';
import {
  formatDayMonth,
  formatHoursCompact,
  getHabitPeriodTotal,
  getHabitSegmentCount,
  getIntensityLevel,
  getLatestMeasureOnOrBefore,
  getMeasureIntensity,
  getMonthCalendarGrid,
  getQuitDayIntensity,
  getYearWeekColumns,
  hasFractionalMinutes,
  isHabitGoalSatisfied,
  isHoursUnit,
  parseDateKey,
  type SkipMode,
  type WeekDayInfo,
} from '@/lib/date';
import { displayHabitUnit, useI18n } from '@/lib/i18n';
import { getMoodLabel } from '@/lib/mood';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry, ViewMode } from '@/types/habit';

interface HabitCardProps {
  habit: Habit;
  viewMode: ViewMode;
  weekDays: WeekDayInfo[];
  selectedDateKey: string;
  todayKey: string;
  isFuture: boolean;
  quitLines: { line1: string; line2?: string } | null;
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
}

/**
 * Monochrome HelloHabit-faithful Habit Card supporting all 4 display modes:
 * - compact: top row only
 * - weekly: 7-bar weekday strip
 * - monthly: 7-column full-month bar calendar
 * - yearly: 52–53 week full-year heatmap strip
 */
export function HabitCard({
  habit,
  viewMode,
  weekDays,
  selectedDateKey,
  todayKey,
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
}: HabitCardProps) {
  const { lang, t } = useI18n();
  const goalType = habit.goalType || 'positive';
  const goalPeriod = habit.goalPeriod || 'day';
  const periodValue = getHabitPeriodTotal(habit, totalsByDate, selectedDateKey);
  const target =
    goalType === 'negative'
      ? Math.max(0, habit.target)
      : habit.target > 0
        ? habit.target
        : 1;
  const measureSelectedValue = measureByDate.get(selectedDateKey);
  const latestWeight =
    habit.type === 'weight'
      ? getLatestMeasureOnOrBefore(measureByDate, selectedDateKey)
      : null;

  const isCompleted =
    habit.type === 'mood' || habit.type === 'weight'
      ? measureSelectedValue !== undefined
      : habit.type !== 'quit' && isHabitGoalSatisfied(habit, periodValue);

  const isTargetCompleted =
    (habit.type === 'count' || habit.type === 'timer' || habit.type === 'journal') &&
    goalType === 'positive' &&
    periodValue >= target;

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
    if (goalType === 'none') {
      return val > 0 ? 4 : 0;
    }
    if (goalType === 'negative') {
      return val <= target + 1e-6 ? 4 : 1;
    }
    return getIntensityLevel(val / Math.max(1e-6, target));
  };

  const pillColorStyle = habit.color
    ? {
        backgroundColor: habit.color,
        color: getAccentContrastText(habit.color),
      }
    : undefined;

  const unitLabel = displayHabitUnit(
    habit.unit,
    habit.unitPlural,
    goalType === 'none' ? periodValue : habit.target,
    lang,
  );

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

  const priorityLabel =
    habit.priority === 'high'
      ? t('priorityShortHigh')
      : habit.priority === 'medium'
        ? t('priorityShortMedium')
        : habit.priority === 'low'
          ? t('priorityShortLow')
          : null;

  return (
    <div
      onClick={() => onSelectHabit(habit)}
      className={cn(
        'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]/80 transition-colors overflow-hidden cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.05)]',
        viewMode === 'compact' ? 'px-3.5 py-2.5' : 'p-3.5',
      )}
    >
      {/* Top Row */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectHabit(habit);
          }}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
        >
          <span
            style={pillColorStyle}
            className={cn(
              'inline-flex items-center rounded-full px-3.5 py-1.5 text-[13px] font-semibold leading-none tracking-[-0.01em] truncate max-w-[148px] sm:max-w-[230px] group-hover:opacity-90 transition-opacity',
              !pillColorStyle && 'bg-[var(--pill-bg)] text-[var(--pill-fg)]',
              isTargetCompleted && 'line-through',
            )}
          >
            {habit.name}
          </span>

          {habit.type === 'quit' ? (
            <span
              title={t('quitBadgeTitle')}
              className="inline-flex items-center justify-center rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] shrink-0"
            >
              <Ban className="w-3.5 h-3.5" />
            </span>
          ) : habit.type === 'mood' ? (
            <span
              title={t('moodBadgeTitle')}
              className="inline-flex items-center justify-center rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] shrink-0"
            >
              <Smile className="w-3.5 h-3.5" />
            </span>
          ) : habit.type === 'weight' ? (
            <span
              title={t('weightBadgeTitle')}
              className="inline-flex items-center justify-center rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-secondary)] shrink-0"
            >
              <Scale className="w-3.5 h-3.5" />
            </span>
          ) : (
            <span
              title={t('streakTooltip', { n: streak })}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] px-2.5 py-1 text-[12px] font-semibold tabular-nums shrink-0"
            >
              {habit.type === 'journal' ? (
                <NotebookPen className="w-3 h-3 text-[var(--text-secondary)]" />
              ) : null}
              <span className={streak > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}>
                {streak}
              </span>
              <Flame
                className={cn(
                  'w-3.5 h-3.5',
                  streak > 0 ? 'fill-current text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                )}
              />
            </span>
          )}

          {priorityLabel ? (
            <span className="hidden sm:inline-flex items-center rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] shrink-0">
              {priorityLabel}
            </span>
          ) : null}
        </button>

        <div className="flex items-center gap-2.5 shrink-0">
          {habit.type === 'quit' && quitLines ? (
            <div className="text-right text-[12px] font-medium leading-[1.25] tabular-nums">
              <div className="text-[var(--text-primary)]">{quitLines.line1}</div>
              {quitLines.line2 ? (
                <div className="text-[var(--text-secondary)]">{quitLines.line2}</div>
              ) : null}
            </div>
          ) : habit.type === 'mood' ? (
            <span
              className={cn(
                'text-[13px] font-medium',
                measureSelectedValue !== undefined
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)]',
              )}
            >
              {getMoodLabel(measureSelectedValue, lang)}
            </span>
          ) : habit.type === 'weight' ? (
            latestWeight ? (
              <div className="text-right text-[12px] font-medium leading-[1.25] tabular-nums">
                <div className="text-[var(--text-primary)]">{latestWeight.value} kg</div>
                {latestWeight.dateKey < selectedDateKey ? (
                  <div className="text-[var(--text-muted)]">
                    {formatDayMonth(latestWeight.dateKey)}
                  </div>
                ) : null}
              </div>
            ) : (
              <span className="text-[13px] font-medium text-[var(--text-muted)] tabular-nums">
                — kg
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
                  const useHoursDuration =
                    isHoursUnit(habit.unit) &&
                    (hasFractionalMinutes(habit.target) ||
                      hasFractionalMinutes(periodValue) ||
                      (habit.target > 0 && habit.target < 1));
                  if (useHoursDuration) {
                    return goalType === 'none'
                      ? formatHoursCompact(periodValue, lang)
                      : `${formatHoursCompact(periodValue, lang, habit.target)} / ${formatHoursCompact(habit.target, lang)}${periodSuffix}`;
                  }
                  return goalType === 'none'
                    ? `${periodValue} ${unitLabel}`
                    : `${periodValue} / ${habit.target} ${unitLabel}${periodSuffix}`;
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
            const segments = getHabitSegmentCount(habit);
            const progressRatio =
              habit.type === 'mood' || habit.type === 'weight'
                ? isCompleted
                  ? 1
                  : 0
                : habit.type === 'quit'
                  ? 0
                  : goalType === 'none'
                    ? periodValue > 0
                      ? 1
                      : 0
                    : target === 0
                      ? periodValue === 0
                        ? 1
                        : 1
                      : Math.min(1, Math.max(0, periodValue / Math.max(1e-6, target)));

            const showCheckStyle =
              goalType === 'negative' ? false : isCompleted;

            return (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickAction(habit);
                }}
                aria-label={t('quickActionAria', { name: habit.name })}
                className={cn(
                  'relative w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer',
                  actionDimmed && 'opacity-40',
                  habit.type === 'timer' &&
                    isTimerRunningHere &&
                    'bg-[var(--pill-bg)] text-[var(--pill-fg)] animate-pulse',
                  habit.type === 'timer' &&
                    !isTimerRunningHere &&
                    (showCheckStyle
                      ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)]'
                      : 'bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'),
                  (habit.type === 'count' ||
                    habit.type === 'journal' ||
                    habit.type === 'mood' ||
                    habit.type === 'weight') &&
                    (showCheckStyle
                      ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)]'
                      : 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'),
                  habit.type === 'quit' &&
                    'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                )}
              >
                {hasProgressRing && !isTimerRunningHere ? (
                  <SegmentedProgressBorder
                    size={44}
                    radius={22}
                    strokeWidth={2.4}
                    segments={segments}
                    ratio={progressRatio}
                    trackColor={segments > 1 ? 'var(--border-strong)' : 'var(--border-subtle)'}
                    progressColor={
                      habit.color || (showCheckStyle ? 'var(--pill-bg)' : 'var(--text-primary)')
                    }
                    trackOpacity={segments > 1 ? 0.65 : 1}
                    hideTrackWhenComplete
                  />
                ) : null}

                {habit.type === 'quit' ? (
                  <RotateCw className="w-4 h-4 relative z-10" />
                ) : habit.type === 'mood' ? (
                  <Smile className="w-5 h-5 relative z-10" />
                ) : habit.type === 'weight' ? (
                  isCompleted ? (
                    <Check className="w-5 h-5 stroke-[2.5] relative z-10" />
                  ) : (
                    <Plus className="w-5 h-5 relative z-10" />
                  )
                ) : isTimerRunningHere ? (
                  <Pause className="w-4 h-4 fill-current relative z-10" />
                ) : showCheckStyle ? (
                  <Check className="w-5 h-5 stroke-[2.5] relative z-10" />
                ) : skipMode === 'preserve' ? (
                  <FastForward className="w-4 h-4 relative z-10 text-[var(--text-secondary)]" />
                ) : skipMode === 'fail' ? (
                  <X className="w-4 h-4 relative z-10 text-[var(--text-muted)]" />
                ) : habit.type === 'journal' ? (
                  <NotebookPen className="w-4 h-4 relative z-10" />
                ) : (
                  <Plus className="w-5 h-5 relative z-10" />
                )}
              </button>
            );
          })()}
        </div>
      </div>

      {/* Mode 2: Weekly 7-bar Strip */}
      {viewMode === 'weekly' ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]/50 px-2.5 py-2.5 grid grid-cols-7 gap-2 cursor-default"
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
                  style={{ backgroundColor: getIntensityBarStyle(level) }}
                  className={cn(
                    'h-4 w-full rounded-full transition-all block',
                    isSelected &&
                      'ring-1 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface-2)]',
                  )}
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
        </div>
      ) : null}

      {/* Mode 3: Monthly Full-Month 7-Column Bar Calendar */}
      {viewMode === 'monthly' ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]/50 p-2.5 grid grid-cols-7 gap-1.5 cursor-default"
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
                onClick={() => onSelectDateKey(cell.dateKey)}
                title={cell.dateKey}
                style={{ backgroundColor: getIntensityBarStyle(level) }}
                className={cn(
                  'h-3 sm:h-3.5 w-full rounded-full transition-all cursor-pointer block',
                  isFutureCell && 'opacity-45',
                  isSelected &&
                    'ring-1 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface-2)]',
                )}
              />
            );
          })}
        </div>
      ) : null}

      {/* Mode 4: Yearly Full-Year Heatmap Strip */}
      {viewMode === 'yearly' ? (
        <div className="mt-2.5 -mx-1 sm:mx-0 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]/50 p-1.5 sm:p-2.5">
          <div
            style={{ gridTemplateColumns: `repeat(${yearCols.length}, minmax(0, 1fr))` }}
            className="grid gap-[1px] sm:gap-[2px]"
          >
            {yearCols.map((col, cIdx) => (
              <div key={cIdx} className="flex flex-col gap-[1px] sm:gap-[2px]">
                {col.map((cell) => {
                  if (!cell.inYear) {
                    return (
                      <div
                        key={cell.dateKey}
                        style={{ backgroundColor: getIntensityBarStyle(0) }}
                        className="aspect-square w-full rounded-[1px] sm:rounded-[2px] opacity-30"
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
                        'yearly-cell-btn aspect-square w-full rounded-[1px] sm:rounded-[2px] lg:cursor-pointer block transition-opacity lg:hover:opacity-85',
                        isFutureCell && 'opacity-50',
                        isSelected && 'ring-1 ring-[var(--text-primary)]',
                      )}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
