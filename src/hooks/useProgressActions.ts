import { formatFullDate, getHabitStepAmount, isHoursUnit, resolveEntryTimestampIso, type SkipMode } from '@/lib/date';
import { db } from '@/lib/db';
import type { TKey } from '@/lib/i18n';
import { JOURNAL_FREE_NOTE_HABIT_ID, updateFreeNote } from '@/lib/journalNotes';
import { createId } from '@/lib/utils';
import type { AppSettings, Habit, HabitEntry } from '@/types/habit';

export interface UseProgressActionsParams {
  entries: HabitEntry[];
  settings: AppSettings;
  todayKey: string;
  reloadFromDb: () => Promise<void>;
  upsertLocalEntries: (updated: HabitEntry[]) => void;
  /** From useNoteActions. */
  handleAddNote: (habitId: string, dateKey: string, note: string) => Promise<void>;
  showToast: (msg: string) => void;
  t: (key: TKey, params?: Record<string, string | number>) => string;
}

/** Progress entries per day: add / toggle / subtract / adjust / set total / edit entry / skip day. */
export function useProgressActions({
  entries,
  settings,
  todayKey,
  reloadFromDb,
  upsertLocalEntries,
  handleAddNote,
  showToast,
  t,
}: UseProgressActionsParams) {
  const addProgressEntry = async (
    habit: Habit,
    dateKey: string,
    value: number,
    note = '',
    opts?: { occurredAt?: string; hasTime?: boolean },
  ) => {
    const nowIso = new Date().toISOString();
    const entry: HabitEntry = {
      id: createId(),
      habitId: habit.id,
      dateKey,
      kind: 'progress',
      value,
      note,
      hasTime: opts?.hasTime,
      occurredAt: opts?.occurredAt ?? nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    await db.entries.put(entry);
    upsertLocalEntries([entry]);
  };

  const toggleDayProgress = async (habit: Habit, dateKey: string) => {
    if (
      habit.type === 'quit' ||
      habit.type === 'mood' ||
      habit.type === 'weight' ||
      habit.type === 'task' ||
      habit.type === 'journal'
    ) {
      return;
    }
    const nowIso = new Date().toISOString();
    const dayEntries = entries.filter(
      (e) => !e.deletedAt && e.habitId === habit.id && e.dateKey === dateKey && e.kind === 'progress',
    );
    const currentTotal = dayEntries.reduce((s, e) => s + e.value, 0);
    const stepAmt = getHabitStepAmount(habit);
    const isHoursHabit = isHoursUnit(habit.unit);
    const effectiveTarget = habit.target > 0 ? habit.target : 1;

    if (
      habit.type === 'count' &&
      habit.target <= 1 &&
      (stepAmt === 1 || (isHoursHabit && habit.target < 1 && (habit.stepAmount ?? 1) <= 1)) &&
      (habit.goalType || 'positive') === 'positive' &&
      (habit.goalPeriod || 'day') === 'day'
    ) {
      if (isHoursHabit && habit.target > 0 && habit.target < 1 && stepAmt < habit.target - 1e-6) {
        await addProgressEntry(habit, dateKey, stepAmt);
        return;
      }
      if (currentTotal >= effectiveTarget - 1e-6) {
        const deleted = dayEntries.map((e) => ({ ...e, deletedAt: nowIso, updatedAt: nowIso }));
        await db.entries.bulkPut(deleted);
        upsertLocalEntries(deleted);
      } else {
        await addProgressEntry(habit, dateKey, habit.target > 0 ? habit.target : 1);
      }
      return;
    }

    if (habit.type === 'count') {
      await addProgressEntry(habit, dateKey, stepAmt);
      return;
    }

    if (currentTotal >= effectiveTarget - 1e-6 && (stepAmt === 1 || (isHoursHabit && (habit.stepAmount ?? 1) <= 1))) {
      const deleted = dayEntries.map((e) => ({ ...e, deletedAt: nowIso, updatedAt: nowIso }));
      await db.entries.bulkPut(deleted);
      upsertLocalEntries(deleted);
    } else {
      const addVal =
        (habit.stepAmount ?? 1) > 1
          ? stepAmt
          : isHoursHabit
            ? Math.min(0.5, effectiveTarget)
            : Math.min(30, effectiveTarget);
      await addProgressEntry(habit, dateKey, addVal);
    }
  };

  const subtractProgressFromDay = async (habit: Habit, dateKey: string, amount: number) => {
    let remaining = Math.max(0, amount);
    if (remaining <= 0) return;
    const nowIso = new Date().toISOString();
    const dayProgress = entries
      .filter(
        (e) =>
          !e.deletedAt &&
          e.habitId === habit.id &&
          e.dateKey === dateKey &&
          e.kind === 'progress',
      )
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

    const updates: HabitEntry[] = [];
    for (const entry of dayProgress) {
      if (remaining <= 0) break;
      if (entry.value <= remaining) {
        updates.push({ ...entry, deletedAt: nowIso, updatedAt: nowIso });
        remaining -= entry.value;
      } else {
        updates.push({
          ...entry,
          value: entry.value - remaining,
          updatedAt: nowIso,
        });
        remaining = 0;
      }
    }
    if (updates.length > 0) {
      await db.entries.bulkPut(updates);
      await reloadFromDb();
    }
  };

  const handleAdjustDayProgress = async (habit: Habit, dateKey: string, delta: number) => {
    if (habit.type === 'journal' || dateKey > todayKey || delta === 0) return;
    if (delta > 0) {
      await addProgressEntry(habit, dateKey, delta);
    } else {
      await subtractProgressFromDay(habit, dateKey, Math.abs(delta));
    }
  };

  const handleSetDayTotal = async (
    habit: Habit,
    dateKey: string,
    newTotal: number,
    note = '',
  ) => {
    if (habit.type === 'journal' || dateKey > todayKey) return;
    const safeTarget = Math.max(0, newTotal);
    const currentTotal = entries
      .filter(
        (e) =>
          !e.deletedAt &&
          e.habitId === habit.id &&
          e.dateKey === dateKey &&
          e.kind === 'progress',
      )
      .reduce((s, e) => s + e.value, 0);

    if (safeTarget > currentTotal) {
      await addProgressEntry(habit, dateKey, safeTarget - currentTotal, note);
    } else if (safeTarget < currentTotal) {
      await subtractProgressFromDay(habit, dateKey, currentTotal - safeTarget);
      if (note.trim()) {
        await handleAddNote(habit.id, dateKey, note.trim());
      }
    } else if (note.trim()) {
      await handleAddNote(habit.id, dateKey, note.trim());
    }
  };

  const handleUpdateEntry = async (entryId: string, value: number, note: string) => {
    const existing = entries.find((e) => e.id === entryId);
    if (!existing) return;
    const now = new Date();
    const nowIso = now.toISOString();
    if (existing.kind === 'note') {
      if (existing.habitId === JOURNAL_FREE_NOTE_HABIT_ID) {
        await db.entries.put(updateFreeNote(existing, note, now));
      } else {
        const trimmed = note.trim();
        await db.entries.put(
          trimmed
            ? { ...existing, value: 0, note: trimmed, updatedAt: nowIso }
            : { ...existing, note: '', updatedAt: nowIso, deletedAt: nowIso },
        );
      }
      await reloadFromDb();
      return;
    }
    const syncedMeasureFields =
      existing.kind === 'measure'
        ? (() => {
            const iso = resolveEntryTimestampIso(existing) || nowIso;
            return { timestamp: iso, occurredAt: iso };
          })()
        : {};
    await db.entries.put({
      ...existing,
      ...syncedMeasureFields,
      value,
      note,
      updatedAt: nowIso,
    });
    await reloadFromDb();
  };

  const handleSkipDay = async (
    habit: Habit,
    dateKey: string,
    mode: SkipMode,
    note: string,
  ) => {
    if (dateKey > todayKey) return;
    const nowIso = new Date().toISOString();
    const existingSkips = entries.filter(
      (e) => !e.deletedAt && e.habitId === habit.id && e.dateKey === dateKey && e.kind === 'skip',
    );
    const updates: HabitEntry[] = existingSkips.map((e) => ({
      ...e,
      deletedAt: nowIso,
      updatedAt: nowIso,
    }));
    updates.push({
      id: createId(),
      habitId: habit.id,
      dateKey,
      kind: 'skip',
      value: mode === 'preserve' ? 1 : 0,
      note: note.trim(),
      occurredAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    });
    await db.entries.bulkPut(updates);
    upsertLocalEntries(updates);
    showToast(t('toastSkippedDay', { date: formatFullDate(dateKey, settings.language) }));
  };

  return {
    addProgressEntry,
    toggleDayProgress,
    subtractProgressFromDay,
    handleAdjustDayProgress,
    handleSetDayTotal,
    handleUpdateEntry,
    handleSkipDay,
  };
}
