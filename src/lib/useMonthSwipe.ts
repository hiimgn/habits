import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
  type PointerEventHandler,
  type RefObject,
  type TouchEventHandler,
} from 'react';
import { prefersReducedMotion } from '@/lib/motionTiming';

/**
 * Shared 3-panel horizontal month-swipe hook (prev / current / next panels).
 *
 * Extracted from HabitDetailSheet's month carousel (and HabitsView's week strip pattern)
 * for reuse by the Calendar Tasks grid.
 * Note: HabitDetailSheet.tsx still uses its inline carousel for now and can migrate
 * to `useMonthSwipe` in a future refactor without changing behavior.
 */

export const SWIPE_AXIS_LOCK_PX = 7;
export const SWIPE_MAX_THRESHOLD_PX = 54;
export const SWIPE_WIDTH_RATIO = 0.16;
export const SWIPE_DEFAULT_WIDTH_PX = 320;
export const SWIPE_SNAP_DURATION_MS = 220;
export const SWIPE_RESET_DURATION_MS = 200;
export const SWIPE_SNAP_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

export type SwipeOutcome = 'prev' | 'next' | 'reset';

/**
 * Pure swipe outcome resolver:
 * - Swiping right (`dx > 0`) by at least `min(54, width * 0.16)` -> `'prev'`
 * - Swiping left (`dx < 0`) by at least `min(54, width * 0.16)` -> `'next'`
 * - Otherwise (including `dx === 0`) -> `'reset'`
 */
export function resolveSwipeOutcome(dx: number, width: number): SwipeOutcome {
  if (!Number.isFinite(dx) || dx === 0) return 'reset';
  const safeWidth =
    Number.isFinite(width) && width > 0 ? width : SWIPE_DEFAULT_WIDTH_PX;
  const threshold = Math.min(SWIPE_MAX_THRESHOLD_PX, safeWidth * SWIPE_WIDTH_RATIO);
  if (Math.abs(dx) < threshold) return 'reset';
  return dx > 0 ? 'prev' : 'next';
}

export interface UseMonthSwipeOptions {
  onShift: (delta: -1 | 1) => void;
  /** Change whenever visible month/locale/layout changes so containerHeight re-measures. */
  measureKey?: string | number;
  /** Enable/disable swipe & shift handling (defaults to true). */
  enabled?: boolean;
}

export interface UseMonthSwipeHandlers {
  onTouchStart: TouchEventHandler<HTMLDivElement>;
  onTouchMove: TouchEventHandler<HTMLDivElement>;
  onTouchEnd: TouchEventHandler<HTMLDivElement>;
  onTouchCancel: TouchEventHandler<HTMLDivElement>;
  onPointerDown: PointerEventHandler<HTMLDivElement>;
}

export interface UseMonthSwipeResult {
  containerRef: RefObject<HTMLDivElement | null>;
  panelRefs: MutableRefObject<Array<HTMLDivElement | null>>;
  containerHeight: number | undefined;
  trackStyle: CSSProperties;
  handlers: UseMonthSwipeHandlers;
  swipedRef: MutableRefObject<boolean>;
  isSnapping: boolean;
  shift: (delta: -1 | 1) => void;
}

