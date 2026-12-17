import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Ban, Flame, Scale, Smile } from 'lucide-react';
import {
  IconButton,
  SegmentedProgressBorder,
  SlidingPillTrack,
} from '@/components/app';
import { Card } from '@/components/ui';
import {
  formatFullMonthYear,
  getMonthCalendarGrid,
  getQuitDayIntensity,
  getWeekdayHeaders,
  parseDateKey,
  type SkipMode,
} from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { getProgressRingState } from '@/lib/progressRing';
import { cn } from '@/lib/utils';
import type {
  Habit,
  HabitEntry,
  HabitGoalPeriod,
  HabitGoalType,
} from '@/types/habit';

export interface DetailMonthCalendarCardProps {
  habit: Habit;
  initialDateKey: string;
  selectedDateKey: string;
  todayKey: string;
  viewYear: number;
  viewMonth0: number;
  selectedStreak: number;
  isMeasure: boolean;
  targetBased: boolean;
  goalType: HabitGoalType;
  goalPeriod: HabitGoalPeriod;
  step: number;
  habitStartKey: string;
  totalsByDate: Map<string, number>;
  skipByDate: Map<string, SkipMode>;
  resetDates: Set<string>;
  measureByDate: Map<string, number>;
  habitEntries: HabitEntry[];
  onChangeSelectedDateKey: (dateKey: string) => void;
  onChangeViewMonth: (year: number, month0: number) => void;
}

