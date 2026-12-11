import { useMemo } from 'react';
import { SlidingPillTrack } from '@/components/app';
import { formatFullMonthYear, getMonthCalendarGrid, getWeekdayHeaders } from '@/lib/date';
import { useI18n } from '@/lib/i18n';
import { formatTaskFullDateWithWeekday, type TaskDotPriority } from '@/lib/tasks';
import { useMonthSwipe } from '@/lib/useMonthSwipe';
import { cn } from '@/lib/utils';

interface TaskMonthGridProps {
  year: number;
  monthIndex0: number;
  todayKey: string;
  selectedDateKey: string;
  dotByDateKey: ReadonlyMap<string, TaskDotPriority | null>;
  onSelectDate: (dateKey: string) => void;
  onShiftMonth: (delta: number) => void;
  className?: string;
}

const DOT_COLOR_CLASS: Record<TaskDotPriority, string> = {
  high: 'bg-[var(--dot-red)]',
  medium: 'bg-[var(--dot-yellow)]',
  low: 'bg-[var(--dot-blue)]',
  none: 'bg-[var(--dot-gray)] opacity-60',
};

const DOT_ARIA_KEY: Record<
  TaskDotPriority,
  'taskDotHighAria' | 'taskDotMediumAria' | 'taskDotLowAria' | 'taskDotNoneAria'
> = {
  high: 'taskDotHighAria',
  medium: 'taskDotMediumAria',
  low: 'taskDotLowAria',
  none: 'taskDotNoneAria',
};

export function TaskMonthGrid({
  year,
  monthIndex0,
  todayKey,
  selectedDateKey,
  dotByDateKey,
  onSelectDate,
  onShiftMonth,
  className,
}: TaskMonthGridProps) {
  const { lang, t } = useI18n();
  const weekdayHeaders = getWeekdayHeaders(lang);

  const prevDate = useMemo(() => new Date(year, monthIndex0 - 1, 1), [year, monthIndex0]);
  const nextDate = useMemo(() => new Date(year, monthIndex0 + 1, 1), [year, monthIndex0]);

  const prevGrid = useMemo(
    () => getMonthCalendarGrid(prevDate.getFullYear(), prevDate.getMonth()),
    [prevDate],
  );
  const currGrid = useMemo(() => getMonthCalendarGrid(year, monthIndex0), [year, monthIndex0]);
  const nextGrid = useMemo(
    () => getMonthCalendarGrid(nextDate.getFullYear(), nextDate.getMonth()),
    [nextDate],
  );

  const { containerRef, panelRefs, containerHeight, trackStyle, handlers, swipedRef, isSnapping, shift } =
    useMonthSwipe({
      onShift: onShiftMonth,
      measureKey: `${year}-${monthIndex0}-${lang}`,
    });

  const panels = useMemo(
    () => [
      { grid: prevGrid, interactive: false },
      { grid: currGrid, interactive: true },
      { grid: nextGrid, interactive: false },
    ],
    [prevGrid, currGrid, nextGrid],
  );

  return (
    <div
      role="region"
      aria-label={formatFullMonthYear(year, monthIndex0, lang)}
      onKeyDown={(e) => {
        if (e.key === 'PageUp') {
          e.preventDefault();
          shift(-1);
        } else if (e.key === 'PageDown') {
          e.preventDefault();
          shift(1);
        }
      }}
      className={cn(
        'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden p-2.5 sm:p-3',
        className,
      )}
    >
      <div className="grid grid-cols-7 gap-x-1 py-3">
        {weekdayHeaders.map((hdr) => (
          <div
            key={hdr}
            className="text-xs font-medium text-center text-[var(--text-secondary)] select-none"
          >
            {hdr}
          </div>
        ))}
      </div>

      <div
        ref={containerRef}
        style={containerHeight !== undefined ? { height: `${containerHeight}px` } : undefined}
        {...handlers}
        className="overflow-hidden touch-pan-y select-none transition-[height] duration-200 ease-out motion-reduce:transition-none"
      >
        <div style={trackStyle} className="flex items-start w-[300%] will-change-transform">
          {panels.map((panel, panelIdx) => {
            const hasSelectedInPanel = panel.grid.some((c) => c.dateKey === selectedDateKey);
            return (
              <div
                key={panelIdx}
                ref={(el) => {
                  panelRefs.current[panelIdx] = el;
                }}
                className="w-1/3 shrink-0"
              >
                <SlidingPillTrack
                  activeKey={hasSelectedInPanel ? selectedDateKey : null}
                  resetKey={panel.grid[0]?.dateKey}
                  className="grid grid-cols-7 gap-x-1 gap-y-1"
                  pillClassName="rounded-xl bg-[var(--pill-bg)]"
                >
                  {panel.grid.map((cell) => {
                    const dot = dotByDateKey.get(cell.dateKey) ?? null;
                    const isSelected = cell.dateKey === selectedDateKey;
                    const isToday = cell.dateKey === todayKey;
                    const baseLabel = formatTaskFullDateWithWeekday(cell.dateKey, lang);
                    const fullAriaLabel = dot ? `${baseLabel}, ${t(DOT_ARIA_KEY[dot])}` : baseLabel;

                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        data-pill-active={isSelected ? 'true' : undefined}
                        aria-pressed={isSelected}
                        aria-current={isToday ? 'date' : undefined}
                        aria-label={fullAriaLabel}
                        tabIndex={panel.interactive ? 0 : -1}
                        aria-hidden={!panel.interactive}
                        onClick={() => {
                          if (!panel.interactive || isSnapping) return;
                          if (swipedRef.current) {
                            swipedRef.current = false;
                            return;
                          }
                          onSelectDate(cell.dateKey);
                        }}
                        className={cn(
                          'relative z-10 w-full h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors select-none',
                          'after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]',
                          panel.interactive ? 'cursor-pointer' : 'pointer-events-none',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-surface)]',
                          isSelected
                            ? 'text-[var(--pill-fg)] font-semibold'
                            : cn(
                                isToday
                                  ? 'border border-[var(--border-strong)] font-semibold'
                                  : 'font-medium',
                                panel.interactive && 'hover:bg-foreground/[0.05]',
                                !cell.inMonth
                                  ? 'text-[var(--text-primary)]/40'
                                  : cell.dateKey > todayKey && !dot
                                    ? 'text-[var(--text-primary)]/50'
                                    : 'text-[var(--text-primary)]',
                              ),
                        )}
                      >
                        <span className="text-[13px] leading-none tabular-nums">
                          {cell.dayNumber}
                        </span>
                        <span className="h-2 flex items-center justify-center" aria-hidden="true">
                          {dot ? (
                            <span className={cn('w-1.5 h-1.5 rounded-full', DOT_COLOR_CLASS[dot])} />
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </SlidingPillTrack>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