export function useMonthSwipe({
  onShift,
  measureKey,
  enabled = true,
}: UseMonthSwipeOptions): UseMonthSwipeResult {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panelRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragAxisRef = useRef<'x' | 'y' | null>(null);
  const swipedRef = useRef(false);
  const dragOffsetRef = useRef(0);
  const snapTimerRef = useRef<number | null>(null);
  const clearSwipedTimerRef = useRef<number | null>(null);
  const pointerCleanupRef = useRef<(() => void) | null>(null);
  const snapTargetRef = useRef<SwipeOutcome | null>(null);
  const onShiftRef = useRef(onShift);
  onShiftRef.current = onShift;

  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [snapTarget, setSnapTarget] = useState<SwipeOutcome | null>(null);
  const [containerHeight, setContainerHeight] = useState<number | undefined>(undefined);

  const updateDragOffset = useCallback((nextOffset: number) => {
    dragOffsetRef.current = nextOffset;
    setDragOffsetPx(nextOffset);
  }, []);

  const updateSnapTarget = useCallback((nextTarget: SwipeOutcome | null) => {
    snapTargetRef.current = nextTarget;
    setSnapTarget(nextTarget);
  }, []);

  const scheduleClearSwipedFlag = useCallback(() => {
    if (!swipedRef.current) return;
    if (clearSwipedTimerRef.current !== null) {
      window.clearTimeout(clearSwipedTimerRef.current);
    }
    clearSwipedTimerRef.current = window.setTimeout(() => {
      clearSwipedTimerRef.current = null;
      swipedRef.current = false;
    }, 0);
  }, []);

  useEffect(() => {
    return () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      if (clearSwipedTimerRef.current !== null) {
        window.clearTimeout(clearSwipedTimerRef.current);
        clearSwipedTimerRef.current = null;
      }
      pointerCleanupRef.current?.();
      pointerCleanupRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    if (!enabled) return;
    const measure = () => {
      const prevEl = panelRefs.current[0];
      const currEl = panelRefs.current[1];
      const nextEl = panelRefs.current[2];
      let targetH: number | undefined;
      if (snapTarget === 'prev') {
        targetH = prevEl?.offsetHeight;
      } else if (snapTarget === 'next') {
        targetH = nextEl?.offsetHeight;
      } else if (dragOffsetPx > 0) {
        targetH = Math.max(currEl?.offsetHeight || 0, prevEl?.offsetHeight || 0) || undefined;
      } else if (dragOffsetPx < 0) {
        targetH = Math.max(currEl?.offsetHeight || 0, nextEl?.offsetHeight || 0) || undefined;
      } else {
        targetH = currEl?.offsetHeight;
      }
      if (targetH && targetH > 0) {
        setContainerHeight((prev) => (prev === targetH ? prev : targetH));
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [enabled, measureKey, snapTarget, dragOffsetPx]);

  const finishSwipe = useCallback(
    (dx: number) => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      const width = containerRef.current?.clientWidth || SWIPE_DEFAULT_WIDTH_PX;
      const outcome = resolveSwipeOutcome(dx, width);

      if (prefersReducedMotion()) {
        updateSnapTarget(null);
        updateDragOffset(0);
        scheduleClearSwipedFlag();
        if (outcome === 'prev' || outcome === 'next') {
          onShiftRef.current(outcome === 'next' ? 1 : -1);
        }
        return;
      }

      if (outcome === 'prev' || outcome === 'next') {
        const delta: -1 | 1 = outcome === 'next' ? 1 : -1;
        updateSnapTarget(outcome);
        updateDragOffset(0);
        snapTimerRef.current = window.setTimeout(() => {
          snapTimerRef.current = null;
          updateSnapTarget(null);
          swipedRef.current = false;
          onShiftRef.current(delta);
        }, SWIPE_SNAP_DURATION_MS);
      } else if (Math.abs(dx) > 0) {
        updateSnapTarget('reset');
        updateDragOffset(0);
        snapTimerRef.current = window.setTimeout(() => {
          snapTimerRef.current = null;
          updateSnapTarget(null);
          swipedRef.current = false;
        }, SWIPE_RESET_DURATION_MS);
      } else {
        updateDragOffset(0);
        scheduleClearSwipedFlag();
      }
    },
    [scheduleClearSwipedFlag, updateDragOffset, updateSnapTarget],
  );

  const shift = useCallback(
    (delta: -1 | 1) => {
      if (!enabled || snapTargetRef.current !== null) return;
      if (prefersReducedMotion()) {
        onShiftRef.current(delta);
        return;
      }
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      const target: SwipeOutcome = delta < 0 ? 'prev' : 'next';
      updateSnapTarget(target);
      updateDragOffset(0);
      snapTimerRef.current = window.setTimeout(() => {
        snapTimerRef.current = null;
        updateSnapTarget(null);
        swipedRef.current = false;
        onShiftRef.current(delta);
      }, SWIPE_SNAP_DURATION_MS);
    },
    [enabled, updateDragOffset, updateSnapTarget],
  );

  const onTouchStart: TouchEventHandler<HTMLDivElement> = useCallback(
    (e) => {
      if (!enabled || snapTargetRef.current !== null) return;
      const touch = e.touches[0];
      if (!touch) return;
      swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
      dragAxisRef.current = null;
      swipedRef.current = false;
    },
    [enabled],
  );

  const onTouchMove: TouchEventHandler<HTMLDivElement> = useCallback(
    (e) => {
      if (!enabled || snapTargetRef.current !== null) return;
      const start = swipeStartRef.current;
      const touch = e.touches[0];
      if (!start || !touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;

      if (dragAxisRef.current === null) {
        if (Math.abs(dx) < SWIPE_AXIS_LOCK_PX && Math.abs(dy) < SWIPE_AXIS_LOCK_PX) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          dragAxisRef.current = 'x';
          swipedRef.current = true;
        } else {
          dragAxisRef.current = 'y';
          return;
        }
      }

      if (dragAxisRef.current === 'x') {
        updateDragOffset(dx);
      }
    },
    [enabled, updateDragOffset],
  );

  const onTouchEnd: TouchEventHandler<HTMLDivElement> = useCallback(
    (e) => {
      const start = swipeStartRef.current;
      const axis = dragAxisRef.current;
      swipeStartRef.current = null;
      dragAxisRef.current = null;
      if (axis !== 'x' || !start) {
        updateDragOffset(0);
        return;
      }
      const touch = e.changedTouches[0];
      const dx = touch ? touch.clientX - start.x : dragOffsetRef.current;
      finishSwipe(dx);
    },
    [finishSwipe, updateDragOffset],
  );

  const onTouchCancel: TouchEventHandler<HTMLDivElement> = useCallback(() => {
    const hadDrag = dragAxisRef.current === 'x';
    swipeStartRef.current = null;
    dragAxisRef.current = null;
    if (hadDrag) {
      finishSwipe(dragOffsetRef.current);
    } else {
      updateDragOffset(0);
    }
  }, [finishSwipe, updateDragOffset]);

  const onPointerDown: PointerEventHandler<HTMLDivElement> = useCallback(
    (e) => {
      if (!enabled || snapTargetRef.current !== null || e.pointerType === 'touch') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      pointerCleanupRef.current?.();

      const startX = e.clientX;
      const startY = e.clientY;
      let lockedX = false;
      swipedRef.current = false;

      const handleMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!lockedX) {
          if (Math.abs(dx) < SWIPE_AXIS_LOCK_PX && Math.abs(dy) < SWIPE_AXIS_LOCK_PX) return;
          if (Math.abs(dx) > Math.abs(dy)) {
            lockedX = true;
            swipedRef.current = true;
          } else {
            cleanup();
            return;
          }
        }
        updateDragOffset(dx);
      };

      const handleUp = (ev: PointerEvent) => {
        cleanup();
        if (lockedX) {
          finishSwipe(ev.clientX - startX);
        }
      };

      const handleCancel = () => {
        cleanup();
        if (lockedX) {
          finishSwipe(0);
        }
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleCancel);
        if (pointerCleanupRef.current === cleanup) {
          pointerCleanupRef.current = null;
        }
      };

      pointerCleanupRef.current = cleanup;
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleCancel);
    },
    [enabled, finishSwipe, updateDragOffset],
  );

  const handlers = useMemo<UseMonthSwipeHandlers>(
    () => ({
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
      onPointerDown,
    }),
    [onTouchStart, onTouchMove, onTouchEnd, onTouchCancel, onPointerDown],
  );

  const trackStyle = useMemo<CSSProperties>(
    () => ({
      transform:
        snapTarget === 'prev'
          ? 'translate3d(0%, 0, 0)'
          : snapTarget === 'next'
            ? 'translate3d(-66.666667%, 0, 0)'
            : `translate3d(calc(-33.333333% + ${dragOffsetPx}px), 0, 0)`,
      transition: snapTarget ? `transform ${SWIPE_SNAP_DURATION_MS}ms ${SWIPE_SNAP_EASING}` : 'none',
    }),
    [snapTarget, dragOffsetPx],
  );

  return {
    containerRef,
    panelRefs,
    containerHeight,
    trackStyle,
    handlers,
    swipedRef,
    isSnapping: snapTarget !== null,
    shift,
  };
}
