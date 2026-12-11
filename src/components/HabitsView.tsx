import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Columns3,
  Grid3x3,
  LayoutGrid,
  Menu,
  RefreshCw,
  Rows3,
  SlidersHorizontal,
  Timer,
  X,
} from 'lucide-react';
import { HabitCard } from '@/components/HabitCard';
import { TaskCard } from '@/components/TaskCard';
import {
  AnimatedGroupSection,
  Chip,
  EmptyState,
  IconButton,
  PageHeader,
  SegmentedControl,
  SegmentedProgressBorder,
  SlidingPillTrack,
  StaticAnimatedCardGrid,
  getGroupCardStackStyle,
  useStackSlotOffsets,
} from '@/components/app';
import {
  addDays,
  buildHabitSkipsByDate,
  buildMeasureByDate,
  buildQuitResetDates,
  calculateHabitStreakAsOf,
  formatRelativeDateTitle,
  formatWeekHeaderSubtitle,
  getMondayWeekDays,
  getQuitDaysOnDate,
  getQuitElapsedMs,
  isHabitQuitPaused,
  normalizeHabitGoalType,
  resolveEntryEffectiveDateKey,
  type SkipMode,
  type WeekDayInfo,
} from '@/lib/date';
import { formatElapsedAriaLabel, formatElapsedTwoLines } from '@/lib/elapsed';
import { buildHabitTotalsByDateForHabit, isFreeNoteEntry } from '@/lib/journalNotes';
import {
  getEffectiveGroupCollapsed,
  getGroupProgress,
  getOverdueTasks,
  getRestrictOnlyGroupProgress,
  groupHabitsByPeriod,
  isHabitCompletedInPeriod,
  isRestrictOnlyGroup,
  sortHabitsInGroup,
  type GroupCollapseRecord,
  type HabitCompletionSnapshot,
  type HabitGroupKey,
} from '@/lib/grouping';
import { useI18n } from '@/lib/i18n';
import type {
  GroupCollapseMotionState,
  GroupCollapseTimings,
} from '@/lib/groupMotion';
import { recordFlipExecution, recordLayoutRender } from '@/lib/layoutDebug';
import { shouldRunFlipLayout } from '@/lib/layoutStability';
import { FLIP_SLIDE_DURATION_MS, prefersReducedMotion } from '@/lib/motionTiming';
import { useIsPageCovered } from '@/lib/pageCover';
import { cn, getActiveHabits } from '@/lib/utils';
import type {
  ActiveTimerState,
  AppSettings,
  Habit,
  HabitEntry,
  ViewMode,
} from '@/types/habit';

export type HomeFilter = 'today' | 'tasks' | 'habits';

interface HabitsViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  settings: AppSettings;
  selectedDateKey: string;
  todayKey: string;
  homeFilter: HomeFilter;
  onChangeHomeFilter: (next: HomeFilter) => void;
  delayedDoneById: ReadonlyMap<string, boolean>;
  collapseRecords: Partial<Record<HabitGroupKey, GroupCollapseRecord>>;
  onToggleGroupCollapsed: (
    key: Exclude<HabitGroupKey, 'other'>,
    isRestrictOnly: boolean,
    delayedGroupDone: boolean,
  ) => void;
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
const FLIP_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';

interface PeriodHabitGridItem {
  habit: Habit;
  totalsByDate: Map<string, number>;
  skipToday: SkipMode | undefined;
  quitResetDates: Set<string>;
  measureByDate: Map<string, number>;
  habitEntries: HabitEntry[];
  isCompleted: boolean;
  currentStreak: number;
  quitLines: { line1: string; line2?: string; ariaLabel?: string } | null;
}

interface PeriodHabitGridProps {
  items: PeriodHabitGridItem[];
  animateContextKey: string;
  viewMode: ViewMode;
  weekDays: WeekDayInfo[];
  selectedDateKey: string;
  todayKey: string;
  dayRolloverHour: number;
  isFuture: boolean;
  activeTimer: ActiveTimerState | null;
  suppressFlip?: boolean;
  groupCollapsed?: boolean;
  groupMotion?: GroupCollapseMotionState;
  groupTimings?: GroupCollapseTimings;
  onSelectHabit: (habit: Habit) => void;
  onSelectDateKey: (dateKey: string) => void;
  onQuickAction: (habit: Habit) => void;
}

