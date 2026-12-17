import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { formatDateKey, getQuitElapsedMs, isHabitQuitPaused } from '@/lib/date';
import { db } from '@/lib/db';
import { createId, getActiveHabits } from '@/lib/utils';
import type { Habit } from '@/types/habit';

export interface UseClockTicksParams {
  ready: boolean;
  habits: Habit[];
  dayRolloverHour: number;
  /** `nowMs` state stays in App(): it is read in many places. */
  setNowMs: Dispatch<SetStateAction<number>>;
  reloadFromDb: () => Promise<void>;
}

/**
 * Coarse clocks that refresh `nowMs` (1 s live clocks live in leaf components instead):
 * a minute-aligned tick for Quit habits, a tick at each day-rollover boundary, and
 * auto-finalizing scheduled Quit resumes once their target time is reached.
 */
export function useClockTicks({
  ready,
  habits,
  dayRolloverHour,
  setNowMs,
  reloadFromDb,
}: UseClockTicksParams) {
  // Aligned 1-minute tick for >= 1 day Quit counters; 1s live clocks are isolated in leaf components
  // (FloatingLiveTimerPill, TimerDrawer clocks, and LiveQuitSubtitle in HabitCard).
  useEffect(() => {
    const activeQuitHabits = getActiveHabits(habits, 'habits').filter((h) => h.type === 'quit');
    if (activeQuitHabits.length === 0) return;

    const ONE_MINUTE_MS = 60_000;
    let timerId: number | null = null;
    let cancelled = false;

    const computeNextDelayMs = (currentNowMs: number): number | null => {
      let minDelay: number | null = null;
      for (const h of activeQuitHabits) {
        if (isHabitQuitPaused(h, currentNowMs) || !h.quitStartedAt) continue;
        const elapsedMs = getQuitElapsedMs(h, currentNowMs);
        const untilNextMin = ONE_MINUTE_MS - (elapsedMs % ONE_MINUTE_MS) + 25;
        minDelay = minDelay === null ? untilNextMin : Math.min(minDelay, untilNextMin);
      }
      return minDelay === null ? null : Math.max(1000, Math.min(ONE_MINUTE_MS + 100, minDelay));
    };

    const scheduleNext = () => {
      if (cancelled) return;
      const delay = computeNextDelayMs(Date.now());
      if (delay === null) return;
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        setNowMs(Date.now());
        scheduleNext();
      }, delay);
    };

    scheduleNext();

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible' || cancelled) return;
      if (timerId !== null) window.clearTimeout(timerId);
      setNowMs(Date.now());
      scheduleNext();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [habits]);

  // Keep todayKey in sync across dayRolloverHour boundaries even without active timers or Quit habits.
  useEffect(() => {
    let cancelled = false;
    let timerId: number | null = null;

    const scheduleRolloverTick = () => {
      if (cancelled) return;
      const now = new Date();
      const rolloverHour = Math.max(0, Math.min(23, Math.floor(dayRolloverHour || 0)));
      const nextRollover = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        rolloverHour,
        0,
        0,
        50,
      );
      if (nextRollover.getTime() <= now.getTime()) {
        nextRollover.setDate(nextRollover.getDate() + 1);
      }
      const delayMs = Math.max(1000, nextRollover.getTime() - now.getTime());
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        setNowMs(Date.now());
        scheduleRolloverTick();
      }, delayMs);
    };

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible' || cancelled) return;
      setNowMs(Date.now());
      if (timerId !== null) window.clearTimeout(timerId);
      scheduleRolloverTick();
    };

    scheduleRolloverTick();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [dayRolloverHour]);

  // Automatically finalize any scheduled quit resumes once their target timestamp is reached.
  const finalizingResumeIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!ready) return;
    const currentNowMs = Date.now();
    let nextResumeMs: number | null = null;
    const dueHabits = habits.filter((h) => {
      if (h.deletedAt || h.archived || h.type !== 'quit') return false;
      if (!h.quitPausedAt || !h.quitScheduledResumeAt) return false;
      const resumeMs = new Date(h.quitScheduledResumeAt).getTime();
      if (!Number.isFinite(resumeMs)) return false;
      if (currentNowMs >= resumeMs) {
        return !finalizingResumeIdsRef.current.has(h.id);
      }
      nextResumeMs = nextResumeMs === null ? resumeMs : Math.min(nextResumeMs, resumeMs);
      return false;
    });

    let timeoutId: number | null = null;
    if (dueHabits.length === 0) {
      if (nextResumeMs !== null) {
        const delayMs = Math.max(50, nextResumeMs - currentNowMs + 25);
        timeoutId = window.setTimeout(() => setNowMs(Date.now()), delayMs);
      }
      return () => {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
      };
    }

    dueHabits.forEach((h) => finalizingResumeIdsRef.current.add(h.id));
    (async () => {
      let changed = false;
      try {
        await db.transaction('rw', db.habits, db.entries, async () => {
          for (const candidate of dueHabits) {
            const fresh = await db.habits.get(candidate.id);
            if (!fresh || fresh.deletedAt || !fresh.quitPausedAt || !fresh.quitScheduledResumeAt) {
              continue;
            }
            const resumeMs = new Date(fresh.quitScheduledResumeAt).getTime();
            if (!Number.isFinite(resumeMs) || Date.now() < resumeMs) continue;

            const pauseStartMs = new Date(fresh.quitPausedAt).getTime();
            const addedPauseMs = Number.isFinite(pauseStartMs)
              ? Math.max(0, resumeMs - pauseStartMs)
              : 0;
            const nowIso = new Date().toISOString();
            const atDateKey = formatDateKey(new Date(resumeMs));
            const existingResume = await db.entries
              .where('habitId')
              .equals(fresh.id)
              .filter(
                (e) =>
                  !e.deletedAt &&
                  e.kind === 'resume' &&
                  e.occurredAt === fresh.quitScheduledResumeAt,
              )
              .first();

            if (!existingResume) {
              await db.entries.put({
                id: createId(),
                habitId: fresh.id,
                dateKey: atDateKey,
                kind: 'resume',
                value: 0,
                note: (fresh.quitScheduledResumeNote || '').trim(),
                occurredAt: fresh.quitScheduledResumeAt,
                updatedAt: nowIso,
                deletedAt: null,
              });
            }
            await db.habits.put({
              ...fresh,
              quitPausedAt: null,
              quitScheduledResumeAt: null,
              quitScheduledResumeNote: undefined,
              quitPausedMs: Math.max(0, fresh.quitPausedMs || 0) + addedPauseMs,
              updatedAt: nowIso,
            });
            changed = true;
          }
        });
        if (changed) {
          await reloadFromDb();
        }
      } finally {
        dueHabits.forEach((h) => finalizingResumeIdsRef.current.delete(h.id));
      }
    })();
    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [ready, habits, reloadFromDb]);
}
