import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/utils';

export const WHEEL_ITEM_HEIGHT = 44;
const TAP_SCROLL_DURATION_MS = 180;
const EXP_DECAY_K = 5.0;
const EXP_DECAY_NORM = 1 - Math.exp(-EXP_DECAY_K);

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

/** Shared inertial wheel picker column with vaul swipe isolation. */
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
  const spacerHeight = ((visibleRows - 1) / 2) * WHEEL_ITEM_HEIGHT;
  const containerHeight = visibleRows * WHEEL_ITEM_HEIGHT;
  const maxOffset = Math.max(0, (items.length - 1) * WHEEL_ITEM_HEIGHT);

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
  const offsetRef = useRef(selectedIndex * WHEEL_ITEM_HEIGHT);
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
        Math.min(items.length - 1, Math.round(nextOffset / WHEEL_ITEM_HEIGHT)),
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
      const idx = Math.max(
        0,
        Math.min(items.length - 1, Math.round(offset / WHEEL_ITEM_HEIGHT)),
      );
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
    const targetTop = selectedIndex * WHEEL_ITEM_HEIGHT;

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
          Math.min(items.length - 1, Math.round(offsetRef.current / WHEEL_ITEM_HEIGHT)),
        );
        animateGlideToOffset(snapIdx * WHEEL_ITEM_HEIGHT, 180);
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
          const snapIdx = Math.max(
            0,
            Math.min(items.length - 1, Math.round(offsetRef.current / WHEEL_ITEM_HEIGHT)),
          );
          animateGlideToOffset(snapIdx * WHEEL_ITEM_HEIGHT, 180);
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
      let velocity = 0;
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
          Math.min(items.length - 1, Math.round(offsetRef.current / WHEEL_ITEM_HEIGHT)),
        );
        animateGlideToOffset(snapIdx * WHEEL_ITEM_HEIGHT, 180);
        return;
      }

      const coastDistance = Math.sign(velocity) * Math.pow(speed, 1.3) * 360;
      const projectedOffset = Math.max(0, Math.min(maxOffset, offsetRef.current + coastDistance));
      const targetIdx = Math.max(
        0,
        Math.min(items.length - 1, Math.round(projectedOffset / WHEEL_ITEM_HEIGHT)),
      );
      const targetOffset = targetIdx * WHEEL_ITEM_HEIGHT;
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

    animateGlideToOffset(idx * WHEEL_ITEM_HEIGHT, TAP_SCROLL_DURATION_MS);
  };

  return (
    <div
      data-vaul-no-drag=""
      className={cn('relative select-none', className)}
      style={{ height: `${containerHeight}px` }}
    >
      {showHighlight ? (
        <div
          aria-hidden="true"
          style={{ top: `${spacerHeight}px`, height: `${WHEEL_ITEM_HEIGHT}px` }}
          className={cn(
            'pointer-events-none absolute inset-x-0 rounded-xl transition-colors',
            isEditing
              ? 'bg-[var(--bg-surface-elevated)] ring-1 ring-[var(--border-strong)]'
              : 'bg-[var(--bg-surface-elevated)] ring-1 ring-[var(--border-subtle)]/70',
          )}
        />
      ) : null}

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

      {isEditing ? (
        <div
          style={{ top: `${spacerHeight}px`, height: `${WHEEL_ITEM_HEIGHT}px` }}
          className="absolute inset-x-0 z-20 flex items-center justify-center px-1.5"
        >
          {renderEditor()}
        </div>
      ) : null}
    </div>
  );
}

interface NumericUnitEditorProps {
  value: number;
  max: number;
  min?: number;
  digits?: number;
  ariaLabel: string;
  onCommit: (nextVal: number) => void;
  onCancel: () => void;
}

export function NumericUnitEditor({
  value,
  max,
  min = 0,
  digits = 2,
  ariaLabel,
  onCommit,
  onCancel,
}: NumericUnitEditorProps) {
  const [text, setText] = useState(() => String(value).padStart(digits, '0'));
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
    onCommit(Math.max(min, Math.min(max, parsed)));
  };

  const commitRef = useRef(commit);
  commitRef.current = commit;
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const handleNativeKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        commitRef.current();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        cancelRef.current();
      }
    };
    el.addEventListener('keydown', handleNativeKeyDown, { capture: true });
    return () => el.removeEventListener('keydown', handleNativeKeyDown, { capture: true });
  }, []);

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      maxLength={digits}
      aria-label={ariaLabel}
      value={text}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, digits))}
      onBlur={commit}
      className="w-full h-8 rounded-md bg-transparent text-center text-base font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none"
    />
  );
}

/** Shared bordered container framing multi-column WheelPicker widgets. */
export function WheelPickerFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-vaul-no-drag=""
      className={cn(
        'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 select-none',
        className,
      )}
    >
      {children}
    </div>
  );
}
