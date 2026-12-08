import { useMemo } from 'react';
import { Check, Plus } from 'lucide-react';
import { TaskCard } from '@/components/TaskCard';
import { Button, Card } from '@/components/ui';
import {
  formatDateKey,
  formatFullDate,
  getMonthCalendarGrid,
  getWeekdayHeaders,
} from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

interface TaskCalendarProps {
  tasks: Habit[];
  entries: HabitEntry[];
  year: number;
  monthIndex0: number;
  todayKey: string;
  selectedDateKey: string;
  onSelectDate: (dateKey: string) => void;
  onEditTask: (task: Habit) => void;
  onToggleTask: (task: Habit, dateKey: string) => void;
  onAddTaskForDate: (dateKey: string) => void;
  hideHeader?: boolean;
}

export function TaskCalendar({
  tasks,
  entries,
  year,
  monthIndex0,
  todayKey,
  selectedDateKey,
  onSelectDate,
  onEditTask,
  onToggleTask,
  onAddTaskForDate,
  hideHeader = false,
}: TaskCalendarProps) {
  const { lang, t } = useI18n();
  const grid = useMemo(() => getMonthCalendarGrid(year, monthIndex0), [year, monthIndex0]);
  const weekdayHeaders = getWeekdayHeaders(lang);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Array<{ task: Habit; done: boolean; calendarDateKey: string }>>();
    for (const task of tasks) {
      const done =
        entries
          .filter((e) => !e.deletedAt && e.habitId === task.id && e.kind === 'progress')
          .reduce((sum, e) => sum + e.value, 0) >= 1;
      const calendarDateKey = task.dueDateKey || formatDateKey(new Date(task.createdAt));
      const list = map.get(calendarDateKey) || [];
      list.push({ task, done, calendarDateKey });
      map.set(calendarDateKey, list);
    }
    return map;
  }, [tasks, entries]);

  const selectedDayTasks = tasksByDate.get(selectedDateKey) || [];

  return (
    <div className="space-y-3">
      {/* Section Header */}
      {!hideHeader ? (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{t('calendarTitle')}</h2>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onAddTaskForDate(selectedDateKey)}
          >
            <Plus className="w-3.5 h-3.5" />
            {t('addTaskPlain')}
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Bordered Full-Month Calendar Grid */}
        <div className="lg:col-span-8 rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)]">
            {weekdayHeaders.map((hdr) => (
              <div
                key={hdr}
                className="py-2 text-[11px] font-medium text-center text-[var(--text-secondary)] border-r last:border-r-0 border-[var(--border-subtle)]"
              >
                {hdr}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {grid.map((cell, idx) => {
              const cellTasks = tasksByDate.get(cell.dateKey) || [];
              const isSelected = cell.dateKey === selectedDateKey;
              const isToday = cell.dateKey === todayKey;
              const isLastRow = idx >= grid.length - 7;

              return (
                <div
                  key={cell.dateKey}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectDate(cell.dateKey)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectDate(cell.dateKey);
                    }
                  }}
                  className={cn(
                    'min-w-0 overflow-hidden min-h-[82px] sm:min-h-[104px] lg:min-h-[112px] p-1.5 border-r border-b border-[var(--border-subtle)] [&:nth-child(7n)]:border-r-0 flex flex-col items-center gap-1 cursor-pointer transition-colors',
                    isLastRow && 'border-b-0',
                    !cell.inMonth
                      ? 'bg-[var(--bg-inset)]/60'
                      : isSelected
                        ? 'bg-[var(--bg-surface-2)] ring-1 ring-inset ring-[var(--border-strong)]/60'
                        : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)]/50',
                  )}
                >
                  {isToday ? (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] text-[11px] font-bold tabular-nums leading-none">
                      {cell.dayNumber}
                    </span>
                  ) : (
                    <span
                      className={cn(
                        'text-[11px] tabular-nums leading-none py-0.5',
                        cell.inMonth ? 'text-[var(--text-secondary)]' : 'text-[var(--text-muted)]/45',
                      )}
                    >
                      {cell.dayNumber}
                    </span>
                  )}

                  <div className="w-full space-y-1 mt-0.5 min-w-0">
                    {cellTasks.slice(0, 3).map(({ task, done, calendarDateKey }) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditTask(task);
                        }}
                        title={task.name}
                        className={cn(
                          'w-full rounded-full px-2 py-0.5 text-[10px] leading-tight font-medium flex items-center justify-between gap-0.5 min-w-0 cursor-pointer transition-opacity hover:opacity-85',
                          done
                            ? 'bg-[var(--chip-2)] text-[var(--chip-fg)]'
                            : 'bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)]',
                          !done && calendarDateKey < todayKey && 'font-semibold',
                        )}
                      >
                        <span className="truncate">{task.name}</span>
                        {done ? <Check className="w-2.5 h-2.5 shrink-0 stroke-[2.5]" /> : null}
                      </button>
                    ))}
                    {cellTasks.length > 3 ? (
                      <div className="text-[9px] text-[var(--text-muted)] font-medium text-center">
                        +{cellTasks.length - 3}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Date Task Panel */}
        <Card className="lg:col-span-4 lg:sticky lg:top-6 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-semibold tracking-tight">
              {formatFullDate(selectedDateKey, lang)}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onAddTaskForDate(selectedDateKey)}
            >
              <Plus className="w-3.5 h-3.5" />
              {t('addTaskPlain')}
            </Button>
          </div>

          {selectedDayTasks.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-2">{t('noTasksOnDay')}</p>
          ) : (
            <div className="space-y-2">
              {selectedDayTasks.map(({ task, done }) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  done={done}
                  todayKey={todayKey}
                  onEdit={onEditTask}
                  onToggle={(tsk) => onToggleTask(tsk, selectedDateKey)}
                />
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