export function DetailMonthCalendarCard({
  habit,
  initialDateKey,
  selectedDateKey,
  todayKey,
  viewYear,
  viewMonth0,
  selectedStreak,
  isMeasure,
  targetBased,
  goalType,
  goalPeriod,
  step,
  habitStartKey,
  totalsByDate,
  skipByDate,
  resetDates,
  measureByDate,
  habitEntries,
  onChangeSelectedDateKey,
  onChangeViewMonth,
}: DetailMonthCalendarCardProps) {
  const { lang, t } = useI18n();

  const calSwipeRef = useRef<HTMLDivElement | null>(null);
  const calSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const calDragAxisRef = useRef<'x' | 'y' | null>(null);
  const calSwipedRef = useRef(false);
  const calSnapTimerRef = useRef<number | null>(null);
  const [calDragOffsetPx, setCalDragOffsetPx] = useState(0);
  const [calSnapTarget, setCalSnapTarget] = useState<'prev' | 'next' | 'reset' | null>(null);

  const calPanelRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const [calContainerHeight, setCalContainerHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (calSnapTimerRef.current !== null) {
        window.clearTimeout(calSnapTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setCalDragOffsetPx(0);
    setCalSnapTarget(null);
    calSwipedRef.current = false;
  }, [habit.id, initialDateKey, todayKey]);

  useLayoutEffect(() => {
    const measure = () => {
      const prevEl = calPanelRefs.current[0];
      const currEl = calPanelRefs.current[1];
      const nextEl = calPanelRefs.current[2];
      let targetH: number | undefined;
      if (calSnapTarget === 'prev') {
        targetH = prevEl?.offsetHeight;
      } else if (calSnapTarget === 'next') {
        targetH = nextEl?.offsetHeight;
      } else if (calDragOffsetPx > 0) {
        targetH = Math.max(currEl?.offsetHeight || 0, prevEl?.offsetHeight || 0) || undefined;
      } else if (calDragOffsetPx < 0) {
        targetH = Math.max(currEl?.offsetHeight || 0, nextEl?.offsetHeight || 0) || undefined;
      } else {
        targetH = currEl?.offsetHeight;
      }
      if (targetH && targetH > 0) {
        setCalContainerHeight(targetH);
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [habit, viewYear, viewMonth0, calSnapTarget, calDragOffsetPx, lang]);

  const prevMonthDt = new Date(viewYear, viewMonth0 - 1, 1, 12, 0, 0, 0);
  const nextMonthDt = new Date(viewYear, viewMonth0 + 1, 1, 12, 0, 0, 0);
  const prevGrid = getMonthCalendarGrid(prevMonthDt.getFullYear(), prevMonthDt.getMonth());
  const grid = getMonthCalendarGrid(viewYear, viewMonth0);
  const nextGrid = getMonthCalendarGrid(nextMonthDt.getFullYear(), nextMonthDt.getMonth());
  const weekdayHeaders = getWeekdayHeaders(lang);

  const todayParsed = parseDateKey(todayKey);
  const isViewingTodayCalendar =
    selectedDateKey === todayKey &&
    viewYear === todayParsed.getFullYear() &&
    viewMonth0 === todayParsed.getMonth();

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth0 + delta, 1, 12, 0, 0, 0);
    onChangeViewMonth(dt.getFullYear(), dt.getMonth());
  };

  const finishCalendarSwipe = (dx: number) => {
    if (calSnapTimerRef.current !== null) {
      window.clearTimeout(calSnapTimerRef.current);
      calSnapTimerRef.current = null;
    }
    const width = calSwipeRef.current?.clientWidth || 320;
    const threshold = Math.min(54, width * 0.16);

    if (Math.abs(dx) >= threshold) {
      const dir: 'prev' | 'next' = dx > 0 ? 'prev' : 'next';
      setCalSnapTarget(dir);
      setCalDragOffsetPx(0);
      calSnapTimerRef.current = window.setTimeout(() => {
        calSnapTimerRef.current = null;
        setCalSnapTarget(null);
        calSwipedRef.current = false;
        shiftMonth(dir === 'next' ? 1 : -1);
      }, 220);
    } else if (Math.abs(dx) > 0) {
      setCalSnapTarget('reset');
      setCalDragOffsetPx(0);
      calSnapTimerRef.current = window.setTimeout(() => {
        calSnapTimerRef.current = null;
        setCalSnapTarget(null);
        calSwipedRef.current = false;
      }, 200);
    } else {
      setCalDragOffsetPx(0);
      calSwipedRef.current = false;
    }
  };

  const jumpToToday = () => {
    if (calSnapTimerRef.current !== null) {
      window.clearTimeout(calSnapTimerRef.current);
      calSnapTimerRef.current = null;
    }
    setCalSnapTarget(null);
    setCalDragOffsetPx(0);
    const dt = parseDateKey(todayKey);
    onChangeSelectedDateKey(todayKey);
    onChangeViewMonth(dt.getFullYear(), dt.getMonth());
  };

  const handleSelectCalendarDate = (dateKey: string, inMonth: boolean) => {
    if (dateKey > todayKey && habit.type !== 'quit') return;
    onChangeSelectedDateKey(dateKey);
    if (!inMonth) {
      const dt = parseDateKey(dateKey);
      onChangeViewMonth(dt.getFullYear(), dt.getMonth());
    }
  };

  return (
    <Card className="lg:col-span-5 p-4 select-none">
      {/* Calendar Header: [ Streak ] [ Month Year ] [ Locate Today ] */}
      <div className="flex items-center justify-between gap-2 mb-4">
        <div
          title={
            habit.type === 'mood' || (habit.goalPeriod && habit.goalPeriod !== 'day' && !isMeasure)
              ? t(
                  habit.goalPeriod === 'week'
                    ? 'measureStreakWeekTooltip'
                    : habit.goalPeriod === 'month'
                      ? 'measureStreakMonthTooltip'
                      : habit.goalPeriod === 'year'
                        ? 'measureStreakYearTooltip'
                        : habit.goalPeriod === 'custom'
                          ? 'measureStreakCustomTooltip'
                          : 'measureStreakDayTooltip',
                  { n: selectedStreak },
                )
              : !isMeasure
                ? t('streakTooltip', { n: selectedStreak })
                : undefined
          }
          className="h-9 min-w-[36px] px-3 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold tabular-nums shrink-0"
        >
          {habit.type === 'quit' ? (
            <>
              <Ban
                strokeWidth={1.75}
                className={cn(
                  'w-3.5 h-3.5',
                  selectedStreak > 0
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]',
                )}
              />
              <span
                className={
                  selectedStreak > 0
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }
              >
                {selectedStreak}
              </span>
            </>
          ) : habit.type === 'mood' ? (
            <>
              <Smile
                className={cn(
                  'w-4 h-4',
                  selectedStreak > 0
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]',
                )}
                strokeWidth={1.75}
              />
              <span
                className={
                  selectedStreak > 0
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }
              >
                {selectedStreak}
              </span>
            </>
          ) : habit.type === 'weight' ? (
            <Scale className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
          ) : (
            <>
              <span
                className={
                  selectedStreak > 0
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }
              >
                {selectedStreak}
              </span>
              <Flame
                strokeWidth={1.75}
                className={cn(
                  'w-3.5 h-3.5',
                  selectedStreak > 0
                    ? 'fill-current text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]',
                )}
              />
            </>
          )}
        </div>

        <div className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] truncate text-center">
          {formatFullMonthYear(viewYear, viewMonth0, lang)}
        </div>

        <IconButton
          variant="surface-elevated"
          size="sm"
          disabled={isViewingTodayCalendar}
          onClick={jumpToToday}
          aria-label={t('today')}
          title={t('today')}
          className="h-9 w-9 disabled:opacity-40"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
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
      </div>

      {/* Swipeable 3-Panel Month Calendar */}
      <div
        ref={calSwipeRef}
        style={calContainerHeight !== undefined ? { height: `${calContainerHeight}px` } : undefined}
        className="overflow-hidden touch-pan-y select-none cursor-grab active:cursor-grabbing transition-[height] duration-200 ease-out"
        onTouchStart={(e) => {
          if (calSnapTarget) return;
          const touch = e.touches[0];
          if (!touch) return;
          calSwipeStartRef.current = { x: touch.clientX, y: touch.clientY };
          calDragAxisRef.current = null;
          calSwipedRef.current = false;
        }}
        onTouchMove={(e) => {
          if (calSnapTarget) return;
          const start = calSwipeStartRef.current;
          const touch = e.touches[0];
          if (!start || !touch) return;
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;

          if (calDragAxisRef.current === null) {
            if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
            if (Math.abs(dx) > Math.abs(dy)) {
              calDragAxisRef.current = 'x';
              calSwipedRef.current = true;
            } else {
              calDragAxisRef.current = 'y';
              return;
            }
          }
          if (calDragAxisRef.current === 'x') {
            setCalDragOffsetPx(dx);
          }
        }}
        onTouchEnd={(e) => {
          const start = calSwipeStartRef.current;
          const axis = calDragAxisRef.current;
          calSwipeStartRef.current = null;
          calDragAxisRef.current = null;
          if (axis !== 'x' || !start) {
            setCalDragOffsetPx(0);
            return;
          }
          const touch = e.changedTouches[0];
          const dx = touch ? touch.clientX - start.x : calDragOffsetPx;
          finishCalendarSwipe(dx);
        }}
        onTouchCancel={() => {
          const hadDrag = calDragAxisRef.current === 'x';
          calSwipeStartRef.current = null;
          calDragAxisRef.current = null;
          if (hadDrag) {
            finishCalendarSwipe(calDragOffsetPx);
          } else {
            setCalDragOffsetPx(0);
          }
        }}
        onPointerDown={(e) => {
          if (calSnapTarget || e.pointerType === 'touch') return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          const startX = e.clientX;
          const startY = e.clientY;
          let lockedX = false;
          calSwipedRef.current = false;

          const handleMove = (ev: PointerEvent) => {
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            if (!lockedX) {
              if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
              if (Math.abs(dx) > Math.abs(dy)) {
                lockedX = true;
                calSwipedRef.current = true;
              } else {
                cleanup();
                return;
              }
            }
            setCalDragOffsetPx(dx);
          };

          const handleUp = (ev: PointerEvent) => {
            cleanup();
            if (lockedX) {
              finishCalendarSwipe(ev.clientX - startX);
            }
          };

          const handleCancel = () => {
            cleanup();
            if (lockedX) {
              finishCalendarSwipe(0);
            }
          };

          const cleanup = () => {
            window.removeEventListener('pointermove', handleMove);
            window.removeEventListener('pointerup', handleUp);
            window.removeEventListener('pointercancel', handleCancel);
          };

          window.addEventListener('pointermove', handleMove);
          window.addEventListener('pointerup', handleUp);
          window.addEventListener('pointercancel', handleCancel);
        }}
      >
        <div
          style={{
            transform:
              calSnapTarget === 'prev'
                ? 'translate3d(0%, 0, 0)'
                : calSnapTarget === 'next'
                  ? 'translate3d(-66.666667%, 0, 0)'
                  : `translate3d(calc(-33.333333% + ${calDragOffsetPx}px), 0, 0)`,
            transition: calSnapTarget ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
          }}
          className="flex items-start w-[300%] will-change-transform"
        >
          {[prevGrid, grid, nextGrid].map((panelGrid, panelIdx) => (
            <div
              key={panelIdx}
              ref={(el) => {
                calPanelRefs.current[panelIdx] = el;
              }}
              className="w-1/3 shrink-0 px-0.5"
            >
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-[var(--text-muted)] pb-2">
                {weekdayHeaders.map((w) => (
                  <div key={w}>{w}</div>
                ))}
              </div>

              <SlidingPillTrack
                activeKey={
                  panelGrid.some((c) => c.dateKey === selectedDateKey)
                    ? selectedDateKey
                    : null
                }
                resetKey={panelGrid[15]?.dateKey}
                className="grid grid-cols-7 gap-y-1.5 gap-x-1"
                pillClassName="rounded-full bg-[var(--pill-bg)] ring-2 ring-[var(--border-strong)]/50 ring-offset-2 ring-offset-[var(--bg-surface)]"
              >
                {panelGrid.map((cell) => {
                  const isSelected = cell.dateKey === selectedDateKey;
                  const isToday = cell.dateKey === todayKey;
                  const isFuture = cell.dateKey > todayKey;
                  const daySkip = !isFuture ? skipByDate.get(cell.dateKey) : undefined;

                  let cellRatio = 0;
                  let cellRing = null as ReturnType<typeof getProgressRingState> | null;
                  if (targetBased) {
                    const dv = totalsByDate.get(cell.dateKey) || 0;
                    const isValidCell =
                      goalType === 'negative'
                        ? !isFuture && cell.dateKey >= habitStartKey
                        : !isFuture && dv > 0;
                    const cellHabit =
                      goalPeriod !== 'day' && goalType === 'positive'
                        ? {
                            ...habit,
                            type: 'timer' as const,
                            target: Math.max(1, step),
                          }
                        : habit;
                    cellRing = getProgressRingState(cellHabit, dv, {
                      isValidDate: isValidCell,
                      lang,
                    });
                  } else if (!isFuture) {
                    if (habit.type === 'quit') {
                      const qLevel = getQuitDayIntensity(
                        habit,
                        cell.dateKey,
                        todayKey,
                        resetDates,
                        habitEntries,
                      );
                      cellRatio = qLevel === 4 ? 1 : qLevel === 1 ? 0.2 : 0;
                    } else if (isMeasure) {
                      const mVal = measureByDate.get(cell.dateKey);
                      cellRatio =
                        mVal !== undefined ? (habit.type === 'mood' ? mVal / 5 : 1) : 0;
                    }
                  }
                  const hasAnyProgress = cellRing
                    ? cellRing.visible &&
                      (cellRing.layers.length > 0 || goalType === 'negative')
                    : cellRatio > 0;
                  const tileDisabled = isFuture && habit.type !== 'quit';

                  return (
                    <div key={cell.dateKey} className="flex items-center justify-center py-0.5">
                      <button
                        type="button"
                        disabled={tileDisabled}
                        data-pill-active={isSelected ? 'true' : undefined}
                        onClick={() => {
                          if (calSwipedRef.current) return;
                          handleSelectCalendarDate(cell.dateKey, cell.inMonth);
                        }}
                        className={cn(
                          'relative w-9 h-9 rounded-full flex items-center justify-center text-[13px] tabular-nums transition-colors select-none after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]',
                          !cell.inMonth && !isSelected && 'opacity-40',
                          isFuture && !isSelected && 'opacity-40',
                          isFuture && habit.type !== 'quit' && 'cursor-not-allowed',
                          !tileDisabled && 'cursor-pointer',
                          isSelected
                            ? 'text-[var(--pill-fg)] font-semibold'
                            : isToday
                              ? 'bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold hover:opacity-90'
                              : cell.inMonth
                                ? 'text-[var(--text-primary)] font-medium hover:bg-[var(--bg-surface-2)]'
                                : 'text-[var(--text-muted)] font-normal hover:bg-[var(--bg-surface-2)]/60',
                        )}
                      >
                        {hasAnyProgress && !isSelected ? (
                          <SegmentedProgressBorder
                            size={36}
                            radius={18}
                            strokeWidth={2}
                            segments={cellRing ? cellRing.segments : 1}
                            ratio={cellRing ? undefined : cellRatio}
                            layers={cellRing ? cellRing.layers : undefined}
                            trackColor="var(--border-strong)"
                            progressColor="var(--text-primary)"
                            trackOpacity={
                              (cellRing?.segments ?? 1) > 1 ? 0.45 : 0.16
                            }
                            hideTrackWhenComplete
                          />
                        ) : !hasAnyProgress && daySkip && !isSelected ? (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0.5 rounded-full border border-dashed border-[var(--border-strong)]/60"
                          />
                        ) : null}

                        <span
                          className={cn(
                            'relative leading-none',
                            isSelected && 'z-10',
                          )}
                        >
                          {cell.dayNumber}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </SlidingPillTrack>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
