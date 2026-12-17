import { useCallback, useEffect, type Dispatch, type SetStateAction } from 'react';
import { getTimerElapsedMs } from '@/components/TimerDrawer';
import { isHoursUnit } from '@/lib/date';
import { loadLastCountdownSeconds, saveActiveTimer, saveLastCountdownSeconds } from '@/lib/db';
import { createId } from '@/lib/utils';
import type { ActiveTimerState, Habit } from '@/types/habit';

export interface UseTimerActionsParams {
  activeTimer: ActiveTimerState | null;
  setActiveTimer: Dispatch<SetStateAction<ActiveTimerState | null>>;
  timerDrawerOpen: boolean;
  setTimerDrawerOpen: Dispatch<SetStateAction<boolean>>;
  setPendingTimerRequest: (req: { habit: Habit; autoStart: boolean } | null) => void;
}

/**
 * Active-timer persistence, fresh-timer construction, start requests (with the
 * "another timer is running" hand-off), and auto-finishing a countdown while the drawer is closed.
 */
export function useTimerActions({
  activeTimer,
  setActiveTimer,
  timerDrawerOpen,
  setTimerDrawerOpen,
  setPendingTimerRequest,
}: UseTimerActionsParams) {
  const handleUpdateTimer = useCallback((next: ActiveTimerState | null) => {
    setActiveTimer(next);
    saveActiveTimer(next);
  }, []);

  const buildFreshTimerForHabit = useCallback((h: Habit, autoStart: boolean): ActiveTimerState => {
    const mode = h.timerDefaultMode || 'stopwatch';
    const fallbackCountdown = loadLastCountdownSeconds(15 * 60);
    const targetSeconds =
      h.timerDefaultCountdownSeconds ??
      (h.type === 'timer'
        ? Math.max(
            60,
            Math.round(
              isHoursUnit(h.unit)
                ? Math.max(1 / 60, h.target || 1) * 3600
                : Math.max(1, h.target) * 60,
            ),
          )
        : fallbackCountdown);
    if (mode === 'countdown') {
      saveLastCountdownSeconds(targetSeconds);
    }
    const now = Date.now();
    return {
      habitId: h.id,
      mode,
      targetSeconds,
      startedAtMs: autoStart ? now : null,
      accumulatedSeconds: 0,
      accumulatedMs: 0,
      laps: [],
      events: autoStart ? [{ id: createId(), kind: 'start', atMs: now }] : [],
    };
  }, []);

  const hasActiveTimerSession = useCallback(
    (timer: ActiveTimerState | null, currentMs: number): boolean => {
      if (!timer) return false;
      const elapsed = getTimerElapsedMs(timer, currentMs);
      if (timer.startedAtMs) return true;
      if (elapsed <= 0) return false;
      if (timer.mode === 'countdown' && elapsed >= Math.max(1000, timer.targetSeconds * 1000)) {
        return false;
      }
      return true;
    },
    [],
  );

  const requestStartTimerForHabit = useCallback(
    (h: Habit, autoStart: boolean) => {
      const activeNow = hasActiveTimerSession(activeTimer, Date.now());
      if (activeNow) {
        if (!autoStart && activeTimer?.habitId === h.id) {
          setTimerDrawerOpen(true);
          return;
        }
        setPendingTimerRequest({ habit: h, autoStart });
        return;
      }
      handleUpdateTimer(buildFreshTimerForHabit(h, autoStart));
      setTimerDrawerOpen(true);
    },
    [activeTimer, buildFreshTimerForHabit, handleUpdateTimer, hasActiveTimerSession],
  );

  // Auto-finish countdown cleanly when sheet is closed so floating pill hides automatically.
  useEffect(() => {
    if (timerDrawerOpen || !activeTimer || activeTimer.mode !== 'countdown' || !activeTimer.startedAtMs) {
      return;
    }
    const targetMs = Math.max(1000, activeTimer.targetSeconds * 1000);
    const elapsed = getTimerElapsedMs(activeTimer, Date.now());
    const finish = () => {
      handleUpdateTimer({
        ...activeTimer,
        startedAtMs: null,
        accumulatedSeconds: activeTimer.targetSeconds,
        accumulatedMs: targetMs,
        events: [
          ...(activeTimer.events ?? []),
          { id: createId(), kind: 'pause', atMs: Date.now() },
        ],
      });
    };
    if (elapsed >= targetMs) {
      finish();
      return;
    }
    const timeoutId = window.setTimeout(finish, Math.max(0, targetMs - elapsed));
    return () => window.clearTimeout(timeoutId);
  }, [timerDrawerOpen, activeTimer, handleUpdateTimer]);

  return {
    handleUpdateTimer,
    buildFreshTimerForHabit,
    requestStartTimerForHabit,
  };
}
