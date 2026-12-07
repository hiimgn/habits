import { useMemo } from 'react';
import { Ban, Check, Flame, Pause, Plus, RotateCw, Scale, Smile } from 'lucide-react';
import { getIntensityBarStyle } from '@/components/ui';
import {
  formatDayMonth,
  getIntensityLevel,
  getLatestMeasureOnOrBefore,
  getMeasureIntensity,
  getMonthCalendarGrid,
  getQuitDayIntensity,
  getYearWeekColumns,
  parseDateKey,
  type WeekDayInfo,
} from '@/lib/date';
import { displayUnit, useI18n } from '@/lib/i18n';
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
  isTimerRunningHere,
  onSelectHabit,
  onSelectDateKey,
  onQuickAction,
}: HabitCardProps) {
  const { lang, t } = useI18n();
  const currentValue = totalsByDate.get(selectedDateKey) || 0;
  const target = Math.max(1, habit.target);
  const measureSelectedValue = measureByDate.get(selectedDateKey);
  const latestWeight =
    habit.type === 'weight'
      ? getLatestMeasureOnOrBefore(measureByDate, selectedDateKey)
      : null;

  const isCompleted =
    habit.type === 'mood' || habit.type === 'weight'
      ? measureSelectedValue !== undefined
      : habit.type !== 'quit' && currentValue >= target;

  const isTargetCompleted =
    (habit.type === 'count' || habit.type === 'timer') && currentValue >= target;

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
    return getIntensityLevel((totalsByDate.get(dateKey) || 0) / target);
  };

  return (
    <div
      className={cn(
        'rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors overflow-hidden',
        viewMode === 'compact' ? 'px-3 py-2.5' : 'p-3',
      )}
    >
      {/* Top Row */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectHabit(habit)}
          className={cn(
            'flex items-center gap-2 min-w-0 text-left cursor-pointer group',
            habit.type === 'quit' &&
              'rounded-2xl bg-[var(--bg-inset)] px-1.5 py-1.5 -my-1 -ml-1 border border-[var(--border-subtle)]/60',
          )}
        >
          <span
            className={cn(
              'inline-flex items-center rounded-xl bg-[var(--pill-bg)] text-[var(--pill-fg)] px-3.5 py-2 text-[14px] font-semibold leading-none tracking-[-0.01em] truncate max-w-[148px] sm:max-w-[230px] group-hover:opacity-90 transition-opacity',
              isTargetCompleted && 'line-through',
            )}
          >
            {habit.name}
          </span>

          {habit.type === 'quit' ? (
            <span
              title={t('quitBadgeTitle')}
              className="inline-flex items-center justify-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[var(--text-secondary)] shrink-0"
            >
              <Ban className="w-4 h-4" />
            </span>
          ) : habit.type === 'mood' ? (
            <span
              title={t('moodBadgeTitle')}
              className="inline-flex items-center justify-center rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[var(--text-secondary)] shrink-0"
            >
              <Smile className="w-4 h-4" />
            </span>
          ) : habit.type === 'weight' ? (
            <span
              title={t('weightBadgeTitle')}
              className="inline-flex items-center justify-center rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[var(--text-secondary)] shrink-0"
            >
              <Scale className="w-4 h-4" />
            </span>
          ) : (
            <span
              title={t('streakTooltip', { n: streak })}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[13px] font-semibold tabular-nums shrink-0"
            >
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
            <span
              className={cn(
                'text-[13px] font-medium tabular-nums',
                isCompleted ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
              )}
            >
              {currentValue} / {habit.target} {displayUnit(habit.unit, lang)}
            </span>
          )}

          <button
            type="button"
            onClick={() => onQuickAction(habit)}
            aria-label={t('quickActionAria', { name: habit.name })}
            className={cn(
              'w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer',
              actionDimmed && 'opacity-40',
              habit.type === 'timer' &&
                !isTimerRunningHere &&
                'border-2 border-dashed border-[var(--border-strong)] bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]',
              habit.type === 'timer' &&
                isTimerRunningHere &&
                'border-2 border-[var(--pill-bg)] bg-[var(--pill-bg)] text-[var(--pill-fg)] animate-pulse',
              (habit.type === 'count' || habit.type === 'mood' || habit.type === 'weight') &&
                isCompleted &&
                'bg-[var(--pill-bg)] text-[var(--pill-fg)] border border-[var(--pill-bg)]',
              (habit.type === 'count' || habit.type === 'mood' || habit.type === 'weight') &&
                !isCompleted &&
                'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
              habit.type === 'quit' &&
                'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
            )}
          >
            {habit.type === 'quit' ? (
              <RotateCw className="w-4 h-4" />
            ) : habit.type === 'mood' ? (
              <Smile className="w-5 h-5" />
            ) : habit.type === 'weight' ? (
              isCompleted ? (
                <Check className="w-5 h-5 stroke-[2.5]" />
              ) : (
                <Plus className="w-5 h-5" />
              )
            ) : isTimerRunningHere ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : isCompleted ? (
              <Check className="w-5 h-5 stroke-[2.5]" />
            ) : (
              <Plus className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mode 2: Weekly 7-bar Strip */}
      {viewMode === 'weekly' ? (
        <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)]/70 grid grid-cols-7 gap-2">
          {weekDays.map((day) => {
            const level = getCellIntensity(day.dateKey);
            const isSelected = day.dateKey === selectedDateKey;

            return (
              <button
                key={day.dateKey}
                type="button"
                onClick={() => onSelectDateKey(day.dateKey)}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
                title={day.dateKey}
              >
                <span
                  style={{ backgroundColor: getIntensityBarStyle(level) }}
                  className={cn(
                    'h-4 w-full rounded-[6px] transition-all block',
                    isSelected &&
                      'ring-1 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface)]',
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

      {/* Mode 3: Monthly Full-Month 7-Column Bar Calendar (Image 4) */}
      {viewMode === 'monthly' ? (
        <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)]/70 grid grid-cols-7 gap-1">
          {monthGrid.map((cell) => {
            if (!cell.inMonth) {
              return (
                <div
                  key={cell.dateKey}
                  style={{ backgroundColor: getIntensityBarStyle(0) }}
                  className="h-3 sm:h-3.5 w-full rounded-[4px] opacity-25"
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
                  'h-3 sm:h-3.5 w-full rounded-[4px] transition-all cursor-pointer block',
                  isFutureCell && 'opacity-35',
                  isSelected &&
                    'ring-1 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface)]',
                )}
              />
            );
          })}
        </div>
      ) : null}

      {/* Mode 4: Yearly Full-Year Heatmap Strip (Image 1) */}
      {viewMode === 'yearly' ? (
        <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)]/70">
          <div
            style={{ gridTemplateColumns: `repeat(${yearCols.length}, minmax(0, 1fr))` }}
            className="grid gap-[1.5px] sm:gap-[2px]"
          >
            {yearCols.map((col, cIdx) => (
              <div key={cIdx} className="flex flex-col gap-[1.5px] sm:gap-[2px]">
                {col.map((cell) => {
                  if (!cell.inYear) {
                    return (
                      <div
                        key={cell.dateKey}
                        style={{ backgroundColor: getIntensityBarStyle(0) }}
                        className="aspect-square w-full rounded-[1.5px] sm:rounded-[2px] opacity-20"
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
                      onClick={() => onSelectDateKey(cell.dateKey)}
                      title={cell.dateKey}
                      style={{ backgroundColor: getIntensityBarStyle(level) }}
                      className={cn(
                        'aspect-square w-full rounded-[1.5px] sm:rounded-[2px] cursor-pointer block',
                        isFutureCell && 'opacity-30',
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