function PeriodHabitGrid({
  items,
  animateContextKey,
  viewMode,
  weekDays,
  selectedDateKey,
  todayKey,
  dayRolloverHour,
  isFuture,
  activeTimer,
  suppressFlip = false,
  groupCollapsed = false,
  groupMotion,
  groupTimings,
  onSelectHabit,
  onSelectDateKey,
  onQuickAction,
}: PeriodHabitGridProps) {
  recordLayoutRender('PeriodHabitGrid');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const itemElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevRectsRef = useRef<Map<string, { left: number; top: number }>>(new Map());
  const prevOrderRef = useRef<string>('');
  const prevContextRef = useRef<string>(animateContextKey);
  const cleanupFnsRef = useRef<Map<string, () => void>>(new Map());

  const clearItemAnimation = (id: string) => {
    const cleanup = cleanupFnsRef.current.get(id);
    if (cleanup) {
      cleanup();
      cleanupFnsRef.current.delete(id);
    }
  };

  const clearAllAnimations = () => {
    for (const cleanup of cleanupFnsRef.current.values()) {
      cleanup();
    }
    cleanupFnsRef.current.clear();
  };

  useEffect(() => {
    const handleResize = () => {
      clearAllAnimations();
      prevOrderRef.current = '';
      prevRectsRef.current = new Map();
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      clearAllAnimations();
    };
  }, []);

  const orderedIds = items.map((item) => item.habit.id);
  const orderSignature = orderedIds.join(',');

  useStackSlotOffsets(itemElsRef, orderedIds, viewMode);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (suppressFlip) {
      const hadRunningFlip = cleanupFnsRef.current.size > 0;
      const orderChangedWhileSuppressed =
        prevOrderRef.current !== '' && prevOrderRef.current !== orderSignature;
      if (hadRunningFlip || orderChangedWhileSuppressed) {
        clearAllAnimations();
        prevOrderRef.current = '';
        prevRectsRef.current = new Map();
      }
      return;
    }

    const action = shouldRunFlipLayout({
      prevContext: prevContextRef.current,
      nextContext: animateContextKey,
      prevOrderSignature: prevOrderRef.current,
      nextOrderSignature: orderSignature,
      reducedMotion: prefersReducedMotion(),
    });

    if (action === 'skip') {
      return;
    }

    const currentItems = itemsRef.current;
    const containerRect = container.getBoundingClientRect();
    const nextRects = new Map<string, { left: number; top: number }>();

    for (const item of currentItems) {
      const el = itemElsRef.current.get(item.habit.id);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      nextRects.set(item.habit.id, {
        left: r.left - containerRect.left,
        top: r.top - containerRect.top,
      });
    }

    if (action === 'reset') {
      clearAllAnimations();
      prevContextRef.current = animateContextKey;
      prevOrderRef.current = orderSignature;
      prevRectsRef.current = nextRects;
      return;
    }

    const animatedNodes: { id: string; el: HTMLDivElement; dy: number }[] = [];

    for (const item of currentItems) {
      const id = item.habit.id;
      const el = itemElsRef.current.get(id);
      const prevPos = prevRectsRef.current.get(id);
      const nextPos = nextRects.get(id);
      if (!el || !prevPos || !nextPos) continue;

      const dx = prevPos.left - nextPos.left;
      const dy = prevPos.top - nextPos.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;

      clearItemAnimation(id);
      el.style.transition = 'none';
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      el.style.willChange = 'transform';
      el.style.zIndex = dy > 0 ? '1' : '2';
      animatedNodes.push({ id, el, dy });
    }

    if (animatedNodes.length > 0) {
      recordFlipExecution();
      void container.offsetHeight;
      const rafId = window.requestAnimationFrame(() => {
        for (const { id, el } of animatedNodes) {
          el.style.transition = `transform ${FLIP_SLIDE_DURATION_MS}ms ${FLIP_EASING}`;
          el.style.transform = 'translate3d(0, 0, 0)';

          const finish = () => {
            el.style.transition = '';
            el.style.transform = '';
            el.style.willChange = '';
            el.style.zIndex = '';
            el.removeEventListener('transitionend', onTransitionEnd);
            window.clearTimeout(fallbackTimer);
            cleanupFnsRef.current.delete(id);
          };
          const onTransitionEnd = (ev: TransitionEvent) => {
            if (ev.target === el && ev.propertyName === 'transform') {
              finish();
            }
          };
          el.addEventListener('transitionend', onTransitionEnd);
          const fallbackTimer = window.setTimeout(finish, FLIP_SLIDE_DURATION_MS + 60);
          cleanupFnsRef.current.set(id, () => {
            el.removeEventListener('transitionend', onTransitionEnd);
            window.clearTimeout(fallbackTimer);
            el.style.transition = '';
            el.style.transform = '';
            el.style.willChange = '';
            el.style.zIndex = '';
          });
        }
      });

      // If unmounted or interrupted before rAF fires
      for (const { id, el } of animatedNodes) {
        if (!cleanupFnsRef.current.has(id)) {
          cleanupFnsRef.current.set(id, () => {
            window.cancelAnimationFrame(rafId);
            el.style.transition = '';
            el.style.transform = '';
            el.style.willChange = '';
            el.style.zIndex = '';
          });
        }
      }
    }

    prevContextRef.current = animateContextKey;
    prevOrderRef.current = orderSignature;
    prevRectsRef.current = nextRects;
  }, [orderSignature, animateContextKey, suppressFlip]);

  const shouldAnimateStack = Boolean(groupMotion?.shouldAnimate);
  const isAnimatingStack = Boolean(groupMotion?.isAnimating);

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative',
        viewMode === 'yearly'
          ? 'space-y-3'
          : 'grid grid-cols-1 xl:grid-cols-2 gap-3 items-start',
      )}
    >
      {items.map((item, idx) => (
        <div
          key={item.habit.id}
          ref={(node) => {
            if (node) {
              itemElsRef.current.set(item.habit.id, node);
            } else {
              itemElsRef.current.delete(item.habit.id);
            }
          }}
          className="min-w-0 relative"
        >
          <div
            className="group-collapse-card relative"
            style={getGroupCardStackStyle(
              idx,
              items.length,
              groupCollapsed,
              shouldAnimateStack,
              isAnimatingStack,
              groupTimings,
            )}
          >
            <HabitCard
              habit={item.habit}
              viewMode={viewMode}
              weekDays={weekDays}
              selectedDateKey={selectedDateKey}
              todayKey={todayKey}
              dayRolloverHour={dayRolloverHour}
              isFuture={isFuture}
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
          </div>
        </div>
      ))}
    </div>
  );
}

