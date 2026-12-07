import { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  Calendar,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  Columns3,
  Grid3x3,
  LayoutGrid,
  ListChecks,
  Menu,
  Plus,
  RefreshCw,
  Rows3,
  Search,
  Settings,
  Sprout,
  Timer,
  X,
} from 'lucide-react';
import { HabitCard } from '@/components/HabitCard';
import { TaskCard } from '@/components/TaskCard';
import { Input, ModalSheet } from '@/components/ui';
import {
  addDays,
  buildHabitSkipsByDate,
  buildHabitTotalsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  calculateHabitStreaks,
  formatFullDate,
  formatMonthYear,
  formatQuitDuration,
  getMondayWeekDays,
  getQuitDaysOnDate,
  parseDateKey,
} from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { cn, matchesSearch } from '@/lib/utils';
import type {
  ActiveTimerState,
  AppSettings,
  CompletedBehavior,
  Habit,
  HabitEntry,
  SyncStatusInfo,
  ThemeMode,
  ViewMode,
} from '@/types/habit';

type HomeFilter = 'today' | 'tasks' | 'habits';

interface HabitsViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  settings: AppSettings;
  selectedDateKey: string;
  todayKey: string;
  nowMs: number;
  activeTimer: ActiveTimerState | null;
  syncStatus: SyncStatusInfo;
  onSelectDateKey: (dateKey: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenStats: () => void;
  onOpenTimer: () => void;
  onCreateTask: () => void;
  onOpenNewHabit: () => void;
  onToggleTask: (task: Habit) => void;
  onEditTask: (task: Habit) => void;
  onSelectHabit: (habit: Habit) => void;
  onQuickAction: (habit: Habit) => void;
  onManualSync: () => void;
}

