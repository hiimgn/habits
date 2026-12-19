import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from 'react';

export interface UseLongPressOptions {
  /** Hold duration in ms before firing `onLongPress`. Defaults to 450ms. */
  delayMs?: number;
  /** Pointer movement threshold (px) that cancels the long-press (prevents firing while scrolling). */
  moveTolerancePx?: number;
  /** Called once when the user holds long enough without moving past `moveTolerancePx`. Receives the pressed element. */
  onLongPress: (target: HTMLElement) => void;
  /** Disable long-press detection. */
  disabled?: boolean;
}

/**
 * Reusable touch/pointer long-press hook with scroll cancellation and trailing-click suppression.
 * Spread the returned `handlers` onto the target element, and check `consumeLongPressClick()`
 * inside `onClick` so releasing a long-press does not also open/click the element.
 */
export function useLongPress({
  delayMs = 450,
  moveTolerancePx = 8,
  onLongPress,
  disabled = false,
}: UseLongPressOptions) {
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent) => {
      if (disabled) return;
      // Ignore right-clicks / non-primary mouse buttons
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      firedRef.current = false;
      clearTimer();
      startPosRef.current = { x: e.clientX, y: e.clientY };
      const target = e.currentTarget as HTMLElement;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        startPosRef.current = null;
        firedRef.current = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(12);
          } catch {
            // Ignore vibration failures on unsupported devices
          }
        }
        onLongPress(target);
      }, delayMs);
    },
    [disabled, delayMs, clearTimer, onLongPress],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      const start = startPosRef.current;
      if (!start) return;
      const dx = Math.abs(e.clientX - start.x);
      const dy = Math.abs(e.clientY - start.y);
      if (dx > moveTolerancePx || dy > moveTolerancePx) {
        clearTimer();
      }
    },
    [moveTolerancePx, clearTimer],
  );

  const consumeLongPressClick = useCallback((): boolean => {
    if (firedRef.current) {
      firedRef.current = false;
      return true;
    }
    return false;
  }, []);

  return {
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: clearTimer,
      onPointerCancel: clearTimer,
      onPointerLeave: clearTimer,
    },
    consumeLongPressClick,
  };
}