export function HabitsView({
  habits,
  entries,
  settings,
  selectedDateKey,
  todayKey,
  homeFilter,
  onChangeHomeFilter,
  delayedDoneById,
  collapseRecords,
  onToggleGroupCollapsed,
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
  recordLayoutRender('HabitsView');
  const { lang, t } = useI18n();
  const isPageCovered = useIsPageCovered();
  const [overdueCollapsed, setOverdueCollapsed] = useState(false);
  const [otherCollapsed, setOtherCollapsed] = useState(false);

  const toggleGroupCollapsed = (
    key: HabitGroupKey,
    isRestrictOnly: boolean,
    delayedGroupDone: boolean,
  ) => {
    if (key === 'other') {
      setOtherCollapsed((prev) => !prev);
      return;
    }
    onToggleGroupCollapsed(key, isRestrictOnly, delayedGroupDone);
  };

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

  const activeHabits = getActiveHabits(habits);

  const overdueTasks =
    homeFilter === 'habits' ? [] : getOverdueTasks(habits, entries, { todayKey });

  // Per-date habit state
  const nonTaskHabits = activeHabits.filter((h) => h.type !== 'task');
  const enriched = nonTaskHabits.map((habit) => {
    const totalsByDate = buildHabitTotalsByDateForHabit(habit, entries, settings.dayRolloverHour);
    const skipByDate = buildHabitSkipsByDate(entries, habit.id);
    const quitResetDates = buildQuitResetDates(entries, habit.id);
    const measureByDate = buildMeasureByDate(entries, habit.id);
    const habitEntries =
      habit.type === 'journal'
        ? entries
            .filter(
              (e) =>
                !e.deletedAt &&
                (isFreeNoteEntry(e) || (e.habitId === habit.id && e.kind === 'skip')),
            )
            .map((e) => {
              const dk = resolveEntryEffectiveDateKey(e, settings.dayRolloverHour);
              return dk === e.dateKey ? e : { ...e, dateKey: dk };
            })
        : entries.filter((e) => !e.deletedAt && e.habitId === habit.id);
    const skipToday = skipByDate.get(selectedDateKey);

    const isCompleted = isHabitCompletedInPeriod(habit, entries, selectedDateKey, {
      totalsByDate,
      measureByDate,
      dayRolloverHour: settings.dayRolloverHour,
    });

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

    let quitLines: { line1: string; line2?: string; ariaLabel?: string } | null = null;
    if (habit.type === 'quit') {
      if (!habit.quitStartedAt) {
        quitLines = { line1: '—', line2: '' };
      } else if (isTodaySelected) {
        const elapsedMs = getQuitElapsedMs(habit, nowMs);
        const live = formatElapsedTwoLines(elapsedMs);
        const paused = isHabitQuitPaused(habit, nowMs);
        const ariaBase = formatElapsedAriaLabel(elapsedMs, lang);
        quitLines = {
          line1: live.line1,
          line2: paused ? t('quitPausedLabel') : live.line2,
          ariaLabel: paused ? `${ariaBase}, ${t('quitPausedLabel')}` : ariaBase,
        };
      } else if (isFutureSelected) {
        quitLines = { line1: '—', line2: '' };
      } else {
        const days = getQuitDaysOnDate(
          habit,
          habitEntries,
          selectedDateKey,
          settings.dayRolloverHour,
          quitResetDates,
        );
        quitLines =
          days === null
            ? { line1: '—', line2: '' }
            : {
                line1: t('quitDaysCount', { n: days }),
                line2: '',
                ariaLabel: t('quitDaysCount', { n: days }),
              };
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

  const groupedRaw = homeFilter === 'tasks' ? [] : groupHabitsByPeriod(nonTaskHabits);
  const enrichedById = new Map(enriched.map((item) => [item.habit.id, item]));
  const completionSnapshotsById = new Map<string, HabitCompletionSnapshot>(
    enriched.map((item) => [
      item.habit.id,
      {
        totalsByDate: item.totalsByDate,
        measureByDate: item.measureByDate,
        dayRolloverHour: settings.dayRolloverHour,
      },
    ]),
  );

  const delayedContextKey = `${selectedDateKey}|${todayKey}|${homeFilter}`;

  const visibleHabitGroups = groupedRaw
    .map(({ key, habits: groupHabits }) => {
      const baseOrdered = [...groupHabits].sort((a, b) => a.sortOrder - b.sortOrder);

      if (key === 'other') {
        const list = baseOrdered
          .map((h) => enrichedById.get(h.id))
          .filter((item): item is (typeof enriched)[number] => Boolean(item));
        return {
          key,
          items: list,
          progress: null,
          restrictProgress: null,
          isRestrictOnly: false,
          hasNormalHabits: false,
          delayedGroupDone: false,
        };
      }

      const normalHabits = baseOrdered.filter(
        (h) => normalizeHabitGoalType(h.goalType) !== 'negative',
      );
      const hasNormalHabits = normalHabits.length > 0;
      const restrictOnly = isRestrictOnlyGroup(key, baseOrdered);
      const delayedGroupDone =
        hasNormalHabits && normalHabits.every((h) => Boolean(delayedDoneById.get(h.id)));

      const progress = hasNormalHabits
        ? getGroupProgress(baseOrdered, entries, selectedDateKey, completionSnapshotsById)
        : null;
      const restrictProgress = restrictOnly
        ? getRestrictOnlyGroupProgress(
            baseOrdered,
            entries,
            selectedDateKey,
            completionSnapshotsById,
          )
        : null;

      const sortedHabits = sortHabitsInGroup(baseOrdered, delayedDoneById);
      let list = sortedHabits
        .map((h) => enrichedById.get(h.id))
        .filter((item): item is (typeof enriched)[number] => Boolean(item));
      if (settings.completedBehavior === 'hide') {
        list = list.filter((item) => !item.isCompleted && !item.skipToday);
      }

      return {
        key,
        items: list,
        progress,
        restrictProgress,
        isRestrictOnly: restrictOnly,
        hasNormalHabits,
        delayedGroupDone,
      };
    })
    .filter((group) => group.items.length > 0);

  const getGroupMeta = (key: HabitGroupKey) => {
    switch (key) {
      case 'day':
        return { icon: Rows3, label: t('dailySection') };
      case 'week':
        return { icon: CalendarRange, label: t('weeklySection') };
      case 'month':
        return { icon: Calendar, label: t('monthlySection') };
      case 'year':
        return { icon: CalendarClock, label: t('yearlySection') };
      case 'custom':
        return { icon: SlidersHorizontal, label: t('customSection') };
      case 'other':
        return { icon: CircleDashed, label: t('otherSection') };
    }
  };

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
        if (!onRefresh || refreshing || isPageCovered || window.scrollY > 2) {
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
        subtitle={<span className="block truncate tabular-nums">{headerSubtitle}</span>}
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
                  'w-[18px] h-[18px] absolute inset-0 transition-[opacity,transform] duration-200 ease-out',
                  isTodaySelected
                    ? 'opacity-100 scale-100'
                    : 'opacity-0 scale-75 pointer-events-none',
                )}
              />
              <TargetTodayIcon
                className={cn(
                  'w-[18px] h-[18px] absolute inset-0 transition-[opacity,transform] duration-200 ease-out',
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
              onValueChange={onChangeHomeFilter}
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
          <Chip variant="selected" size="sm" onClick={() => onChangeHomeFilter('today')}>
            <span>{activeFilterLabel}</span>
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Chip>
        </div>
      ) : null}

      {/* Main Card Lists */}
      <div className="space-y-5">
        {/* Overdue Tasks Section (topmost, hidden when empty) */}
        {overdueTasks.length > 0 ? (
          <AnimatedGroupSection
            isCollapsed={overdueCollapsed}
            contextKey={delayedContextKey}
            cardCount={overdueTasks.length}
            renderHeader={(chevronStyle) => (
              <button
                type="button"
                onClick={() => setOverdueCollapsed((v) => !v)}
                className="w-full flex items-center justify-between py-1.5 mb-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-2 h-2 rounded-full bg-[var(--dot-red)] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-[15px] font-medium text-[var(--text-primary)]">
                    {t('overdueSection')}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-sm text-[var(--text-muted)] tabular-nums">
                    {overdueTasks.length}
                  </span>
                  <span className="w-7 h-7 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)]">
                    <ChevronDown
                      style={chevronStyle}
                      className={cn(
                        'w-4 h-4 group-collapse-chevron',
                        overdueCollapsed && '-rotate-90',
                      )}
                      strokeWidth={1.75}
                    />
                  </span>
                </div>
              </button>
            )}
          >
            {({ motion, timings }) => (
              <StaticAnimatedCardGrid
                ids={overdueTasks.map((task) => task.id)}
                layoutKey="overdue"
                className="grid grid-cols-1 xl:grid-cols-2 gap-2.5"
                isCollapsed={overdueCollapsed}
                motion={motion}
                timings={timings}
                renderItem={(_id, idx) => {
                  const task = overdueTasks[idx];
                  return (
                    <TaskCard
                      task={task}
                      done={false}
                      todayKey={todayKey}
                      overdueSectionStyle
                      onEdit={onEditTask}
                      onToggle={onToggleTask}
                    />
                  );
                }}
              />
            )}
          </AnimatedGroupSection>
        ) : null}

        {/* Overdue Tasks Only — non-overdue tasks live in Calendar tab (MonthlyView / TaskCalendar) */}
        {homeFilter === 'tasks' && overdueTasks.length === 0 ? (
          <EmptyState compact description={t('emptyTasksFilter')} />
        ) : null}

        {/* Period-Grouped Habit Sections */}
        {visibleHabitGroups.map(
          ({
            key,
            items,
            progress,
            restrictProgress,
            isRestrictOnly,
            delayedGroupDone,
          }) => {
            const { icon: GroupIcon, label } = getGroupMeta(key);
            const isCollapsed =
              key === 'other'
                ? otherCollapsed
                : getEffectiveGroupCollapsed(collapseRecords[key], isRestrictOnly);
            const showNormalProgressRing =
              key !== 'other' && progress !== null && progress.total > 0;
            const showRestrictProgressRing =
              key !== 'other' && restrictProgress !== null;
            const showProgressRing = showNormalProgressRing || showRestrictProgressRing;
            const groupProgressRatio = progress?.ratio ?? 0;
            const groupProgressOffset =
              100 - Math.min(100, Math.max(0, Math.round(groupProgressRatio * 1000) / 10));

            return (
              <AnimatedGroupSection
                key={key}
                isCollapsed={isCollapsed}
                contextKey={delayedContextKey}
                cardCount={items.length}
                renderHeader={(chevronStyle) => (
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapsed(key, isRestrictOnly, delayedGroupDone)}
                    className="w-full flex items-center justify-between py-1.5 mb-2 cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5">
                      <GroupIcon className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
                      <span className="text-[15px] font-medium text-[var(--text-primary)]">
                        {label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm text-[var(--text-muted)] tabular-nums">
                        {items.length}
                      </span>
                      {showProgressRing ? (
                        <span className="relative w-8 h-8 rounded-full bg-[var(--bg-surface-2)] flex items-center justify-center text-[var(--text-secondary)]">
                          {showRestrictProgressRing ? (
                            <SegmentedProgressBorder
                              size={32}
                              radius={16}
                              strokeWidth={2.5}
                              trackStrokeWidth={2.5}
                              segments={1}
                              layers={[
                                {
                                  from: 0,
                                  to: restrictProgress.ratio,
                                  color: 'primary',
                                  direction: 'ccw',
                                },
                              ]}
                              trackColor="var(--border-subtle)"
                              progressColor="var(--text-primary)"
                              trackOpacity={1}
                              transitionDurationMs={480}
                              transitionTimingFunction="cubic-bezier(0.22, 1, 0.36, 1)"
                            />
                          ) : (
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
                                data-active={groupProgressRatio > 0 ? 'true' : 'false'}
                                style={{
                                  strokeDashoffset: groupProgressOffset,
                                  opacity: groupProgressRatio > 0 ? 1 : 0,
                                }}
                                className="group-progress-ring-arc"
                              />
                            </svg>
                          )}
                          <ChevronDown
                            style={chevronStyle}
                            className={cn(
                              'w-4 h-4 relative z-10 group-collapse-chevron',
                              isCollapsed && '-rotate-90',
                            )}
                            strokeWidth={1.75}
                          />
                        </span>
                      ) : (
                        <span className="w-7 h-7 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)]">
                          <ChevronDown
                            style={chevronStyle}
                            className={cn(
                              'w-4 h-4 group-collapse-chevron',
                              isCollapsed && '-rotate-90',
                            )}
                            strokeWidth={1.75}
                          />
                        </span>
                      )}
                    </div>
                  </button>
                )}
              >
                {({ motion, timings }) =>
                  key === 'other' ? (
                    <StaticAnimatedCardGrid
                      ids={items.map((item) => item.habit.id)}
                      layoutKey={settings.viewMode}
                      className={cn(
                        settings.viewMode === 'yearly'
                          ? 'space-y-3'
                          : 'grid grid-cols-1 xl:grid-cols-2 gap-3 items-start',
                      )}
                      isCollapsed={isCollapsed}
                      motion={motion}
                      timings={timings}
                      renderItem={(_id, idx) => {
                        const item = items[idx];
                        return (
                          <HabitCard
                            habit={item.habit}
                            viewMode={settings.viewMode}
                            weekDays={weekDays}
                            selectedDateKey={selectedDateKey}
                            todayKey={todayKey}
                            dayRolloverHour={settings.dayRolloverHour}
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
                        );
                      }}
                    />
                  ) : (
                    <PeriodHabitGrid
                      items={items}
                      animateContextKey={`${delayedContextKey}|${settings.viewMode}`}
                      viewMode={settings.viewMode}
                      weekDays={weekDays}
                      selectedDateKey={selectedDateKey}
                      todayKey={todayKey}
                      dayRolloverHour={settings.dayRolloverHour}
                      isFuture={isFutureSelected}
                      activeTimer={activeTimer}
                      suppressFlip={isCollapsed || motion.isAnimating}
                      groupCollapsed={isCollapsed}
                      groupMotion={motion}
                      groupTimings={timings}
                      onSelectHabit={onSelectHabit}
                      onSelectDateKey={onSelectDateKey}
                      onQuickAction={onQuickAction}
                    />
                  )
                }
              </AnimatedGroupSection>
            );
          },
        )}

        {homeFilter !== 'tasks' &&
        visibleHabitGroups.length === 0 &&
        overdueTasks.length === 0 ? (
          <EmptyState compact description={t('emptyDaily')} />
        ) : null}
      </div>
    </div>
  );
}