export function HabitsView({
  habits,
  entries,
  settings,
  selectedDateKey,
  todayKey,
  nowMs,
  activeTimer,
  syncStatus,
  onSelectDateKey,
  onUpdateSettings,
  onOpenStats,
  onOpenTimer,
  onCreateTask,
  onOpenNewHabit,
  onToggleTask,
  onEditTask,
  onSelectHabit,
  onQuickAction,
  onManualSync,
}: HabitsViewProps) {
  const { lang, t } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('today');
  const [searchQuery, setSearchQuery] = useState('');

  const [listsCollapsed, setListsCollapsed] = useState(false);
  const [displayCollapsed, setDisplayCollapsed] = useState(false);
  const [tasksCollapsed, setTasksCollapsed] = useState(false);
  const [dailyCollapsed, setDailyCollapsed] = useState(false);
  const [otherCollapsed, setOtherCollapsed] = useState(false);

  useEffect(() => {
    if (!fabOpen && !drawerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFabOpen(false);
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [fabOpen, drawerOpen]);

  const weekStripRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragAxisRef = useRef<'x' | 'y' | null>(null);
  const swipedRef = useRef(false);
  const snapTimerRef = useRef<number | null>(null);

  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [snapTarget, setSnapTarget] = useState<'prev' | 'next' | 'reset' | null>(null);

  useEffect(() => {
    return () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
      }
    };
  }, []);

  const prevWeekAnchor = addDays(selectedDateKey, -7);
  const nextWeekAnchor = addDays(selectedDateKey, 7);
  const prevWeekDays = getMondayWeekDays(prevWeekAnchor, lang);
  const weekDays = getMondayWeekDays(selectedDateKey, lang);
  const nextWeekDays = getMondayWeekDays(nextWeekAnchor, lang);
  const selectedParsed = parseDateKey(selectedDateKey);
  const isTimerActive = Boolean(activeTimer?.startedAtMs);
  const isTodaySelected = selectedDateKey === todayKey;
  const isFutureSelected = selectedDateKey > todayKey;

  const finishWeekSwipe = (dx: number) => {
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    const width = weekStripRef.current?.clientWidth || 320;
    const threshold = Math.min(54, width * 0.16);

    if (Math.abs(dx) >= threshold) {
      const dir: 'prev' | 'next' = dx > 0 ? 'prev' : 'next';
      setSnapTarget(dir);
      setDragOffsetPx(0);
      snapTimerRef.current = window.setTimeout(() => {
        snapTimerRef.current = null;
        setSnapTarget(null);
        swipedRef.current = false;
        onSelectDateKey(dir === 'next' ? nextWeekAnchor : prevWeekAnchor);
      }, 220);
    } else if (Math.abs(dx) > 0) {
      setSnapTarget('reset');
      setDragOffsetPx(0);
      snapTimerRef.current = window.setTimeout(() => {
        snapTimerRef.current = null;
        setSnapTarget(null);
        swipedRef.current = false;
      }, 200);
    } else {
      setDragOffsetPx(0);
      swipedRef.current = false;
    }
  };

  const activeHabits = habits.filter((h) => !h.deletedAt && !h.archived);

  // Tasks computation
  const allTasks = activeHabits
    .filter((h) => h.type === 'task')
    .map((task) => {
      const progressEntries = entries
        .filter((e) => !e.deletedAt && e.habitId === task.id && e.kind === 'progress')
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
      const total = progressEntries.reduce((sum, e) => sum + e.value, 0);
      const done = total >= 1;
      const completedDateKey = progressEntries[0]?.dateKey || '';
      return { task, done, completedDateKey };
    })
    .sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      const da = a.task.dueDateKey || '9999-12-31';
      const db = b.task.dueDateKey || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
      return a.task.createdAt.localeCompare(b.task.createdAt);
    });

  const visibleTodayTasks = allTasks.filter(({ task, done, completedDateKey }) => {
    if (!done) {
      return !task.dueDateKey || task.dueDateKey <= selectedDateKey;
    }
    return completedDateKey === selectedDateKey;
  });

  const displayedTasks =
    homeFilter === 'habits'
      ? []
      : (homeFilter === 'tasks' ? allTasks : visibleTodayTasks).filter(({ task }) =>
          matchesSearch(task.name, searchQuery),
        );

  // Per-date habit state
  const nonTaskHabits = activeHabits.filter((h) => h.type !== 'task');
  const enriched = nonTaskHabits.map((habit) => {
    const totalsByDate = buildHabitTotalsByDate(entries, habit.id);
    const skipByDate = buildHabitSkipsByDate(entries, habit.id);
    const quitResetDates = buildQuitResetDates(entries, habit.id);
    const measureByDate = buildMeasureByDate(entries, habit.id);
    const habitEntries = entries.filter((e) => !e.deletedAt && e.habitId === habit.id);
    const currentValue = totalsByDate.get(selectedDateKey) || 0;
    const skipToday = skipByDate.get(selectedDateKey);

    const isCompleted =
      habit.type === 'mood' || habit.type === 'weight'
        ? measureByDate.has(selectedDateKey)
        : habit.type !== 'quit' && currentValue >= Math.max(1, habit.target);

    const currentStreak = isFutureSelected
      ? 0
      : calculateHabitStreaks(habit, totalsByDate, selectedDateKey, nowMs, skipByDate)
          .currentStreak;

    let quitLines: { line1: string; line2?: string } | null = null;
    if (habit.type === 'quit') {
      if (isTodaySelected) {
        const live = formatQuitDuration(habit.quitStartedAt, nowMs, lang);
        quitLines = { line1: live.line1, line2: live.line2 };
      } else if (isFutureSelected) {
        quitLines = { line1: '—' };
      } else {
        const days = getQuitDaysOnDate(
          habit,
          habitEntries,
          selectedDateKey,
          settings.dayRolloverHour,
          quitResetDates,
        );
        quitLines =
          days === null ? { line1: '—' } : { line1: t('quitDaysCount', { n: days }) };
      }
    }

    return {
      habit,
      totalsByDate,
      skipToday,
      quitResetDates,
      measureByDate,
      habitEntries,
      isCompleted,
      currentStreak,
      quitLines,
    };
  });

  const filterAndSort = (section: 'daily' | 'other') => {
    if (homeFilter === 'tasks') return [];
    let list = enriched.filter(
      (item) => item.habit.section === section && matchesSearch(item.habit.name, searchQuery),
    );
    if (settings.completedBehavior === 'hide') {
      list = list.filter((item) => !item.isCompleted && !item.skipToday);
    }
    list.sort((a, b) => {
      const aDone = a.isCompleted || Boolean(a.skipToday);
      const bDone = b.isCompleted || Boolean(b.skipToday);
      if (settings.completedBehavior === 'bottom' && aDone !== bDone) {
        return aDone ? 1 : -1;
      }
      return a.habit.sortOrder - b.habit.sortOrder;
    });
    return list;
  };

  const allDailyInSection =
    homeFilter === 'tasks'
      ? []
      : enriched.filter(
          (item) => item.habit.section === 'daily' && matchesSearch(item.habit.name, searchQuery),
        );
  const dailyTotalCount = allDailyInSection.length;
  const dailyCompletedCount = allDailyInSection.filter((item) => item.isCompleted).length;
  const dailyProgressRatio = dailyTotalCount > 0 ? dailyCompletedCount / dailyTotalCount : 0;

  const dailyList = filterAndSort('daily');
  const otherList = filterAndSort('other');
  const hasActiveFilterOrSearch = homeFilter !== 'today' || searchQuery.trim().length > 0;
  const totalDisplayedCount = displayedTasks.length + dailyList.length + otherList.length;

  return (
    <div className="relative pb-24 lg:pb-10">
      {/* Top Header Bar */}
      <header className="flex items-center justify-between gap-2 pt-2 pb-3 relative">
        <div className="inline-flex items-center gap-0.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-1">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={t('displayOptions')}
            className={cn(
              'h-9 w-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer',
              drawerOpen
                ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)]'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface)]',
            )}
          >
            <Menu className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={onOpenStats}
            aria-label={t('openStats')}
            className="h-9 w-9 rounded-xl flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
          >
            <BarChart2 className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Center Title (Month/Year on today, full date when another day is selected) */}
        <div className="text-center select-none">
          <h1 className="text-[17px] font-semibold tracking-[-0.01em] leading-tight">
            {t('habits')}
          </h1>
          <div className="text-[12px] font-medium text-[var(--text-secondary)] mt-0.5 tabular-nums">
            {isTodaySelected
              ? formatMonthYear(selectedParsed.getFullYear(), selectedParsed.getMonth(), lang)
              : formatFullDate(selectedDateKey, lang)}
          </div>
        </div>

        {/* Right Controls: Sync + either Timer (today) or Hôm nay button (other date) */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onManualSync}
            title={syncStatus.message || t('syncNasTooltip')}
            aria-label={t('syncNasAria')}
            className="h-11 w-10 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer relative"
          >
            <RefreshCw
              className={cn('w-4 h-4', syncStatus.state === 'syncing' && 'animate-spin')}
            />
            {syncStatus.state === 'error' ? (
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-zinc-400" />
            ) : null}
          </button>

          {!isTodaySelected ? (
            <button
              type="button"
              onClick={() => onSelectDateKey(todayKey)}
              aria-label={t('today')}
              title={t('today')}
              className="h-11 w-11 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-[19px] h-[19px]"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="6.5" />
                <line x1="12" y1="2.5" x2="12" y2="5.5" />
                <line x1="12" y1="18.5" x2="12" y2="21.5" />
                <line x1="2.5" y1="12" x2="5.5" y2="12" />
                <line x1="18.5" y1="12" x2="21.5" y2="12" />
                <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenTimer}
              aria-label={t('openTimer')}
              className="h-11 w-11 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer relative"
            >
              <Timer className="w-[19px] h-[19px]" />
              {isTimerActive ? (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[var(--pill-bg)] animate-ping" />
              ) : null}
            </button>
          )}
        </div>
      </header>

      {/* Swipeable 7-Card Week Date Strip with live sliding track */}
      <div
        ref={weekStripRef}
        className="mb-3 overflow-hidden touch-pan-y select-none"
        onTouchStart={(e) => {
          if (snapTarget) return;
          const touch = e.touches[0];
          if (!touch) return;
          swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
          dragAxisRef.current = null;
          swipedRef.current = false;
        }}
        onTouchMove={(e) => {
          if (snapTarget) return;
          const start = swipeStartRef.current;
          const touch = e.touches[0];
          if (!start || !touch) return;
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;

          if (dragAxisRef.current === null) {
            if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
            if (Math.abs(dx) > Math.abs(dy)) {
              dragAxisRef.current = 'x';
              swipedRef.current = true;
            } else {
              dragAxisRef.current = 'y';
              return;
            }
          }
          if (dragAxisRef.current === 'x') {
            setDragOffsetPx(dx);
          }
        }}
        onTouchEnd={(e) => {
          const start = swipeStartRef.current;
          const axis = dragAxisRef.current;
          swipeStartRef.current = null;
          dragAxisRef.current = null;
          if (axis !== 'x' || !start) {
            setDragOffsetPx(0);
            return;
          }
          const touch = e.changedTouches[0];
          const dx = touch ? touch.clientX - start.x : dragOffsetPx;
          finishWeekSwipe(dx);
        }}
        onTouchCancel={() => {
          const hadDrag = dragAxisRef.current === 'x';
          swipeStartRef.current = null;
          dragAxisRef.current = null;
          if (hadDrag) {
            finishWeekSwipe(dragOffsetPx);
          } else {
            setDragOffsetPx(0);
          }
        }}
        onPointerDown={(e) => {
          if (snapTarget || e.pointerType === 'touch') return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          const startX = e.clientX;
          const startY = e.clientY;
          let lockedX = false;
          swipedRef.current = false;

          const handleMove = (ev: PointerEvent) => {
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            if (!lockedX) {
              if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
              if (Math.abs(dx) > Math.abs(dy)) {
                lockedX = true;
                swipedRef.current = true;
              } else {
                cleanup();
                return;
              }
            }
            setDragOffsetPx(dx);
          };

          const handleUp = (ev: PointerEvent) => {
            cleanup();
            if (lockedX) {
              finishWeekSwipe(ev.clientX - startX);
            }
          };

          const cleanup = () => {
            window.removeEventListener('pointermove', handleMove);
            window.removeEventListener('pointerup', handleUp);
            window.removeEventListener('pointercancel', handleUp);
          };

          window.addEventListener('pointermove', handleMove);
          window.addEventListener('pointerup', handleUp);
          window.addEventListener('pointercancel', handleUp);
        }}
      >
        <div
          style={{
            transform:
              snapTarget === 'prev'
                ? 'translate3d(0%, 0, 0)'
                : snapTarget === 'next'
                  ? 'translate3d(-200%, 0, 0)'
                  : snapTarget === 'reset'
                    ? 'translate3d(-100%, 0, 0)'
                    : `translate3d(calc(-100% + ${dragOffsetPx}px), 0, 0)`,
            transition: snapTarget
              ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
              : 'none',
          }}
          className="flex will-change-transform"
        >
          {[
            { days: prevWeekDays, activeKey: prevWeekAnchor, interactive: false },
            { days: weekDays, activeKey: selectedDateKey, interactive: true },
            { days: nextWeekDays, activeKey: nextWeekAnchor, interactive: false },
          ].map((panel, pIdx) => (
            <div key={pIdx} className="w-full shrink-0 grid grid-cols-7 gap-1.5">
              {panel.days.map((day) => {
                const isSelected = day.dateKey === panel.activeKey;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    tabIndex={panel.interactive ? 0 : -1}
                    aria-hidden={!panel.interactive}
                    onClick={() => {
                      if (!panel.interactive || snapTarget) return;
                      if (swipedRef.current) {
                        swipedRef.current = false;
                        return;
                      }
                      onSelectDateKey(day.dateKey);
                    }}
                    className={cn(
                      'rounded-xl py-1.5 flex flex-col items-center justify-center border transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-[var(--bg-surface-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)]/50 text-[var(--text-secondary)] hover:border-[var(--border-subtle)]',
                    )}
                  >
                    <span
                      className={cn(
                        'text-[10px] leading-none font-medium',
                        isSelected ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
                      )}
                    >
                      {day.shortTop}
                    </span>
                    <span className="text-[15px] leading-none font-semibold tabular-nums mt-1">
                      {day.dayNumber}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Active Filter / Search Chip Strip */}
      {hasActiveFilterOrSearch ? (
        <div className="flex items-center gap-2 flex-wrap mb-3">
          {homeFilter !== 'today' ? (
            <button
              type="button"
              onClick={() => setHomeFilter('today')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--pill-bg)] text-[var(--pill-fg)] px-3 py-1 text-xs font-semibold cursor-pointer"
            >
              <span>
                {homeFilter === 'tasks' ? t('filterAllTasks') : t('filterAllHabits')}
              </span>
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
          {searchQuery.trim() ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)] px-3 py-1 text-xs font-medium cursor-pointer"
            >
              <Search className="w-3 h-3" />
              <span>“{searchQuery.trim()}”</span>
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Main Card Lists */}
      {searchQuery.trim() && totalDisplayedCount === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
          {t('emptySearchResults', { query: searchQuery.trim() })}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Tasks Section */}
          {(displayedTasks.length > 0 || homeFilter === 'tasks') ? (
            <section>
              <button
                type="button"
                onClick={() => setTasksCollapsed((v) => !v)}
                className="w-full flex items-center justify-between py-1.5 mb-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <ListChecks className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span className="text-[15px] font-medium text-[var(--text-primary)]">
                    {t('tasksSection')}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-sm text-[var(--text-muted)] tabular-nums">
                    {displayedTasks.length}
                  </span>
                  <span className="w-7 h-7 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)]">
                    <ChevronDown
                      className={cn(
                        'w-4 h-4 transition-transform',
                        tasksCollapsed && '-rotate-90',
                      )}
                    />
                  </span>
                </div>
              </button>

              {!tasksCollapsed ? (
                displayedTasks.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-muted)]">
                    {t('emptyTasksFilter')}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {displayedTasks.map(({ task, done }) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        done={done}
                        todayKey={todayKey}
                        onEdit={onEditTask}
                        onToggle={onToggleTask}
                      />
                    ))}
                  </div>
                )
              ) : null}
            </section>
          ) : null}

          {/* Daily Habits Section */}
          {homeFilter !== 'tasks' ? (
            <section>
              <button
                type="button"
                onClick={() => setDailyCollapsed((v) => !v)}
                className="w-full flex items-center justify-between py-1.5 mb-2 cursor-pointer group"
              >
                <div className="flex items-center gap-2.5">
                  <Rows3 className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span className="text-[15px] font-medium text-[var(--text-primary)]">
                    {t('dailySection')}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-sm text-[var(--text-muted)] tabular-nums">
                    {dailyList.length}
                  </span>
                  <span className="relative w-8 h-8 rounded-full bg-[var(--bg-surface-2)] flex items-center justify-center text-[var(--text-secondary)]">
                    <svg
                      viewBox="0 0 32 32"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
                    >
                      <circle
                        cx="16"
                        cy="16"
                        r="14.5"
                        fill="none"
                        stroke="var(--border-subtle)"
                        strokeWidth="2.5"
                      />
                      {dailyProgressRatio > 0 ? (
                        <circle
                          cx="16"
                          cy="16"
                          r="14.5"
                          fill="none"
                          pathLength={100}
                          stroke="var(--text-primary)"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeDasharray="100 100"
                          strokeDashoffset={100 - Math.round(dailyProgressRatio * 1000) / 10}
                          className="transition-[stroke-dashoffset] duration-300 ease-out"
                        />
                      ) : null}
                    </svg>
                    <ChevronDown
                      className={cn(
                        'w-4 h-4 relative z-10 transition-transform',
                        dailyCollapsed && '-rotate-90',
                      )}
                    />
                  </span>
                </div>
              </button>

              {!dailyCollapsed ? (
                <div className="space-y-3">
                  {dailyList.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-muted)]">
                      {t('emptyDaily')}
                    </div>
                  ) : (
                    dailyList.map((item) => (
                      <HabitCard
                        key={item.habit.id}
                        habit={item.habit}
                        viewMode={settings.viewMode}
                        weekDays={weekDays}
                        selectedDateKey={selectedDateKey}
                        todayKey={todayKey}
                        isFuture={isFutureSelected}
                        quitLines={item.quitLines}
                        totalsByDate={item.totalsByDate}
                        quitResetDates={item.quitResetDates}
                        measureByDate={item.measureByDate}
                        habitEntries={item.habitEntries}
                        streak={item.currentStreak}
                        skipMode={item.skipToday}
                        isTimerRunningHere={
                          Boolean(activeTimer?.startedAtMs) &&
                          activeTimer?.habitId === item.habit.id
                        }
                        onSelectHabit={onSelectHabit}
                        onSelectDateKey={onSelectDateKey}
                        onQuickAction={onQuickAction}
                      />
                    ))
                  )}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Other Habits Section */}
          {homeFilter !== 'tasks' && (otherList.length > 0 || nonTaskHabits.length === 0) ? (
            <section>
              <button
                type="button"
                onClick={() => setOtherCollapsed((v) => !v)}
                className="w-full flex items-center justify-between py-1.5 mb-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <CircleDashed className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span className="text-[15px] font-medium text-[var(--text-primary)]">
                    {t('otherSection')}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-sm text-[var(--text-muted)] tabular-nums">
                    {otherList.length}
                  </span>
                  <span className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)]">
                    <ChevronDown
                      className={cn(
                        'w-4 h-4 transition-transform',
                        otherCollapsed && '-rotate-90',
                      )}
                    />
                  </span>
                </div>
              </button>

              {!otherCollapsed ? (
                <div className="space-y-3">
                  {otherList.map((item) => (
                    <HabitCard
                      key={item.habit.id}
                      habit={item.habit}
                      viewMode={settings.viewMode}
                      weekDays={weekDays}
                      selectedDateKey={selectedDateKey}
                      todayKey={todayKey}
                      isFuture={isFutureSelected}
                      quitLines={item.quitLines}
                      totalsByDate={item.totalsByDate}
                      quitResetDates={item.quitResetDates}
                      measureByDate={item.measureByDate}
                      habitEntries={item.habitEntries}
                      streak={item.currentStreak}
                      skipMode={item.skipToday}
                      isTimerRunningHere={
                        Boolean(activeTimer?.startedAtMs) &&
                        activeTimer?.habitId === item.habit.id
                      }
                      onSelectHabit={onSelectHabit}
                      onSelectDateKey={onSelectDateKey}
                      onQuickAction={onQuickAction}
                    />
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      )}

      {/* Left Slide-Out Drawer (Image 3: Danh sách / Bộ lọc + Hiển thị thói quen) */}
      {drawerOpen ? (
        <>
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[1px]"
          />
          <aside
            aria-label={t('displayOptions')}
            className="fixed inset-y-0 left-0 z-50 w-[min(320px,84vw)] bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] shadow-2xl flex flex-col justify-between p-4 overflow-y-auto"
          >
            <div className="space-y-4">
              {/* Group 1: Danh sách / Bộ lọc */}
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 my-1">
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                  <button
                    type="button"
                    onClick={() => setListsCollapsed((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <span>{t('drawerListFilter')}</span>
                    <ChevronDown
                      className={cn(
                        'w-3.5 h-3.5 transition-transform',
                        listsCollapsed && '-rotate-90',
                      )}
                    />
                  </button>
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                </div>

                {!listsCollapsed ? (
                  <div className="space-y-1">
                    {(
                      [
                        {
                          id: 'today',
                          label: t('filterTodayView'),
                          count: visibleTodayTasks.length + nonTaskHabits.length,
                          icon: Calendar,
                        },
                        {
                          id: 'tasks',
                          label: t('filterAllTasks'),
                          count: allTasks.length,
                          icon: CircleCheck,
                        },
                        {
                          id: 'habits',
                          label: t('filterAllHabits'),
                          count: nonTaskHabits.length,
                          icon: Sprout,
                        },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = homeFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setHomeFilter(opt.id);
                            setDrawerOpen(false);
                          }}
                          className={cn(
                            'w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-2xl text-sm transition-colors cursor-pointer',
                            active
                              ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/60 font-medium',
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4" />
                            </span>
                            <span className="truncate">{opt.label}</span>
                          </div>
                          <span className="text-xs text-[var(--text-muted)] tabular-nums pr-1">
                            {opt.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              {/* Group 2: Hiển thị thói quen */}
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 my-1">
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                  <button
                    type="button"
                    onClick={() => setDisplayCollapsed((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <span>{t('viewModeLabel')}</span>
                    <ChevronDown
                      className={cn(
                        'w-3.5 h-3.5 transition-transform',
                        displayCollapsed && '-rotate-90',
                      )}
                    />
                  </button>
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                </div>

                {!displayCollapsed ? (
                  <div className="space-y-1">
                    {(
                      [
                        { id: 'compact', label: t('viewCompact'), icon: Menu },
                        { id: 'weekly', label: t('viewWeekly'), icon: Columns3 },
                        { id: 'monthly', label: t('viewMonthly'), icon: LayoutGrid },
                        { id: 'yearly', label: t('viewYearly'), icon: Grid3x3 },
                      ] as Array<{ id: ViewMode; label: string; icon: typeof Menu }>
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = settings.viewMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onUpdateSettings({ viewMode: opt.id });
                            setDrawerOpen(false);
                          }}
                          className={cn(
                            'w-full flex items-center gap-3 px-2.5 py-2 rounded-2xl text-sm transition-colors cursor-pointer',
                            active
                              ? 'bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/60 font-medium',
                          )}
                        >
                          <span className="w-8 h-8 rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Bottom Search & Manage Button */}
            <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setDrawerOpen(false);
                  }}
                  placeholder={t('drawerSearchPlaceholder')}
                  className="pl-10 pr-8 h-11 rounded-2xl text-xs"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    aria-label={t('clearSearch')}
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setManageOpen(true);
                }}
                className="w-full h-12 rounded-2xl bg-[var(--pill-bg)] text-[var(--pill-fg)] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition-transform"
              >
                <Settings className="w-4 h-4 shrink-0" />
                <span>{t('drawerManageLists')}</span>
              </button>
            </div>
          </aside>
        </>
      ) : null}

      {/* Manage Lists / Display Preferences Modal */}
      <ModalSheet
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title={t('drawerManageLists')}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
              {t('completedBehaviorLabel')}
            </div>
            <div className="space-y-1.5">
              {(
                [
                  { id: 'keep', label: t('behaviorKeep') },
                  { id: 'bottom', label: t('behaviorBottom') },
                  { id: 'hide', label: t('behaviorHide') },
                ] as Array<{ id: CompletedBehavior; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ completedBehavior: opt.id })}
                  className={cn(
                    'w-full text-left px-3 py-2.5 rounded-xl text-xs font-medium border cursor-pointer transition-colors',
                    settings.completedBehavior === opt.id
                      ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)] font-semibold'
                      : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
              {t('themeLabel')}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'oled', label: t('themeOled') },
                  { id: 'dark', label: t('themeDark') },
                  { id: 'light', label: t('themeLight') },
                ] as Array<{ id: ThemeMode; label: string }>
              ).map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: th.id })}
                  className={cn(
                    'h-10 rounded-xl text-xs font-semibold border cursor-pointer transition-colors',
                    settings.theme === th.id
                      ? 'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)]'
                      : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
                  )}
                >
                  {th.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </ModalSheet>

      {/* Speed-dial Dim Overlay & Stacked Task / Habit Cards */}
      {fabOpen ? (
        <>
          <div
            onClick={() => setFabOpen(false)}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[1px]"
          />
          <div className="fixed z-50 right-3 bottom-[148px] w-[min(392px,calc(100vw-4.5rem))] lg:right-8 lg:bottom-[104px] space-y-3">
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                onCreateTask();
              }}
              className="w-full rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-5 py-4 flex items-center shadow-2xl cursor-pointer hover:border-[var(--border-strong)] active:scale-[0.99] transition-all"
            >
              <div className="flex-1 text-center">
                <div className="text-[16px] font-semibold inline-flex items-center justify-center gap-2">
                  <span>{t('speedDialTask')}</span>
                  <CircleCheck className="w-4 h-4" />
                </div>
                <div className="text-[14px] text-[var(--text-secondary)] mt-0.5">
                  {t('speedDialTaskDesc')}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                onOpenNewHabit();
              }}
              className="w-full rounded-2xl bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] px-5 py-4 flex items-center shadow-2xl cursor-pointer hover:border-[var(--border-strong)] active:scale-[0.99] transition-all"
            >
              <div className="flex-1 text-center">
                <div className="text-[16px] font-semibold inline-flex items-center justify-center gap-2">
                  <span>{t('speedDialHabit')}</span>
                  <Sprout className="w-4 h-4" />
                </div>
                <div className="text-[14px] text-[var(--text-secondary)] mt-0.5">
                  {t('speedDialHabitDesc')}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
            </button>
          </div>
        </>
      ) : null}

      {/* Floating + / X Speed-Dial Action Button */}
      <button
        type="button"
        onClick={() => setFabOpen((v) => !v)}
        aria-label={fabOpen ? t('fabCloseMenu') : t('fabOpenMenu')}
        className={cn(
          'fixed right-4 bottom-20 lg:right-8 lg:bottom-8 w-14 h-14 rounded-full bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)]/60 text-[var(--text-primary)] shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all cursor-pointer',
          fabOpen ? 'z-50' : 'z-30',
        )}
      >
        {fabOpen ? <X className="w-6 h-6" /> : <Plus className="w-6 h-6" />}
      </button>
    </div>
  );
}
