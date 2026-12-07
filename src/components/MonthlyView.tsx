import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { TaskCalendar } from '@/components/TaskCalendar';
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
 * Dedicated "Lịch" tab for monthly work-notes and scheduled tasks
 * (habit square grids moved into "Báo cáo thói quen").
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
    <div className="space-y-4 pb-24 lg:pb-8">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 pt-2">
        <h1 className="text-lg font-semibold">{t('calendarTitle')}</h1>
        <Button variant="secondary" size="sm" onClick={() => onAddTask(calendarDateKey)}>
          <Plus className="w-3.5 h-3.5" />
          {t('addTaskPlain')}
        </Button>
      </div>

      {/* Month Nav Bar matching HelloHabit Lịch */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="h-11 px-4 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center text-[15px] font-medium">
          {formatMonthYear(viewYear, viewMonth0, lang)}
        </div>

        <div className="inline-flex items-center rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label={t('prevWeek')}
            className="h-11 w-11 flex items-center justify-center hover:bg-[var(--bg-surface-elevated)] cursor-pointer border-r border-[var(--border-subtle)]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={jumpToToday}
            className="h-11 px-4 bg-[var(--pill-bg)] text-[var(--pill-fg)] text-sm font-semibold cursor-pointer hover:opacity-90"
          >
            {t('today')}
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label={t('nextWeek')}
            className="h-11 w-11 flex items-center justify-center hover:bg-[var(--bg-surface-elevated)] cursor-pointer border-l border-[var(--border-subtle)]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* "Lịch" Task & Work-Note Calendar */}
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
