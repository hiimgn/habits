import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { TaskCalendar } from '@/components/TaskCalendar';
import { ChipBadge, IconButton, PageHeader } from '@/components/app';
import { Button } from '@/components/ui';
import { formatMonthYear, parseDateKey } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import type { Habit, HabitEntry } from '@/types/habit';

interface MonthlyViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  onEditTask: (task: Habit) => void;
  onToggleTask: (task: Habit, dateKey: string) => void;
  onAddTask: (dateKey: string) => void;
}

/**
 * Dedicated "Lịch" tab for monthly work-notes and scheduled tasks.
 */
export function MonthlyView({
  habits,
  entries,
  todayKey,
  onEditTask,
  onToggleTask,
  onAddTask,
}: MonthlyViewProps) {
  const { lang, t } = useI18n();
  const todayParsed = parseDateKey(todayKey);
  const [viewYear, setViewYear] = useState(todayParsed.getFullYear());
  const [viewMonth0, setViewMonth0] = useState(todayParsed.getMonth());
  const [calendarDateKey, setCalendarDateKey] = useState(todayKey);

  const activeTasks = useMemo(
    () => habits.filter((h) => !h.deletedAt && !h.archived && h.type === 'task'),
    [habits],
  );

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth0 + delta, 1);
    const nextY = dt.getFullYear();
    const nextM0 = dt.getMonth();
    setViewYear(nextY);
    setViewMonth0(nextM0);

    const nextPrefix = `${nextY}-${String(nextM0 + 1).padStart(2, '0')}`;
    if (todayKey.startsWith(nextPrefix)) {
      setCalendarDateKey(todayKey);
    } else if (!calendarDateKey.startsWith(nextPrefix)) {
      setCalendarDateKey(`${nextPrefix}-01`);
    }
  };

  const jumpToToday = () => {
    const tp = parseDateKey(todayKey);
    setViewYear(tp.getFullYear());
    setViewMonth0(tp.getMonth());
    setCalendarDateKey(todayKey);
  };

  return (
    <div className="space-y-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] lg:pb-10">
      <PageHeader
        title={t('calendarTitle')}
        actions={
          <Button variant="primary" size="sm" onClick={() => onAddTask(calendarDateKey)}>
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            {t('addTaskPlain')}
          </Button>
        }
        below={
          <div className="flex items-center justify-between gap-2.5 flex-wrap">
            <ChipBadge size="lg" className="h-9 px-4 text-sm bg-[var(--bg-surface)]">
              {formatMonthYear(viewYear, viewMonth0, lang)}
            </ChipBadge>

            <div className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 gap-0.5">
              <IconButton
                variant="ghost"
                size="sm"
                onClick={() => shiftMonth(-1)}
                aria-label={t('prevWeek')}
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
              </IconButton>
              <Button variant="primary" size="sm" onClick={jumpToToday}>
                {t('today')}
              </Button>
              <IconButton
                variant="ghost"
                size="sm"
                onClick={() => shiftMonth(1)}
                aria-label={t('nextWeek')}
              >
                <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
              </IconButton>
            </div>
          </div>
        }
      />

      <TaskCalendar
        tasks={activeTasks}
        entries={entries}
        year={viewYear}
        monthIndex0={viewMonth0}
        todayKey={todayKey}
        selectedDateKey={calendarDateKey}
        onSelectDate={setCalendarDateKey}
        onEditTask={onEditTask}
        onToggleTask={onToggleTask}
        onAddTaskForDate={onAddTask}
        hideHeader
      />
    </div>
  );
}
