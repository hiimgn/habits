import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { TaskCalendar } from '@/components/TaskCalendar';
import { IconButton, PageHeader } from '@/components/app';
import { formatMonthYearComma, parseDateKey } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

interface MonthlyViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  onOpenSidebar: () => void;
  onSelectedDateChange?: (dateKey: string) => void;
  onEditTask: (task: Habit) => void;
  onToggleTask: (task: Habit, dateKey: string) => void;
  onAddTask: (dateKey: string) => void;
}

function TargetTodayIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="6.5" />
      <line x1="12" y1="2.5" x2="12" y2="5.5" />
      <line x1="12" y1="18.5" x2="12" y2="21.5" />
      <line x1="2.5" y1="12" x2="5.5" y2="12" />
      <line x1="18.5" y1="12" x2="21.5" y2="12" />
      <circle cx="12" cy="12" r="2.75" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * Dedicated "Lịch" tab for monthly work-notes and scheduled tasks.
 * Header displays "< Tháng M, YYYY >" centered, PanelLeft on left, and a reserved
 * target-today button slot on right (shown only when viewing a non-current month).
 */
export function MonthlyView({
  habits,
  entries,
  todayKey,
  onOpenSidebar,
  onSelectedDateChange,
  onEditTask,
  onToggleTask,
  onAddTask,
}: MonthlyViewProps) {
  const { lang, t } = useI18n();
  const todayParsed = parseDateKey(todayKey);
  const todayYear = todayParsed.getFullYear();
  const todayMonth0 = todayParsed.getMonth();

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth0, setViewMonth0] = useState(todayMonth0);
  const [calendarDateKey, setCalendarDateKey] = useState(todayKey);

  useEffect(() => {
    onSelectedDateChange?.(calendarDateKey);
  }, [calendarDateKey, onSelectedDateChange]);

  const activeTasks = useMemo(
    () => habits.filter((h) => !h.deletedAt && !h.archived && h.type === 'task'),
    [habits],
  );

  const isCurrentMonth = viewYear === todayYear && viewMonth0 === todayMonth0;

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
    setViewYear(todayYear);
    setViewMonth0(todayMonth0);
    setCalendarDateKey(todayKey);
  };

  return (
    <div className="space-y-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
      <PageHeader
        onOpenSidebar={onOpenSidebar}
        title={
          <span className="tabular-nums">
            {formatMonthYearComma(viewYear, viewMonth0, lang)}
          </span>
        }
        titlePrefix={
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => shiftMonth(-1)}
            aria-label={t('prevMonth')}
            title={t('prevMonth')}
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        }
        titleSuffix={
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => shiftMonth(1)}
            aria-label={t('nextMonth')}
            title={t('nextMonth')}
          >
            <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        }
        actions={
          <div className="w-10 h-10 lg:w-9 lg:h-9 flex items-center justify-center">
            <IconButton
              variant="surface-elevated"
              size="md"
              onClick={jumpToToday}
              aria-label={t('today')}
              title={t('today')}
              aria-hidden={isCurrentMonth}
              tabIndex={isCurrentMonth ? -1 : 0}
              className={cn(
                'transition-opacity duration-200',
                isCurrentMonth ? 'opacity-0 pointer-events-none' : 'opacity-100',
              )}
            >
              <TargetTodayIcon className="w-[18px] h-[18px]" />
            </IconButton>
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
