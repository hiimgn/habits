import { CircleCheck } from 'lucide-react';
import { getIntensityBarStyle } from '@/components/ui';
import {
  buildHabitTotalsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  getIntensityLevel,
  getMeasureIntensity,
  getMonthCalendarGrid,
  getMonthDays,
  getQuitDayIntensity,
  isHabitGoalSatisfied,
  isTargetHabit,
} from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

interface MonthlyHabitGridsProps {
  habits: Habit[];
  entries: HabitEntry[];
  year: number;
  monthIndex0: number;
  todayKey: string;
  onSelectHabit: (habit: Habit) => void;
  onCellQuickToggle: (habit: Habit, dateKey: string) => void;
}

/**
 * Compact 3-column (mobile) / multi-column (PC) monthly square grids per habit,
 * with no numbers inside the small squares (matching HelloHabit's Tháng report).
 */
export function MonthlyHabitGrids({
  habits,
  entries,
  year,
  monthIndex0,
  todayKey,
  onSelectHabit,
  onCellQuickToggle,
}: MonthlyHabitGridsProps) {
  const { t } = useI18n();
  const displayHabits = habits.filter((h) => h.type !== 'task');
  const monthDays = getMonthDays(year, monthIndex0);
  const grid = getMonthCalendarGrid(year, monthIndex0);

  if (displayHabits.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
        {t('noHabitsForMonthly')}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-3">
      {displayHabits.map((habit) => {
        const totals = buildHabitTotalsByDate(entries, habit.id);
        const resets = buildQuitResetDates(entries, habit.id);
        const measures = buildMeasureByDate(entries, habit.id);
        const isMeasure = habit.type === 'mood' || habit.type === 'weight';
        const targetBased = isTargetHabit(habit);
        const target = habit.target > 0 ? habit.target : 1;

        let hitCount = 0;
        let elapsedDays = 0;

        for (const dk of monthDays) {
          if (dk > todayKey) continue;
          elapsedDays += 1;
          if (habit.type === 'quit') {
            if (getQuitDayIntensity(habit, dk, todayKey, resets, entries) === 4) {
              hitCount += 1;
            }
          } else if (isMeasure) {
            if (measures.get(dk) !== undefined) hitCount += 1;
          } else if (isHabitGoalSatisfied(habit, totals.get(dk) || 0)) {
            hitCount += 1;
          }
        }

        const pct = elapsedDays > 0 ? Math.round((hitCount / elapsedDays) * 100) : 0;

        return (
          <div key={habit.id} className="min-w-0">
            <button
              type="button"
              onClick={() => onSelectHabit(habit)}
              className="w-full rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] px-2 py-2 text-center cursor-pointer hover:border-[var(--border-strong)] transition-colors"
            >
              <div className="text-[12px] font-semibold truncate text-[var(--text-primary)]">
                {habit.name}
              </div>
              <div className="inline-flex items-center justify-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] mt-0.5 tabular-nums">
                <CircleCheck className="w-3 h-3 shrink-0" />
                <span>{pct}%</span>
              </div>
            </button>

            <div className="grid grid-cols-7 gap-[3px] mt-1.5">
              {grid.map((cell) => {
                if (!cell.inMonth) {
                  return (
                    <div
                      key={cell.dateKey}
                      style={{ backgroundColor: getIntensityBarStyle(0) }}
                      className="aspect-square rounded-[4px] w-full opacity-25"
                    />
                  );
                }

                const isFuture = cell.dateKey > todayKey;
                let level: 0 | 1 | 2 | 3 | 4 = 0;

                if (!isFuture) {
                  if (habit.type === 'quit') {
                    level = getQuitDayIntensity(habit, cell.dateKey, todayKey, resets, entries);
                  } else if (isMeasure) {
                    level = getMeasureIntensity(habit.type, measures.get(cell.dateKey));
                  } else if (habit.goalType === 'none') {
                    level = (totals.get(cell.dateKey) || 0) > 0 ? 4 : 0;
                  } else if (habit.goalType === 'negative') {
                    level = isHabitGoalSatisfied(habit, totals.get(cell.dateKey) || 0) ? 4 : 1;
                  } else {
                    level = getIntensityLevel((totals.get(cell.dateKey) || 0) / Math.max(1e-6, target));
                  }
                }

                const clickable = targetBased && !isFuture;

                if (!clickable) {
                  return (
                    <div
                      key={cell.dateKey}
                      title={`${habit.name} · ${cell.dateKey}`}
                      style={{ backgroundColor: getIntensityBarStyle(level) }}
                      className={cn(
                        'aspect-square rounded-[4px] w-full',
                        isFuture && 'opacity-35',
                        cell.dateKey === todayKey && 'ring-1 ring-[var(--text-primary)]',
                      )}
                    />
                  );
                }

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => onCellQuickToggle(habit, cell.dateKey)}
                    title={`${habit.name} · ${cell.dateKey}`}
                    style={{ backgroundColor: getIntensityBarStyle(level) }}
                    className={cn(
                      'aspect-square rounded-[4px] w-full cursor-pointer hover:opacity-85 transition-opacity',
                      cell.dateKey === todayKey && 'ring-1 ring-[var(--text-primary)]',
                    )}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
