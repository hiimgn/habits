import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { addDays, formatDateKey, parseDateKey } from '@/lib/date';
import { useI18n, type Lang } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const ITEM_HEIGHT = 44;
const TAP_SCROLL_DURATION_MS = 180;
const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const VI_WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;
const EN_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function formatWheelDateLabel(dateKey: string, lang: Lang, showWeekday = false): string {
  const dt = parseDateKey(dateKey);
  const ddNum = dt.getDate();
  const dd = String(ddNum).padStart(2, '0');
  const monthIdx = dt.getMonth();
  const yyyy = dt.getFullYear();
  if (showWeekday) {
    const yy = String(yyyy).slice(-2);
    if (lang === 'vi') {
      return `${VI_WEEKDAYS_SHORT[dt.getDay()]}, ${ddNum} Thg ${monthIdx + 1} '${yy}`;
    }
    return `${EN_WEEKDAYS_SHORT[dt.getDay()]}, ${ddNum} ${EN_MONTHS_SHORT[monthIdx]} '${yy}`;
  }
  if (lang === 'vi') {
    return `${dd} Thg ${monthIdx + 1} ${yyyy}`;
  }
  return `${dd} ${EN_MONTHS_SHORT[monthIdx]} ${yyyy}`;
}

function daysDiff(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export interface WheelOption<T extends string | number> {
  value: T;
  label: string;
}

interface WheelColumnProps<T extends string | number> {
  items: WheelOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
  visibleRows?: 3 | 5;
  showHighlight?: boolean;
  isEditing: boolean;
  onStartEdit: () => void;
  renderEditor: () => ReactNode;
}

const EXP_DECAY_K = 5.0;
const EXP_DECAY_NORM = 1 - Math.exp(-EXP_DECAY_K);

function applyItemStyle(el: HTMLButtonElement | null, dist: number) {
  if (!el) return;
  if (dist === 0) {
    el.style.opacity = '1';
    el.style.color = 'var(--text-primary)';
    el.style.fontWeight = '600';
    el.style.fontSize = '15px';
    el.style.cursor = 'text';
  } else if (dist === 1) {
    el.style.opacity = '0.62';
    el.style.color = 'var(--text-muted)';
    el.style.fontWeight = '500';
    el.style.fontSize = '14px';
    el.style.cursor = 'pointer';
  } else {
    el.style.opacity = '0.32';
    el.style.color = 'var(--text-muted)';
    el.style.fontWeight = '500';
    el.style.fontSize = '13px';
    el.style.cursor = 'pointer';
  }
}

export function WheelColumn<T extends string | number>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
  visibleRows = 3,
  showHighlight = true,
  isEditing,
  onStartEdit,
  renderEditor,
}: WheelColumnProps<T>) {
  const spacerHeight = ((visibleRows - 1) / 2) * ITEM_HEIGHT;
  const containerHeight = visibleRows * ITEM_HEIGHT;
  const maxOffset = Math.max(0, (items.length - 1) * ITEM_HEIGHT);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const selectedIndex = useMemo(() => {
    const idx = items.findIndex((item) => item.value === value);
    return idx >= 0 ? idx : 0;
  }, [items, value]);

  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const offsetRef = useRef(selectedIndex * ITEM_HEIGHT);
  const visualIdxRef = useRef(selectedIndex);
  const lastEmittedRef = useRef<T>(value);
  const suppressClickRef = useRef(false);
  const mountedRef = useRef(false);
  const animRafRef = useRef<number | null>(null);
  const isAnimatingRef = useRef(false);
  const wheelSnapTimerRef = useRef<number | null>(null);

  const applyTransformOnly = useCallback(
    (nextOffset: number) => {
      offsetRef.current = nextOffset;
      const track = trackRef.current;
      if (track) {
        track.style.transform = `translate3d(0, ${spacerHeight - nextOffset}px, 0)`;
      }

      if (items.length === 0) return;
      const nextIdx = Math.max(
        0,
        Math.min(items.length - 1, Math.round(nextOffset / ITEM_HEIGHT)),
      );
      const prevIdx = visualIdxRef.current;
      if (nextIdx !== prevIdx) {
        visualIdxRef.current = nextIdx;
        const fromA = Math.max(0, prevIdx - 3);
        const toA = Math.min(items.length - 1, prevIdx + 3);
        for (let i = fromA; i <= toA; i++) {
          applyItemStyle(itemRefs.current[i], Math.abs(i - nextIdx));
        }
        const fromB = Math.max(0, nextIdx - 3);
        const toB = Math.min(items.length - 1, nextIdx + 3);
        for (let i = fromB; i <= toB; i++) {
          applyItemStyle(itemRefs.current[i], Math.abs(i - nextIdx));
        }
      }
    },
    [items.length, spacerHeight],
  );

  const commitAtOffset = useCallback(
    (offset: number) => {
      if (items.length === 0) return;
      const idx = Math.max(0, Math.min(items.length - 1, Math.round(offset / ITEM_HEIGHT)));
      visualIdxRef.current = idx;
      setActiveIndex(idx);
      const nextItem = items[idx];
      if (nextItem && nextItem.value !== lastEmittedRef.current) {
        lastEmittedRef.current = nextItem.value;
        onChangeRef.current(nextItem.value);
      }
    },
    [items],
  );

  const cancelAnimation = useCallback(() => {
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
    if (wheelSnapTimerRef.current !== null) {
      window.clearTimeout(wheelSnapTimerRef.current);
      wheelSnapTimerRef.current = null;
    }
    isAnimatingRef.current = false;
  }, []);

  const animateGlideToOffset = useCallback(
    (targetOffsetRaw: number, durationMs = TAP_SCROLL_DURATION_MS) => {
      cancelAnimation();

      const targetOffset = Math.max(0, Math.min(maxOffset, targetOffsetRaw));
      const startOffset = offsetRef.current;
      const delta = targetOffset - startOffset;

      if (Math.abs(delta) < 0.5) {
        applyTransformOnly(targetOffset);
        commitAtOffset(targetOffset);
        return;
      }

      isAnimatingRef.current = true;
      const startTime = performance.now();
      const safeDuration = Math.max(110, durationMs);

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / safeDuration);
        // True normalized exponential viscous friction decay: f(p) = (1 - e^-5p) / (1 - e^-5)
        const eased = (1 - Math.exp(-EXP_DECAY_K * progress)) / EXP_DECAY_NORM;
        const currentOffset = startOffset + delta * eased;
        applyTransformOnly(currentOffset);

        if (progress < 1) {
          animRafRef.current = requestAnimationFrame(step);
        } else {
          applyTransformOnly(targetOffset);
          isAnimatingRef.current = false;
          animRafRef.current = null;
          commitAtOffset(targetOffset);
        }
      };

      animRafRef.current = requestAnimationFrame(step);
    },
    [applyTransformOnly, cancelAnimation, commitAtOffset, maxOffset],
  );

  useEffect(() => () => cancelAnimation(), [cancelAnimation]);

  useEffect(() => {
    const targetTop = selectedIndex * ITEM_HEIGHT;

    if (!mountedRef.current) {
      applyTransformOnly(targetTop);
      setActiveIndex(selectedIndex);
      lastEmittedRef.current = value;
      mountedRef.current = true;
      return;
    }

    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value;
      animateGlideToOffset(targetTop, TAP_SCROLL_DURATION_MS);
    }
  }, [selectedIndex, value, applyTransformOnly, animateGlideToOffset]);

  // Non-passive wheel handler so rolling over a wheel column never scrolls the modal behind it
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || isEditing) return;

    const onWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      cancelAnimation();

      const nextOffset = Math.max(0, Math.min(maxOffset, offsetRef.current + e.deltaY * 0.75));
      applyTransformOnly(nextOffset);

      wheelSnapTimerRef.current = window.setTimeout(() => {
        const snapIdx = Math.max(
          0,
          Math.min(items.length - 1, Math.round(offsetRef.current / ITEM_HEIGHT)),
        );
        animateGlideToOffset(snapIdx * ITEM_HEIGHT, 180);
      }, 110);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isEditing, maxOffset, items.length, cancelAnimation, applyTransformOnly, animateGlideToOffset]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditing) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const wasAnimating = isAnimatingRef.current;
    cancelAnimation();

    const startY = e.clientY;
    const startOffset = offsetRef.current;
    const samples: Array<{ y: number; t: number }> = [{ y: startY, t: performance.now() }];
    let dragged = false;

    const onPointerMove = (moveEvt: globalThis.PointerEvent) => {
      const now = performance.now();
      const deltaY = moveEvt.clientY - startY;
      if (!dragged && Math.abs(deltaY) > 4) {
        dragged = true;
      }
      if (dragged) {
        const raw = startOffset - deltaY;
        // Subtle rubber-band resistance past ends for native tactile feel
        const nextOffset =
          raw < 0
            ? raw * 0.3
            : raw > maxOffset
              ? maxOffset + (raw - maxOffset) * 0.3
              : raw;

        applyTransformOnly(nextOffset);

        samples.push({ y: moveEvt.clientY, t: now });
        while (samples.length > 2 && now - samples[0].t > 100) {
          samples.shift();
        }
      }
    };

    const finishDrag = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);

      if (!dragged) {
        if (wasAnimating) {
          // Tapping while spinning stops cleanly at nearest item instead of opening input
          const snapIdx = Math.max(
            0,
            Math.min(items.length - 1, Math.round(offsetRef.current / ITEM_HEIGHT)),
          );
          animateGlideToOffset(snapIdx * ITEM_HEIGHT, 180);
          suppressClickRef.current = true;
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 80);
        }
        return;
      }

      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);

      // If dragged into rubber-band overscroll zone, spring smoothly back to edge
      if (offsetRef.current < 0) {
        animateGlideToOffset(0, 220);
        return;
      }
      if (offsetRef.current > maxOffset) {
        animateGlideToOffset(maxOffset, 220);
        return;
      }

      const now = performance.now();
      const recent = samples.filter((s) => now - s.t <= 100);
      let velocity = 0; // px per ms; positive = swiped up (scroll forward)
      if (recent.length >= 2 && now - recent[recent.length - 1].t <= 65) {
        const first = recent[0];
        const last = recent[recent.length - 1];
        const dt = Math.max(8, last.t - first.t);
        velocity = (first.y - last.y) / dt;
      }

      const speed = Math.abs(velocity);
      if (speed < 0.1) {
        const snapIdx = Math.max(
          0,
          Math.min(items.length - 1, Math.round(offsetRef.current / ITEM_HEIGHT)),
        );
        animateGlideToOffset(snapIdx * ITEM_HEIGHT, 180);
        return;
      }

      // Exponential flick projection: gentle swipe moves 1-3 rows, brisk flick glides 20-40+ rows
      const coastDistance = Math.sign(velocity) * Math.pow(speed, 1.3) * 360;
      const projectedOffset = Math.max(0, Math.min(maxOffset, offsetRef.current + coastDistance));
      const targetIdx = Math.max(
        0,
        Math.min(items.length - 1, Math.round(projectedOffset / ITEM_HEIGHT)),
      );
      const targetOffset = targetIdx * ITEM_HEIGHT;
      const actualDelta = Math.abs(targetOffset - offsetRef.current);

      let duration = Math.min(1250, Math.max(220, 200 + Math.sqrt(actualDelta) * 24));
      if (actualDelta < Math.abs(coastDistance) * 0.7) {
        duration = Math.min(
          duration,
          Math.max(130, (2.4 * actualDelta) / Math.max(0.45, speed)),
        );
      }

      animateGlideToOffset(targetOffset, duration);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  };

  const handleItemClick = (idx: number) => {
    if (suppressClickRef.current || isEditing) return;

    if (idx === visualIdxRef.current) {
      onStartEdit();
      return;
    }

    animateGlideToOffset(idx * ITEM_HEIGHT, TAP_SCROLL_DURATION_MS);
  };

  return (
    <div
      className={cn('relative select-none', className)}
      style={{ height: `${containerHeight}px` }}
    >
      {/* Center rounded selection highlight pill */}
      {showHighlight ? (
        <div
          aria-hidden="true"
          style={{ top: `${spacerHeight}px`, height: `${ITEM_HEIGHT}px` }}
          className={cn(
            'pointer-events-none absolute inset-x-0 rounded-xl transition-colors',
            isEditing
              ? 'bg-[var(--bg-surface-elevated)] ring-1 ring-[var(--border-strong)]'
              : 'bg-[var(--bg-surface-elevated)] ring-1 ring-[var(--border-subtle)]/70',
          )}
        />
      ) : null}

      {/* GPU-composited wheel viewport */}
      <div
        ref={viewportRef}
        role="listbox"
        aria-label={ariaLabel}
        onPointerDown={handlePointerDown}
        className={cn(
          'relative z-10 h-full overflow-hidden touch-none',
          isEditing && 'opacity-0 pointer-events-none',
        )}
      >
        <div
          ref={trackRef}
          className="will-change-transform"
          style={{ transform: `translate3d(0, ${spacerHeight - offsetRef.current}px, 0)` }}
        >
          {items.map((item, idx) => {
            const dist = Math.abs(idx - activeIndex);
            const isCenter = dist === 0;
            return (
              <button
                key={String(item.value)}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={isCenter}
                onClick={() => handleItemClick(idx)}
                style={{
                  opacity: isCenter ? 1 : dist === 1 ? 0.62 : 0.32,
                  color: isCenter ? 'var(--text-primary)' : 'var(--text-muted)',
                  fontWeight: isCenter ? 600 : 500,
                  fontSize: isCenter ? '15px' : dist === 1 ? '14px' : '13px',
                  cursor: isCenter ? 'text' : 'pointer',
                }}
                className="w-full h-[44px] flex items-center justify-center tabular-nums px-2"
              >
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline numeric input overlay when user taps center item */}
      {isEditing ? (
        <div
          style={{ top: `${spacerHeight}px`, height: `${ITEM_HEIGHT}px` }}
          className="absolute inset-x-0 z-20 flex items-center justify-center px-1.5"
        >
          {renderEditor()}
        </div>
      ) : null}
    </div>
  );
}

interface NumericDateEditorProps {
  dateKey: string;
  onCommit: (nextDateKey: string) => void;
  onCancel: () => void;
}

function NumericDateEditor({ dateKey, onCommit, onCancel }: NumericDateEditorProps) {
  const initial = parseDateKey(dateKey);
  const [dayText, setDayText] = useState(() => String(initial.getDate()).padStart(2, '0'));
  const [monthText, setMonthText] = useState(() => String(initial.getMonth() + 1).padStart(2, '0'));
  const [yearText, setYearText] = useState(() => String(initial.getFullYear()));

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dayRef = useRef<HTMLInputElement | null>(null);
  const monthRef = useRef<HTMLInputElement | null>(null);
  const yearRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    dayRef.current?.focus();
    dayRef.current?.select();
  }, []);

  const commitValue = () => {
    const fallback = parseDateKey(dateKey);
    const rawYear = parseInt(yearText, 10);
    let year = Number.isFinite(rawYear) ? rawYear : fallback.getFullYear();
    if (year >= 0 && year < 100) year += 2000;
    year = Math.max(2000, Math.min(2099, year));

    const rawMonth = parseInt(monthText, 10);
    const month = Number.isFinite(rawMonth)
      ? Math.max(1, Math.min(12, rawMonth))
      : fallback.getMonth() + 1;

    const maxDayInMonth = new Date(year, month, 0).getDate();
    const rawDay = parseInt(dayText, 10);
    const day = Number.isFinite(rawDay)
      ? Math.max(1, Math.min(maxDayInMonth, rawDay))
      : fallback.getDate();

    onCommit(formatDateKey(new Date(year, month - 1, day, 12, 0, 0, 0)));
  };

  const handleGroupBlur = (e: FocusEvent<HTMLDivElement>) => {
    const nextFocused = e.relatedTarget as Node | null;
    if (nextFocused && containerRef.current?.contains(nextFocused)) return;
    commitValue();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitValue();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  };

  return (
    <div
      ref={containerRef}
      onBlur={handleGroupBlur}
      className="flex items-center justify-center gap-0.5 text-[15px] font-semibold tabular-nums text-[var(--text-primary)]"
    >
      <input
        ref={dayRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        aria-label="Day"
        value={dayText}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const clean = e.target.value.replace(/\D/g, '').slice(0, 2);
          setDayText(clean);
          if (clean.length === 2) {
            monthRef.current?.focus();
            monthRef.current?.select();
          }
        }}
        onKeyDown={handleKeyDown}
        className="w-7 h-8 rounded-md bg-transparent text-center focus:outline-none focus:bg-[var(--bg-surface)]"
      />
      <span className="text-[var(--text-muted)] font-normal">/</span>
      <input
        ref={monthRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        aria-label="Month"
        value={monthText}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const clean = e.target.value.replace(/\D/g, '').slice(0, 2);
          setMonthText(clean);
          if (clean.length === 2) {
            yearRef.current?.focus();
            yearRef.current?.select();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Backspace' && monthText.length === 0) {
            dayRef.current?.focus();
          }
          handleKeyDown(e);
        }}
        className="w-7 h-8 rounded-md bg-transparent text-center focus:outline-none focus:bg-[var(--bg-surface)]"
      />
      <span className="text-[var(--text-muted)] font-normal">/</span>
      <input
        ref={yearRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={4}
        aria-label="Year"
        value={yearText}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const clean = e.target.value.replace(/\D/g, '').slice(0, 4);
          setYearText(clean);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Backspace' && yearText.length === 0) {
            monthRef.current?.focus();
          }
          handleKeyDown(e);
        }}
        className="w-12 h-8 rounded-md bg-transparent text-center focus:outline-none focus:bg-[var(--bg-surface)]"
      />
    </div>
  );
}

