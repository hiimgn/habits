import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { TaskCalendar } from '@/components/TaskCalendar';
import { IconButton, PageHeader } from '@/components/app';
import { Button, Input } from '@/components/ui';
import { formatMonthYearComma, parseDateKey } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import {
  getTodayNavigationTarget,
  isOnToday,
  type TaskCalendarMode,
} from '@/lib/tasks';
import { cn, getActiveHabits } from '@/lib/utils';
import type { Habit, HabitEntry } from '@/types/habit';

interface MonthlyViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  todayKey: string;
  dayRolloverHour: number;
  mode: TaskCalendarMode;
  onModeChange: (mode: TaskCalendarMode) => void;
  delayedDoneById: ReadonlyMap<string, boolean>;
  onOpenSidebar: () => void;
  onSelectedDateChange?: (dateKey: string) => void;
  onEditTask: (task: Habit) => void;
  onToggleTask: (task: Habit) => void;
  onQuickAddTask: (name: string, dueDateKey: string | null) => Promise<void> | void;
  onDeleteCompletedTasks: (taskIds: string[]) => Promise<void> | void;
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
 * Dedicated "Lịch" tab for monthly task grid, quick-add bar, By-day / All views, and Search.
 */
export function MonthlyView({
  habits,
  entries,
  todayKey,
  dayRolloverHour,
  mode,
  onModeChange,
  delayedDoneById,
  onOpenSidebar,
  onSelectedDateChange,
  onEditTask,
  onToggleTask,
  onQuickAddTask,
  onDeleteCompletedTasks,
}: MonthlyViewProps) {
  const { lang, t } = useI18n();
  const todayParsed = parseDateKey(todayKey);
  const todayYear = todayParsed.getFullYear();
  const todayMonth0 = todayParsed.getMonth();

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth0, setViewMonth0] = useState(todayMonth0);
  const [calendarDateKey, setCalendarDateKey] = useState(todayKey);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    onSelectedDateChange?.(calendarDateKey);
  }, [calendarDateKey, onSelectedDateChange]);

  useEffect(() => {
    if (!searchOpen) return;
    const id = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [searchOpen]);

  const activeTasks = useMemo(() => getActiveHabits(habits, 'tasks'), [habits]);

  const onToday = isOnToday(calendarDateKey, viewYear, viewMonth0, todayKey);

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

  const selectDateFromGrid = (dateKey: string) => {
    setCalendarDateKey(dateKey);
    const dt = parseDateKey(dateKey);
    if (dt.getFullYear() !== viewYear || dt.getMonth() !== viewMonth0) {
      setViewYear(dt.getFullYear());
      setViewMonth0(dt.getMonth());
    }
  };

  const jumpToToday = () => {
    if (onToday) return;
    const target = getTodayNavigationTarget(todayKey);
    setViewYear(target.year);
    setViewMonth0(target.month0);
    setCalendarDateKey(target.selectedDateKey);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery('');
  };

  return (
    <div className="space-y-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
      <PageHeader
        gridMode="flexCenter"
        onOpenSidebar={onOpenSidebar}
        title={
          <span className="tabular-nums">
            {formatMonthYearComma(viewYear, viewMonth0, lang)}
          </span>
        }
        titlePrefix={
          <IconButton
            variant="ghost"
            size="xs"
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
            size="xs"
            onClick={() => shiftMonth(1)}
            aria-label={t('nextMonth')}
            title={t('nextMonth')}
          >
            <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        }
        actions={
          <div className="inline-grid grid-cols-[minmax(44px,1fr)_1px_minmax(44px,1fr)] items-stretch h-10 lg:h-9 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] shrink-0">
            <button
              type="button"
              onClick={() => {
                if (onToday) return;
                jumpToToday();
              }}
              aria-label={t('goToTodayAria')}
              title={t('goToTodayAria')}
              aria-disabled={onToday ? 'true' : undefined}
              className={cn(
                'relative min-w-[44px] h-full rounded-l-full flex items-center justify-center text-[var(--text-primary)] transition-[background-color,opacity] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--background)]',
                'after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]',
                onToday
                  ? 'opacity-40 cursor-default'
                  : 'cursor-pointer hover:bg-foreground/[0.06] active:opacity-75',
              )}
            >
              <TargetTodayIcon className="w-[18px] h-[18px]" />
            </button>
            <span
              aria-hidden="true"
              className="w-px h-[55%] self-center bg-[var(--border-subtle)] pointer-events-none"
            />
            <button
              type="button"
              aria-label={t('taskSearchAria')}
              title={t('taskSearchAria')}
              aria-pressed={searchOpen}
              aria-expanded={searchOpen}
              onClick={() => {
                if (searchOpen) {
                  closeSearch();
                } else {
                  setSearchOpen(true);
                }
              }}
              className={cn(
                'relative min-w-[44px] h-full rounded-r-full flex items-center justify-center text-[var(--text-primary)] transition-[background-color,opacity] cursor-pointer active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--background)]',
                'after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]',
                searchOpen
                  ? 'bg-[var(--seg-active-bg)]'
                  : 'hover:bg-foreground/[0.06]',
              )}
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={searchOpen ? 2 : 1.75} />
            </button>
          </div>
        }
        below={
          searchOpen ? (
            <div className="flex items-center gap-2 w-full">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 text-[var(--text-muted)] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                  strokeWidth={1.75}
                />
                <Input
                  ref={searchInputRef}
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      closeSearch();
                    }
                  }}
                  placeholder={t('taskSearchPlaceholder')}
                  aria-label={t('taskSearchPlaceholder')}
                  className={cn('h-11 pl-9', searchQuery.length > 0 && 'pr-10')}
                />
                {searchQuery.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label={t('clearSearch')}
                    title={t('clearSearch')}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-foreground/10 cursor-pointer transition-colors after:content-[''] after:absolute after:-inset-1"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                ) : null}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={closeSearch}
                className="min-h-[44px] h-11 px-3 shrink-0"
              >
                {t('cancel')}
              </Button>
            </div>
          ) : undefined
        }
      />

      <TaskCalendar
        tasks={activeTasks}
        entries={entries}
        year={viewYear}
        monthIndex0={viewMonth0}
        todayKey={todayKey}
        dayRolloverHour={dayRolloverHour}
        selectedDateKey={calendarDateKey}
        mode={mode}
        onModeChange={onModeChange}
        delayedDoneById={delayedDoneById}
        searchOpen={searchOpen}
        searchQuery={searchQuery}
        onSelectDate={selectDateFromGrid}
        onEditTask={onEditTask}
        onToggleTask={onToggleTask}
        onQuickAddTask={onQuickAddTask}
        onDeleteCompletedTasks={onDeleteCompletedTasks}
      />
    </div>
  );
}
