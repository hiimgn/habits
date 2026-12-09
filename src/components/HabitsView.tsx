import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Columns3,
  Grid3x3,
  LayoutGrid,
  ListChecks,
  Menu,
  RefreshCw,
  Rows3,
  Timer,
  X,
} from 'lucide-react';
import { HabitCard } from '@/components/HabitCard';
import { TaskCard } from '@/components/TaskCard';
import {
  Chip,
  EmptyState,
  IconButton,
  PageHeader,
  SegmentedControl,
  SlidingPillTrack,
} from '@/components/app';
import {
  addDays,
  buildHabitSkipsByDate,
  buildHabitTotalsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  calculateHabitStreakAsOf,
  formatQuitDuration,
  formatRelativeDateTitle,
  formatWeekHeaderSubtitle,
  getHabitPeriodTotal,
  getMondayWeekDays,
  getQuitDaysOnDate,
  isHabitGoalSatisfied,
  isHabitQuitPaused,
} from '@/lib/date';
import { useHasOpenSheet } from '@/lib/backStack';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type {
  ActiveTimerState,
  AppSettings,
  Habit,
  HabitEntry,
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
  onOpenSidebar: () => void;
  onSelectDateKey: (dateKey: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenTimer: () => void;
  onToggleTask: (task: Habit) => void;
  onEditTask: (task: Habit) => void;
  onSelectHabit: (habit: Habit) => void;
  onQuickAction: (habit: Habit) => void;
  onRefresh?: () => Promise<void> | void;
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

const PTR_THRESHOLD = 54;
const PTR_MAX = 72;

export function HabitsView({
  habits,
  entries,
  settings,
  selectedDateKey,
  todayKey,
  nowMs,
  activeTimer,
  onOpenSidebar,
  onSelectDateKey,
  onUpdateSettings,
  onOpenTimer,
  onToggleTask,
  onEditTask,
  onSelectHabit,
  onQuickAction,
  onRefresh,
}: HabitsViewProps) {
  const { lang, t } = useI18n();
  const hasOpenSheet = useHasOpenSheet();
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('today');
  const [tasksCollapsed, setTasksCollapsed] = useState(false);
  const [dailyCollapsed, setDailyCollapsed] = useState(false);
  const [otherCollapsed, setOtherCollapsed] = useState(false);

  // Pull-to-refresh state (Home touch pull when at scroll top)
  const ptrStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // Week-strip horizontal swipe refs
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
      : homeFilter === 'tasks'
        ? allTasks
        : visibleTodayTasks;

  // Per-date habit state
  const nonTaskHabits = activeHabits.filter((h) => h.type !== 'task');
  const enriched = nonTaskHabits.map((habit) => {
    const totalsByDate = buildHabitTotalsByDate(entries, habit.id);
    const skipByDate = buildHabitSkipsByDate(entries, habit.id);
    const quitResetDates = buildQuitResetDates(entries, habit.id);
    const measureByDate = buildMeasureByDate(entries, habit.id);
    const habitEntries = entries.filter((e) => !e.deletedAt && e.habitId === habit.id);
    const periodTotal = getHabitPeriodTotal(habit, totalsByDate, selectedDateKey);
    const skipToday = skipByDate.get(selectedDateKey);

    const isCompleted =
      habit.type === 'mood' || habit.type === 'weight'
        ? measureByDate.has(selectedDateKey)
        : habit.type !== 'quit' && isHabitGoalSatisfied(habit, periodTotal);

    const currentStreak = isFutureSelected
      ? 0
      : calculateHabitStreakAsOf(
          habit,
          totalsByDate,
          selectedDateKey,
          todayKey,
          nowMs,
          skipByDate,
          habitEntries,
          settings.dayRolloverHour,
          quitResetDates,
        );

    let quitLines: { line1: string; line2?: string } | null = null;
    if (habit.type === 'quit') {
      if (!habit.quitStartedAt) {
        quitLines = { line1: '—' };
      } else if (isTodaySelected) {
        const live = formatQuitDuration(
          habit.quitStartedAt,
          nowMs,
          lang,
          habit.quitPausedAt,
          habit.quitPausedMs,
          habit.quitScheduledResumeAt,
        );
        quitLines = {
          line1: live.line1,
          line2: isHabitQuitPaused(habit, nowMs) ? t('quitPausedLabel') : live.line2,
        };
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
    let list = enriched.filter((item) => item.habit.section === section);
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
      : enriched.filter((item) => item.habit.section === 'daily');
  const dailyTotalCount = allDailyInSection.length;
  const dailyCompletedCount = allDailyInSection.filter((item) => item.isCompleted).length;
  const dailyProgressRatio = dailyTotalCount > 0 ? dailyCompletedCount / dailyTotalCount : 0;

  const dailyList = filterAndSort('daily');
  const otherList = filterAndSort('other');

  const hasActiveFilter = homeFilter !== 'today';
  const activeFilterLabel =
    homeFilter === 'tasks'
      ? t('filterAllTasks')
      : homeFilter === 'habits'
        ? t('filterAllHabits')
        : '';

  const headerTitle = formatRelativeDateTitle(selectedDateKey, todayKey, lang);
  const headerSubtitle = hasActiveFilter
    ? t('filteringLabel', { label: activeFilterLabel })
    : formatWeekHeaderSubtitle(weekDays, lang);

  return (
    <div
      className="relative pb-[calc(7.5rem+env(safe-area-inset-bottom))]"
      onTouchStart={(e) => {
        if (!onRefresh || refreshing || hasOpenSheet || window.scrollY > 2) {
          ptrStartRef.current = null;
          return;
        }
        const touch = e.touches[0];
        if (!touch) return;
        ptrStartRef.current = { x: touch.clientX, y: touch.clientY, active: false };
      }}
      onTouchMove={(e) => {
        const start = ptrStartRef.current;
        if (!start || refreshing || dragAxisRef.current === 'x') return;
        const touch = e.touches[0];
        if (!touch) return;
        const dy = touch.clientY - start.y;
        const dx = touch.clientX - start.x;
        if (!start.active) {
          if (dy > 10 && dy > Math.abs(dx) * 1.4 && window.scrollY <= 2) {
            start.active = true;
          } else if (Math.abs(dx) > 10 || dy < -4) {
            ptrStartRef.current = null;
            setPullPx(0);
            return;
          }
        }
        if (start.active && dy > 0) {
          setPullPx(Math.min(PTR_MAX, Math.round(dy * 0.45)));
        }
      }}
      onTouchEnd={() => {
        const start = ptrStartRef.current;
        ptrStartRef.current = null;
        if (!start?.active) {
          setPullPx(0);
          return;
        }
        if (pullPx >= PTR_THRESHOLD && onRefresh && !refreshing) {
          setRefreshing(true);
          setPullPx(44);
          Promise.resolve(onRefresh()).finally(() => {
            window.setTimeout(() => {
              setRefreshing(false);
              setPullPx(0);
            }, 320);
          });
        } else {
          setPullPx(0);
        }
      }}
      onTouchCancel={() => {
        ptrStartRef.current = null;
        if (!refreshing) setPullPx(0);
      }}
    >
      {/* Pull-to-refresh monochrome indicator */}
      {pullPx > 0 || refreshing ? (
        <div
          style={{ height: `${refreshing ? 44 : pullPx}px` }}
          className="flex items-center justify-center overflow-hidden transition-[height] duration-200"
        >
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] px-3 py-1 text-[11px] font-medium text-muted-foreground">
            <RefreshCw
              strokeWidth={1.75}
              className={cn(
                'w-3.5 h-3.5 transition-transform',
                refreshing && 'animate-spin text-foreground',
                !refreshing && pullPx >= PTR_THRESHOLD && 'rotate-180 text-foreground',
              )}
            />
            <span>
              {refreshing
                ? t('refreshingLabel')
                : pullPx >= PTR_THRESHOLD
                  ? t('releaseToRefresh')
                  : t('pullToRefresh')}
            </span>
          </div>
        </div>
      ) : null}

      {/* Unified 3-column Header: PanelLeft | Relative Date + Month/Range | Single Cross-Fade Clock/Target */}
      <PageHeader
        onOpenSidebar={onOpenSidebar}
        hasActiveFilter={hasActiveFilter}
        title={headerTitle}
        subtitle={<span className="tabular-nums">{headerSubtitle}</span>}
        className="mb-3 lg:mb-4"
        actions={
          <IconButton
            variant="surface-elevated"
            size="md"
            onClick={() => {
              if (isTodaySelected) {
                onOpenTimer();
              } else {
                onSelectDateKey(todayKey);
              }
            }}
            aria-label={isTodaySelected ? t('openTimer') : t('today')}
            title={isTodaySelected ? t('openTimer') : t('today')}
          >
            <span className="relative w-[18px] h-[18px] flex items-center justify-center">
              <Timer
                strokeWidth={1.75}
                className={cn(
                  'w-[18px] h-[18px] absolute inset-0 transition-all duration-200 ease-out',
                  isTodaySelected
                    ? 'opacity-100 scale-100'
                    : 'opacity-0 scale-75 pointer-events-none',
                )}
              />
              <TargetTodayIcon
                className={cn(
                  'w-[18px] h-[18px] absolute inset-0 transition-all duration-200 ease-out',
                  !isTodaySelected
                    ? 'opacity-100 scale-100'
                    : 'opacity-0 scale-75 pointer-events-none',
                )}
              />
            </span>
          </IconButton>
        }
        below={
          <div className="hidden lg:flex items-center justify-between gap-3 flex-wrap">
            <SegmentedControl
              size="sm"
              fullWidth={false}
              value={homeFilter}
              onValueChange={setHomeFilter}
              options={[
                { value: 'today', label: t('filterTodayView') },
                { value: 'tasks', label: t('filterAllTasks') },
                { value: 'habits', label: t('filterAllHabits') },
              ]}
            />

            <SegmentedControl
              size="sm"
              fullWidth={false}
              value={settings.viewMode}
              onValueChange={(next) => onUpdateSettings({ viewMode: next })}
              className="hidden xl:inline-grid"
              options={[
                {
                  value: 'compact',
                  icon: <Menu className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  ariaLabel: t('viewCompact'),
                  title: t('viewCompact'),
                },
                {
                  value: 'weekly',
                  icon: <Columns3 className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  ariaLabel: t('viewWeekly'),
                  title: t('viewWeekly'),
                },
                {
                  value: 'monthly',
                  icon: <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  ariaLabel: t('viewMonthly'),
                  title: t('viewMonthly'),
                },
                {
                  value: 'yearly',
                  icon: <Grid3x3 className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  ariaLabel: t('viewYearly'),
                  title: t('viewYearly'),
                },
              ]}
            />
          </div>
        }
      />

      {/* Swipeable 7-Card Week Date Strip with live sliding track (+ desktop prev/next buttons) */}
      <div className="mb-3 lg:mb-5 flex items-center gap-2">
        <IconButton
          variant="surface"
          size="md"
          onClick={() => onSelectDateKey(prevWeekAnchor)}
          aria-label={t('prevWeek')}
          className="hidden lg:inline-flex"
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>

        <div
          ref={weekStripRef}
          className="flex-1 min-w-0 overflow-hidden touch-pan-y select-none"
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
              <SlidingPillTrack
                key={pIdx}
                activeKey={panel.activeKey}
                resetKey={panel.days[0]?.dateKey}
                className="w-full shrink-0 grid grid-cols-7 gap-1.5"
                pillClassName="rounded-xl lg:rounded-lg bg-foreground/10 border border-[var(--border-strong)]"
              >
                {panel.days.map((day) => {
                  const isSelected = day.dateKey === panel.activeKey;
                  return (
                    <button
                      key={day.dateKey}
                      type="button"
                      data-pill-active={isSelected ? 'true' : undefined}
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
                        'relative rounded-xl lg:rounded-lg py-1.5 lg:py-2 flex flex-col items-center justify-center border border-[var(--border-subtle)]/60 bg-[var(--bg-surface)] transition-colors cursor-pointer',
                        isSelected
                          ? 'text-foreground font-semibold'
                          : 'text-[var(--text-secondary)] hover:border-[var(--border-subtle)]',
                      )}
                    >
                      <span className="relative z-10 flex flex-col items-center">
                        <span
                          className={cn(
                            'text-[10px] leading-none font-medium transition-colors',
                            isSelected ? 'text-foreground' : 'text-[var(--text-muted)]',
                          )}
                        >
                          {day.shortTop}
                        </span>
                        <span className="text-[15px] leading-none font-semibold tabular-nums mt-1">
                          {day.dayNumber}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </SlidingPillTrack>
            ))}
          </div>
        </div>

        <IconButton
          variant="surface"
          size="md"
          onClick={() => onSelectDateKey(nextWeekAnchor)}
          aria-label={t('nextWeek')}
          className="hidden lg:inline-flex"
        >
          <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>
      </div>

      {/* Active Filter Chip Strip */}
      {hasActiveFilter ? (
        <div className="flex items-center gap-2 flex-wrap mb-3">
          <Chip variant="selected" size="sm" onClick={() => setHomeFilter('today')}>
            <span>{activeFilterLabel}</span>
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Chip>
        </div>
      ) : null}

      {/* Main Card Lists */}
      <div className="space-y-5">
        {/* Tasks Section */}
        {displayedTasks.length > 0 || homeFilter === 'tasks' ? (
          <section>
            <button
              type="button"
              onClick={() => setTasksCollapsed((v) => !v)}
              className="w-full flex items-center justify-between py-1.5 mb-2 cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <ListChecks className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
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
                    strokeWidth={1.75}
                  />
                </span>
              </div>
            </button>

            {!tasksCollapsed ? (
              displayedTasks.length === 0 ? (
                <EmptyState compact description={t('emptyTasksFilter')} />
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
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
                <Rows3 className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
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
                    strokeWidth={1.75}
                  />
                </span>
              </div>
            </button>

            {!dailyCollapsed ? (
              <div
                className={cn(
                  settings.viewMode === 'yearly'
                    ? 'space-y-3'
                    : 'grid grid-cols-1 xl:grid-cols-2 gap-3 items-start',
                )}
              >
                {dailyList.length === 0 ? (
                  <EmptyState compact description={t('emptyDaily')} className="xl:col-span-2" />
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
                <CircleDashed className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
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
                    strokeWidth={1.75}
                  />
                </span>
              </div>
            </button>

            {!otherCollapsed ? (
              <div
                className={cn(
                  settings.viewMode === 'yearly'
                    ? 'space-y-3'
                    : 'grid grid-cols-1 xl:grid-cols-2 gap-3 items-start',
                )}
              >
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
    </div>
  );
}