interface NumericUnitEditorProps {
  value: number;
  max: number;
  ariaLabel: string;
  onCommit: (nextVal: number) => void;
  onCancel: () => void;
}

export function NumericUnitEditor({
  value,
  max,
  ariaLabel,
  onCommit,
  onCancel,
}: NumericUnitEditorProps) {
  const [text, setText] = useState(() => String(value).padStart(2, '0'));
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const commit = () => {
    if (!text.trim()) {
      onCancel();
      return;
    }
    const parsed = parseInt(text, 10);
    if (!Number.isFinite(parsed)) {
      onCancel();
      return;
    }
    onCommit(Math.max(0, Math.min(max, parsed)));
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      maxLength={2}
      aria-label={ariaLabel}
      value={text}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 2))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          onCancel();
        }
      }}
      className="w-full h-8 rounded-md bg-transparent text-center text-base font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none"
    />
  );
}

interface DateTimeWheelPickerProps {
  dateKey: string;
  todayKey: string;
  includeTime: boolean;
  hour: number;
  minute: number;
  visibleRows?: 3 | 5;
  showWeekday?: boolean;
  futureDays?: number;
  onChangeDateKey: (next: string) => void;
  onChangeHour: (next: number) => void;
  onChangeMinute: (next: number) => void;
}

