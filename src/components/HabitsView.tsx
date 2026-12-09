import { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  Calendar,
  ChevronDown,
  ChevronLeft,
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
  SlidersHorizontal,
  Sprout,
  Timer,
  X,
} from 'lucide-react';
import { HabitCard } from '@/components/HabitCard';
import { TaskCard } from '@/components/TaskCard';
import {
  AppSheet,
  Chip,
  EmptyState,
  IconButton,
  PageHeader,
  SegmentedControl,
  SlidingPillTrack,
} from '@/components/app';
import { Button, Card, Input } from '@/components/ui';
import {
  addDays,
  buildHabitSkipsByDate,
  buildHabitTotalsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  calculateHabitStreakAsOf,
  formatFullDate,
  formatMonthYear,
  formatQuitDuration,
  getHabitPeriodTotal,
  getMondayWeekDays,
  getQuitDaysOnDate,
  isHabitGoalSatisfied,
  isHabitQuitPaused,
  parseDateKey,
} from '@/lib/date';
import { useBackStack, useHasOpenSheet } from '@/lib/backStack';
import { useI18n } from '@/lib/i18n';
import { cn, createId, matchesSearch } from '@/lib/utils';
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
  onOpenSettings: () => void;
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
  onOpenSettings,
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
  const hasOpenSheet = useHasOpenSheet();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [desktopCreateOpen, setDesktopCreateOpen] = useState(false);
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('today');
  const [selectedListId, setSelectedListId] = useState<string>('all');
  const [newListNameInput, setNewListNameInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [listsCollapsed, setListsCollapsed] = useState(false);
  const [displayCollapsed, setDisplayCollapsed] = useState(false);
  const [tasksCollapsed, setTasksCollapsed] = useState(false);
  const [dailyCollapsed, setDailyCollapsed] = useState(false);
  const [otherCollapsed, setOtherCollapsed] = useState(false);

  useBackStack({
    enabled: drawerOpen,
    kind: 'sidebar',
    onBack: () => setDrawerOpen(false),
  });

  useBackStack({
    enabled: fabOpen,
    kind: 'popover',
    onBack: () => setFabOpen(false),
  });

  useBackStack({
    enabled: desktopCreateOpen,
    kind: 'popover',
    onBack: () => setDesktopCreateOpen(false),
  });

  useEffect(() => {
    if (hasOpenSheet) {
      setFabOpen(false);
      setDesktopCreateOpen(false);
    }
  }, [hasOpenSheet]);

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
  const customLists = settings.customLists || [];
  const activeCustomList =
    selectedListId !== 'all'
      ? customLists.find((l) => l.id === selectedListId) || null
      : null;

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

  const matchesListFilter = (habit: Habit) =>
    !activeCustomList || (habit.listId || 'default') === activeCustomList.id;

  const filterAndSort = (section: 'daily' | 'other') => {
    if (homeFilter === 'tasks') return [];
    let list = enriched.filter(
      (item) =>
        item.habit.section === section &&
        matchesListFilter(item.habit) &&
        matchesSearch(item.habit.name, searchQuery),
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
          (item) =>
            item.habit.section === 'daily' &&
            matchesListFilter(item.habit) &&
            matchesSearch(item.habit.name, searchQuery),
        );
  const dailyTotalCount = allDailyInSection.length;
  const dailyCompletedCount = allDailyInSection.filter((item) => item.isCompleted).length;
  const dailyProgressRatio = dailyTotalCount > 0 ? dailyCompletedCount / dailyTotalCount : 0;

  const dailyList = filterAndSort('daily');
  const otherList = filterAndSort('other');
  const hasActiveFilterOrSearch =
    homeFilter !== 'today' || Boolean(activeCustomList) || searchQuery.trim().length > 0;
  const totalDisplayedCount = displayedTasks.length + dailyList.length + otherList.length;

  return (
    <div className="relative pb-[calc(8.5rem+env(safe-area-inset-bottom))] lg:pb-10">
      {/* Unified Header (Main Tab: centered title + balanced left/right controls, zero divider) */}
      <PageHeader
        title={t('habits')}
        subtitle={
          <span className="tabular-nums">
            {isTodaySelected
              ? formatMonthYear(selectedParsed.getFullYear(), selectedParsed.getMonth(), lang)
              : formatFullDate(selectedDateKey, lang)}
          </span>
        }
        className="mb-3 lg:mb-4"
        leftActions={
          <div className="inline-flex lg:hidden items-center gap-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-0.5">
            <IconButton
              variant="ghost"
              size="sm"
              active={drawerOpen}
              onClick={() => setDrawerOpen(true)}
              aria-label={t('displayOptions')}
            >
              <Menu className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </IconButton>
            <IconButton
              variant="ghost"
              size="sm"
              onClick={onOpenStats}
              aria-label={t('openStats')}
            >
              <BarChart2 className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </IconButton>
          </div>
        }
        actions={
          <>
            {/* Mobile Action Controls */}
            <div className="flex lg:hidden items-center gap-1">
              <IconButton
                variant="surface-elevated"
                size="sm"
                onClick={onManualSync}
                title={syncStatus.message || t('syncNasTooltip')}
                aria-label={t('syncNasAria')}
                badgeDot={syncStatus.state === 'error'}
              >
                <RefreshCw
                  className={cn('w-[17px] h-[17px]', syncStatus.state === 'syncing' && 'animate-spin')}
                  strokeWidth={1.75}
                />
              </IconButton>

              {!isTodaySelected ? (
                <IconButton
                  variant="surface-elevated"
                  size="sm"
                  onClick={() => onSelectDateKey(todayKey)}
                  aria-label={t('today')}
                  title={t('today')}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-[17px] h-[17px]"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="6.5" />
                    <line x1="12" y1="2.5" x2="12" y2="5.5" />
                    <line x1="12" y1="18.5" x2="12" y2="21.5" />
                    <line x1="2.5" y1="12" x2="5.5" y2="12" />
                    <line x1="18.5" y1="12" x2="21.5" y2="12" />
                    <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
                  </svg>
                </IconButton>
              ) : (
                <IconButton
                  variant="surface-elevated"
                  size="sm"
                  onClick={onOpenTimer}
                  aria-label={t('openTimer')}
                >
                  <Timer className="w-[17px] h-[17px]" strokeWidth={1.75} />
                  {isTimerActive ? (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--pill-bg)] animate-ping" />
                  ) : null}
                </IconButton>
              )}

              <IconButton
                variant="surface-elevated"
                size="sm"
                onClick={onOpenSettings}
                aria-label={t('openSettings')}
                title={t('openSettings')}
              >
                <SlidersHorizontal className="w-[17px] h-[17px]" strokeWidth={1.75} />
              </IconButton>
            </div>

            {/* Desktop Action Controls */}
            <div className="hidden lg:flex items-center gap-2">
              <div className="relative w-48 xl:w-56">
                <Search
                  className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('drawerSearchPlaceholder')}
                  className="pl-8 pr-8 h-9 text-xs"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    aria-label={t('clearSearch')}
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                ) : null}
              </div>

              {!isTodaySelected ? (
                <IconButton
                  variant="surface-elevated"
                  size="md"
                  onClick={() => onSelectDateKey(todayKey)}
                  aria-label={t('today')}
                  title={t('today')}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-4 h-4"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="6.5" />
                    <line x1="12" y1="2.5" x2="12" y2="5.5" />
                    <line x1="12" y1="18.5" x2="12" y2="21.5" />
                    <line x1="2.5" y1="12" x2="5.5" y2="12" />
                    <line x1="18.5" y1="12" x2="21.5" y2="12" />
                    <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
                  </svg>
                </IconButton>
              ) : null}

              <IconButton
                variant="surface-elevated"
                size="md"
                onClick={() => setManageOpen(true)}
                aria-label={t('drawerManageLists')}
                title={t('drawerManageLists')}
              >
                <Settings className="w-4 h-4" strokeWidth={1.75} />
              </IconButton>

              <div className="relative">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setDesktopCreateOpen((v) => !v)}
                >
                  <Plus className="w-4 h-4" strokeWidth={1.75} />
                  <span>{t('fabOpenMenu')}</span>
                </Button>

                {desktopCreateOpen ? (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setDesktopCreateOpen(false)}
                    />
                    <Card className="absolute right-0 top-11 z-50 w-64 shadow-2xl p-1.5 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDesktopCreateOpen(false);
                          onOpenNewHabit();
                        }}
                        className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
                      >
                        <span className="w-8 h-8 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                          <Sprout className="w-4 h-4" strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            {t('speedDialHabit')}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {t('speedDialHabitDesc')}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDesktopCreateOpen(false);
                          onCreateTask();
                        }}
                        className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
                      >
                        <span className="w-8 h-8 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                          <CircleCheck className="w-4 h-4" strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            {t('speedDialTask')}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {t('speedDialTaskDesc')}
                          </div>
                        </div>
                      </button>
                    </Card>
                  </>
                ) : null}
              </div>
            </div>
          </>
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
              options={
                [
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
                ]
              }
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
              pillClassName="rounded-xl lg:rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)]"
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
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:border-[var(--border-subtle)]',
                    )}
                  >
                    <span className="relative z-10 flex flex-col items-center">
                      <span
                        className={cn(
                          'text-[10px] leading-none font-medium transition-colors',
                          isSelected ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]',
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

      {/* Active Filter / Search Chip Strip */}
      {hasActiveFilterOrSearch ? (
        <div className="flex items-center gap-2 flex-wrap mb-3">
          {homeFilter !== 'today' ? (
            <Chip variant="selected" size="sm" onClick={() => setHomeFilter('today')}>
              <span>
                {homeFilter === 'tasks' ? t('filterAllTasks') : t('filterAllHabits')}
              </span>
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Chip>
          ) : null}
          {activeCustomList ? (
            <Chip variant="selected" size="sm" onClick={() => setSelectedListId('all')}>
              <span>{activeCustomList.name}</span>
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Chip>
          ) : null}
          {searchQuery.trim() ? (
            <Chip variant="default" size="sm" onClick={() => setSearchQuery('')}>
              <Search className="w-3 h-3" strokeWidth={1.75} />
              <span>“{searchQuery.trim()}”</span>
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Chip>
          ) : null}
        </div>
      ) : null}

      {/* Main Card Lists */}
      {searchQuery.trim() && totalDisplayedCount === 0 ? (
        <EmptyState
          description={t('emptySearchResults', { query: searchQuery.trim() })}
        />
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
      )}

      {/* Left Slide-Out Drawer (Image 3: Danh sách / Bộ lọc + Hiển thị thói quen) */}
      {drawerOpen ? (
        <>
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-40 bg-[var(--backdrop-scrim)] backdrop-blur-[1px]"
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
                      strokeWidth={1.75}
                    />
                  </button>
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                </div>

                {!listsCollapsed ? (
                  <SlidingPillTrack
                    activeKey={selectedListId === 'all' ? `filter:${homeFilter}` : `list:${selectedListId}`}
                    className="space-y-1"
                    pillClassName="rounded-full bg-[var(--bg-surface-2)]"
                  >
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
                      const active = homeFilter === opt.id && selectedListId === 'all';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-pill-active={active ? 'true' : undefined}
                          onClick={() => {
                            setHomeFilter(opt.id);
                            setSelectedListId('all');
                            setDrawerOpen(false);
                          }}
                          className={cn(
                            'relative z-10 w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-full text-sm transition-colors cursor-pointer',
                            active
                              ? 'text-[var(--text-primary)] font-semibold'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/60 font-medium',
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4" strokeWidth={1.75} />
                            </span>
                            <span className="truncate">{opt.label}</span>
                          </div>
                          <span className="text-xs text-[var(--text-muted)] tabular-nums pr-1">
                            {opt.count}
                          </span>
                        </button>
                      );
                    })}
                    {customLists.map((list) => {
                      const active = selectedListId === list.id;
                      const count = nonTaskHabits.filter(
                        (h) => (h.listId || 'default') === list.id,
                      ).length;
                      return (
                        <button
                          key={list.id}
                          type="button"
                          data-pill-active={active ? 'true' : undefined}
                          onClick={() => {
                            setHomeFilter('habits');
                            setSelectedListId(list.id);
                            setDrawerOpen(false);
                          }}
                          className={cn(
                            'relative z-10 w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-full text-sm transition-colors cursor-pointer',
                            active
                              ? 'text-[var(--text-primary)] font-semibold'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/60 font-medium',
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                              <Rows3 className="w-4 h-4" strokeWidth={1.75} />
                            </span>
                            <span className="truncate">{list.name}</span>
                          </div>
                          <span className="text-xs text-[var(--text-muted)] tabular-nums pr-1">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </SlidingPillTrack>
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
                      strokeWidth={1.75}
                    />
                  </button>
                  <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                </div>

                {!displayCollapsed ? (
                  <SlidingPillTrack
                    activeKey={settings.viewMode}
                    className="space-y-1"
                    pillClassName="rounded-full bg-[var(--bg-surface-2)]"
                  >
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
                          data-pill-active={active ? 'true' : undefined}
                          onClick={() => {
                            onUpdateSettings({ viewMode: opt.id });
                            setDrawerOpen(false);
                          }}
                          className={cn(
                            'relative z-10 w-full flex items-center gap-3 px-2.5 py-1.5 rounded-full text-sm transition-colors cursor-pointer',
                            active
                              ? 'text-[var(--text-primary)] font-semibold'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]/60 font-medium',
                          )}
                        >
                          <span className="w-8 h-8 rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" strokeWidth={1.75} />
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </SlidingPillTrack>
                ) : null}
              </div>
            </div>

            {/* Bottom Search & Manage Button */}
            <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setDrawerOpen(false);
                  }}
                  placeholder={t('drawerSearchPlaceholder')}
                  className="pl-10 pr-8 h-10 rounded-full text-xs"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    aria-label={t('clearSearch')}
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                ) : null}
              </div>

              <Button
                variant="primary"
                size="lg"
                className="w-full text-xs"
                onClick={() => {
                  setDrawerOpen(false);
                  setManageOpen(true);
                }}
              >
                <Settings className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{t('drawerManageLists')}</span>
              </Button>

              <Button
                variant="secondary"
                size="lg"
                className="w-full text-xs"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenSettings();
                }}
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{t('openSettings')}</span>
              </Button>
            </div>
          </aside>
        </>
      ) : null}

      {/* Manage Lists / Display Preferences Modal */}
      <AppSheet
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        size="compact"
        title={t('drawerManageLists')}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
              {t('completedBehaviorLabel')}
            </div>
            <SlidingPillTrack
              activeKey={settings.completedBehavior}
              className="space-y-1.5"
              pillClassName="rounded-full bg-[var(--pill-bg)] shadow-2xs"
            >
              {(
                [
                  { id: 'keep', label: t('behaviorKeep') },
                  { id: 'bottom', label: t('behaviorBottom') },
                  { id: 'hide', label: t('behaviorHide') },
                ] as Array<{ id: CompletedBehavior; label: string }>
              ).map((opt) => {
                const active = settings.completedBehavior === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-pill-active={active ? 'true' : undefined}
                    onClick={() => onUpdateSettings({ completedBehavior: opt.id })}
                    className={cn(
                      'relative w-full min-h-[44px] text-left px-4 py-2.5 rounded-full text-xs font-medium border cursor-pointer transition-colors',
                      active
                        ? 'bg-transparent text-[var(--pill-fg)] border-transparent font-semibold'
                        : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
                    )}
                  >
                    <span className={cn('relative', active && 'z-10')}>{opt.label}</span>
                  </button>
                );
              })}
            </SlidingPillTrack>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
              {t('themeLabel')}
            </div>
            <SegmentedControl
              value={settings.theme}
              onValueChange={(next: ThemeMode) => onUpdateSettings({ theme: next })}
              options={[
                { value: 'dark', label: t('themeDark') },
                { value: 'light', label: t('themeLight') },
              ]}
            />
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              {t('customListsManageTitle')}
            </div>
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = newListNameInput.trim();
                if (!trimmed) return;
                const nextList = { id: createId(), name: trimmed };
                onUpdateSettings({ customLists: [...customLists, nextList] });
                setNewListNameInput('');
              }}
            >
              <Input
                value={newListNameInput}
                onChange={(e) => setNewListNameInput(e.target.value)}
                placeholder={t('listNamePlaceholder')}
                className="h-10 text-xs"
              />
              <Button type="submit" variant="primary" size="md" className="min-h-[40px] text-xs">
                {t('createListOption')}
              </Button>
            </form>

            {customLists.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)] py-1">
                {t('customListsEmpty')}
              </div>
            ) : (
              <div className="space-y-1.5">
                {customLists.map((list) => {
                  const active = selectedListId === list.id;
                  return (
                    <div
                      key={list.id}
                      className="flex items-center justify-between gap-2 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] pl-4 pr-1.5 py-0.5 min-h-[44px]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedListId(active ? 'all' : list.id);
                          setHomeFilter(active ? 'today' : 'habits');
                          setManageOpen(false);
                        }}
                        className={cn(
                          'flex-1 min-h-[40px] text-left text-xs truncate cursor-pointer',
                          active ? 'font-bold text-[var(--text-primary)]' : 'font-medium text-[var(--text-secondary)]',
                        )}
                      >
                        {list.name}
                      </button>
                      <IconButton
                        variant="ghost"
                        size="sm"
                        aria-label={t('delete')}
                        onClick={() => {
                          if (selectedListId === list.id) setSelectedListId('all');
                          onUpdateSettings({
                            customLists: customLists.filter((item) => item.id !== list.id),
                          });
                        }}
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </IconButton>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </AppSheet>

      {/* Speed-dial Dim Overlay & Stacked Task / Habit Cards */}
      {fabOpen ? (
        <>
          <div
            onClick={() => setFabOpen(false)}
            className="fixed inset-0 z-40 bg-[var(--backdrop-scrim)] backdrop-blur-[1px]"
          />
          <div className="fixed z-50 right-3 bottom-[140px] w-[min(392px,calc(100vw-4.5rem))] lg:right-8 lg:bottom-[104px] space-y-3">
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
                  <CircleCheck className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div className="text-[14px] text-[var(--text-secondary)] mt-0.5">
                  {t('speedDialTaskDesc')}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.75} />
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
                  <Sprout className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div className="text-[14px] text-[var(--text-secondary)] mt-0.5">
                  {t('speedDialHabitDesc')}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.75} />
            </button>
          </div>
        </>
      ) : null}

      {/* Mobile Floating + / X Speed-Dial Action Button (Desktop uses top-right + CTA) */}
      <IconButton
        size="fab"
        variant={fabOpen ? 'surface-elevated' : 'primary'}
        onClick={() => setFabOpen((v) => !v)}
        aria-label={fabOpen ? t('fabCloseMenu') : t('fabOpenMenu')}
        aria-hidden={hasOpenSheet && !fabOpen}
        tabIndex={hasOpenSheet && !fabOpen ? -1 : undefined}
        className={cn(
          'lg:hidden fixed right-4 bottom-[78px] transition-all duration-[350ms] ease-[cubic-bezier(0.32,0.72,0,1)]',
          fabOpen ? 'z-50 border-[var(--border-strong)]/60' : 'z-30',
          hasOpenSheet && !fabOpen && 'translate-y-24 opacity-0 pointer-events-none',
        )}
      >
        {fabOpen ? (
          <X className="w-5 h-5" strokeWidth={1.75} />
        ) : (
          <Plus className="w-6 h-6" strokeWidth={2.25} />
        )}
      </IconButton>
    </div>
  );
}
