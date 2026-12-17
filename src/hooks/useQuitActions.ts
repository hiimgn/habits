import { formatDateKey, formatQuitSinceTimestamp, getQuitElapsedMs } from '@/lib/date';
import { db } from '@/lib/db';
import { displayHabitName, type TKey } from '@/lib/i18n';
import { createId } from '@/lib/utils';
import type { AppSettings, Habit, HabitEntry } from '@/types/habit';

export interface UseQuitActionsParams {
  entries: HabitEntry[];
  settings: AppSettings;
  todayKey: string;
  reloadFromDb: () => Promise<void>;
  showToast: (msg: string) => void;
  t: (key: TKey, params?: Record<string, string | number>) => string;
}

/** Quit habit actions: reset, pause, resume, scheduled resume, edit / delete start time. */
export function useQuitActions({
  entries,
  settings,
  todayKey,
  reloadFromDb,
  showToast,
  t,
}: UseQuitActionsParams) {
  const handleConfirmQuitReset = async (habit: Habit, elapsedSeconds: number, note: string) => {
    const nowIso = new Date().toISOString();
    const resetEntry: HabitEntry = {
      id: createId(),
      habitId: habit.id,
      dateKey: todayKey,
      kind: 'reset',
      value: elapsedSeconds,
      note,
      previousQuitStart: habit.quitStartedAt,
      occurredAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    await db.transaction('rw', db.habits, db.entries, async () => {
      await db.entries.put(resetEntry);
      await db.habits.put({
        ...habit,
        quitStartedAt: nowIso,
        quitPausedAt: null,
        quitPausedMs: 0,
        quitScheduledResumeAt: null,
        quitScheduledResumeNote: undefined,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastResetQuit', { name: displayHabitName(habit.name, settings.language) }));
  };

  const handleQuitResetAt = async (habit: Habit, atIso: string, note: string) => {
    const nowIso = new Date().toISOString();
    const atMs = new Date(atIso).getTime();
    const safeAtMs = Number.isFinite(atMs) ? atMs : Date.now();
    const safeAtIso = new Date(safeAtMs).toISOString();
    const atDateKey = formatDateKey(new Date(safeAtMs));
    const elapsedSeconds = Math.floor(getQuitElapsedMs(habit, safeAtMs) / 1000);

    await db.transaction('rw', db.habits, db.entries, async () => {
      if (habit.quitStartedAt) {
        await db.entries.put({
          id: createId(),
          habitId: habit.id,
          dateKey: atDateKey,
          kind: 'reset',
          value: elapsedSeconds,
          note: note.trim(),
          previousQuitStart: habit.quitStartedAt,
          occurredAt: safeAtIso,
          updatedAt: nowIso,
          deletedAt: null,
        });
      } else if (note.trim()) {
        await db.entries.put({
          id: createId(),
          habitId: habit.id,
          dateKey: atDateKey,
          kind: 'note',
          value: 0,
          note: note.trim(),
          occurredAt: safeAtIso,
          updatedAt: nowIso,
          deletedAt: null,
        });
      }
      await db.habits.put({
        ...habit,
        quitStartedAt: safeAtIso,
        quitPausedAt: null,
        quitPausedMs: 0,
        quitScheduledResumeAt: null,
        quitScheduledResumeNote: undefined,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastResetQuit', { name: displayHabitName(habit.name, settings.language) }));
  };

  const handleQuitPauseAt = async (habit: Habit, atIso: string, note: string) => {
    const nowIso = new Date().toISOString();
    const atMs = new Date(atIso).getTime();
    const safeAtMs = Number.isFinite(atMs) ? atMs : Date.now();
    const safeAtIso = new Date(safeAtMs).toISOString();
    const atDateKey = formatDateKey(new Date(safeAtMs));
    const elapsedSeconds = Math.floor(getQuitElapsedMs(habit, safeAtMs) / 1000);

    await db.transaction('rw', db.habits, db.entries, async () => {
      await db.entries.put({
        id: createId(),
        habitId: habit.id,
        dateKey: atDateKey,
        kind: 'pause',
        value: elapsedSeconds,
        note: note.trim(),
        occurredAt: safeAtIso,
        updatedAt: nowIso,
        deletedAt: null,
      });
      await db.habits.put({
        ...habit,
        quitPausedAt: safeAtIso,
        quitScheduledResumeAt: null,
        quitScheduledResumeNote: undefined,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastPausedQuit', { name: displayHabitName(habit.name, settings.language) }));
  };

  const handleQuitResumeAt = async (habit: Habit, atIso: string, note: string) => {
    const nowMsVal = Date.now();
    const nowIso = new Date(nowMsVal).toISOString();
    const atMs = new Date(atIso).getTime();
    const safeAtMs = Number.isFinite(atMs) ? atMs : nowMsVal;
    const safeAtIso = new Date(safeAtMs).toISOString();
    const trimmedNote = note.trim();

    if (safeAtMs > nowMsVal) {
      await db.habits.put({
        ...habit,
        quitScheduledResumeAt: safeAtIso,
        quitScheduledResumeNote: trimmedNote || undefined,
        updatedAt: nowIso,
      });
      await reloadFromDb();
      showToast(
        t('toastScheduledResumeQuit', {
          name: displayHabitName(habit.name, settings.language),
          time: formatQuitSinceTimestamp(safeAtIso, settings.language),
        }),
      );
      return;
    }

    const atDateKey = formatDateKey(new Date(safeAtMs));
    const pauseStartMs = habit.quitPausedAt ? new Date(habit.quitPausedAt).getTime() : safeAtMs;
    const addedPauseMs = Number.isFinite(pauseStartMs) ? Math.max(0, safeAtMs - pauseStartMs) : 0;

    await db.transaction('rw', db.habits, db.entries, async () => {
      await db.entries.put({
        id: createId(),
        habitId: habit.id,
        dateKey: atDateKey,
        kind: 'resume',
        value: 0,
        note: trimmedNote,
        occurredAt: safeAtIso,
        updatedAt: nowIso,
        deletedAt: null,
      });
      await db.habits.put({
        ...habit,
        quitPausedAt: null,
        quitScheduledResumeAt: null,
        quitScheduledResumeNote: undefined,
        quitPausedMs: Math.max(0, habit.quitPausedMs || 0) + addedPauseMs,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastResumedQuit', { name: displayHabitName(habit.name, settings.language) }));
  };

  const handleCancelScheduledQuitResume = async (habit: Habit) => {
    const nowIso = new Date().toISOString();
    await db.habits.put({
      ...habit,
      quitScheduledResumeAt: null,
      quitScheduledResumeNote: undefined,
      updatedAt: nowIso,
    });
    await reloadFromDb();
    showToast(t('toastCancelledScheduledResume', { name: displayHabitName(habit.name, settings.language) }));
  };

  const handleUpdateQuitStart = async (
    habit: Habit,
    newIso: string,
    afterPolicy: 'delete' | 'keep' = 'keep',
  ) => {
    const nowIso = new Date().toISOString();
    const oldIso = habit.quitStartedAt;
    const newMsRaw = new Date(newIso).getTime();
    const safeNewMs = Number.isFinite(newMsRaw) ? newMsRaw : Date.now();
    const safeNewIso = new Date(safeNewMs).toISOString();
    const newDateKey = formatDateKey(new Date(safeNewIso));

    const matchingReset = oldIso
      ? entries.find(
          (e) =>
            !e.deletedAt &&
            e.habitId === habit.id &&
            e.kind === 'reset' &&
            e.occurredAt === oldIso,
        )
      : undefined;

    const laterQuitEntries = entries.filter((e) => {
      if (e.deletedAt || e.habitId !== habit.id) return false;
      if (e.kind !== 'reset' && e.kind !== 'pause' && e.kind !== 'resume') return false;
      if (matchingReset && e.id === matchingReset.id) return false;
      const tMs = new Date(e.occurredAt).getTime();
      return Number.isFinite(tMs) && tMs > safeNewMs;
    });

    const earlierResets = entries
      .filter((e) => {
        if (e.deletedAt || e.habitId !== habit.id || e.kind !== 'reset') return false;
        if (matchingReset && e.id === matchingReset.id) return false;
        const tMs = new Date(e.occurredAt).getTime();
        return Number.isFinite(tMs) && tMs <= safeNewMs;
      })
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

    const pauseMs = habit.quitPausedAt ? new Date(habit.quitPausedAt).getTime() : NaN;
    const invalidPause = Number.isFinite(pauseMs) && pauseMs < safeNewMs;

    await db.transaction('rw', db.habits, db.entries, async () => {
      if (afterPolicy === 'delete' && laterQuitEntries.length > 0) {
        for (const entry of laterQuitEntries) {
          await db.entries.put({
            ...entry,
            deletedAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      if (matchingReset) {
        if (afterPolicy === 'delete') {
          const latestEarlierReset = earlierResets[0];
          const prevStartIso =
            latestEarlierReset?.occurredAt ||
            (matchingReset.previousQuitStart &&
            new Date(matchingReset.previousQuitStart).getTime() < safeNewMs
              ? matchingReset.previousQuitStart
              : null);

          if (!prevStartIso) {
            await db.entries.put({
              ...matchingReset,
              deletedAt: nowIso,
              updatedAt: nowIso,
            });
          } else {
            const prevMs = new Date(prevStartIso).getTime();
            const nextVal = Number.isFinite(prevMs)
              ? Math.max(0, Math.floor((safeNewMs - prevMs) / 1000))
              : matchingReset.value;
            await db.entries.put({
              ...matchingReset,
              dateKey: newDateKey,
              occurredAt: safeNewIso,
              previousQuitStart: prevStartIso,
              value: nextVal,
              updatedAt: nowIso,
            });
          }
        } else {
          await db.entries.put({
            ...matchingReset,
            dateKey: newDateKey,
            occurredAt: safeNewIso,
            updatedAt: nowIso,
          });
        }
      }

      const clearPauseForDelete =
        afterPolicy === 'delete' &&
        (laterQuitEntries.some((e) => e.kind === 'pause' || e.kind === 'resume') ||
          (Number.isFinite(pauseMs) && pauseMs > safeNewMs));

      await db.habits.put({
        ...habit,
        quitStartedAt: safeNewIso,
        quitPausedAt: invalidPause || clearPauseForDelete ? null : habit.quitPausedAt,
        quitPausedMs: invalidPause || clearPauseForDelete ? 0 : habit.quitPausedMs,
        quitScheduledResumeAt:
          invalidPause || clearPauseForDelete ? null : habit.quitScheduledResumeAt,
        quitScheduledResumeNote:
          invalidPause || clearPauseForDelete ? undefined : habit.quitScheduledResumeNote,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastUpdated', { name: displayHabitName(habit.name, settings.language) }));
  };

  const handleDeleteQuitStart = async (habit: Habit) => {
    const nowIso = new Date().toISOString();
    const oldIso = habit.quitStartedAt;
    const matchingReset = oldIso
      ? entries.find(
          (e) =>
            !e.deletedAt &&
            e.habitId === habit.id &&
            e.kind === 'reset' &&
            e.occurredAt === oldIso,
        )
      : undefined;

    await db.transaction('rw', db.habits, db.entries, async () => {
      if (matchingReset) {
        await db.entries.put({
          ...matchingReset,
          deletedAt: nowIso,
          updatedAt: nowIso,
        });
      }
      await db.habits.put({
        ...habit,
        quitStartedAt: null,
        quitPausedAt: null,
        quitPausedMs: 0,
        quitScheduledResumeAt: null,
        quitScheduledResumeNote: undefined,
        updatedAt: nowIso,
      });
    });
    await reloadFromDb();
    showToast(t('toastUpdated', { name: displayHabitName(habit.name, settings.language) }));
  };

  return {
    handleConfirmQuitReset,
    handleQuitResetAt,
    handleQuitPauseAt,
    handleQuitResumeAt,
    handleCancelScheduledQuitResume,
    handleUpdateQuitStart,
    handleDeleteQuitStart,
  };
}