const HOUR_OPTIONS: WheelOption<number>[] = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: String(h).padStart(2, '0'),
}));

const MINUTE_OPTIONS: WheelOption<number>[] = Array.from({ length: 60 }, (_, m) => ({
  value: m,
  label: String(m).padStart(2, '0'),
}));

export function DateTimeWheelPicker({
  dateKey,
  todayKey,
  includeTime,
  hour,
  minute,
  visibleRows = 3,
  showWeekday = false,
  futureDays = 7,
  onChangeDateKey,
  onChangeHour,
  onChangeMinute,
}: DateTimeWheelPickerProps) {
  const { lang } = useI18n();
  const [editingCol, setEditingCol] = useState<'date' | 'hour' | 'minute' | null>(null);

  // Only expand the date wheel bounds if dateKey falls outside the cached window,
  // avoiding rebuilding ~373 Date objects on every single day scroll tick.
  const baseStart = useMemo(() => addDays(todayKey, -365), [todayKey]);
  const baseEnd = useMemo(() => addDays(todayKey, Math.max(1, futureDays)), [todayKey, futureDays]);
  const startKey = dateKey < baseStart ? addDays(dateKey, -30) : baseStart;
  const endKey = dateKey > baseEnd ? addDays(dateKey, 30) : baseEnd;

  useEffect(() => {
    if (!includeTime && (editingCol === 'hour' || editingCol === 'minute')) {
      setEditingCol(null);
    }
  }, [includeTime, editingCol]);

  const dateOptions = useMemo<WheelOption<string>[]>(() => {
    const total = Math.max(1, daysDiff(startKey, endKey) + 1);
    return Array.from({ length: total }, (_, i) => {
      const dk = addDays(startKey, i);
      return {
        value: dk,
        label: formatWheelDateLabel(dk, lang, showWeekday),
      };
    });
  }, [startKey, endKey, lang, showWeekday]);

  return (
    <div className="flex items-center justify-center gap-2 sm:gap-3 px-1">
      <WheelColumn
        items={dateOptions}
        value={dateKey}
        onChange={onChangeDateKey}
        ariaLabel="Date"
        visibleRows={visibleRows}
        className={includeTime ? 'flex-1 min-w-[148px]' : 'w-full max-w-[240px]'}
        isEditing={editingCol === 'date'}
        onStartEdit={() => setEditingCol('date')}
        renderEditor={() => (
          <NumericDateEditor
            dateKey={dateKey}
            onCommit={(nextKey) => {
              onChangeDateKey(nextKey);
              setEditingCol(null);
            }}
            onCancel={() => setEditingCol(null)}
          />
        )}
      />

      {includeTime ? (
        <>
          <WheelColumn
            items={HOUR_OPTIONS}
            value={hour}
            onChange={onChangeHour}
            ariaLabel="Hour"
            visibleRows={visibleRows}
            className="w-[58px] sm:w-[64px] shrink-0"
            isEditing={editingCol === 'hour'}
            onStartEdit={() => setEditingCol('hour')}
            renderEditor={() => (
              <NumericUnitEditor
                value={hour}
                max={23}
                ariaLabel="Hour"
                onCommit={(nextH) => {
                  onChangeHour(nextH);
                  setEditingCol(null);
                }}
                onCancel={() => setEditingCol(null)}
              />
            )}
          />

          <span className="text-base font-bold text-[var(--text-primary)] select-none pb-0.5">
            :
          </span>

          <WheelColumn
            items={MINUTE_OPTIONS}
            value={minute}
            onChange={onChangeMinute}
            ariaLabel="Minute"
            visibleRows={visibleRows}
            className="w-[58px] sm:w-[64px] shrink-0"
            isEditing={editingCol === 'minute'}
            onStartEdit={() => setEditingCol('minute')}
            renderEditor={() => (
              <NumericUnitEditor
                value={minute}
                max={59}
                ariaLabel="Minute"
                onCommit={(nextM) => {
                  onChangeMinute(nextM);
                  setEditingCol(null);
                }}
                onCancel={() => setEditingCol(null)}
              />
            )}
          />
        </>
      ) : null}
    </div>
  );
}
