import type { JournalNoteSavePayload } from '@/components/JournalNoteSheet';
import { db } from '@/lib/db';
import type { TKey } from '@/lib/i18n';
import {
  JOURNAL_FREE_NOTE_HABIT_ID,
  createFreeNote,
  softDeleteFreeNote,
  updateFreeNote,
} from '@/lib/journalNotes';
import { createId } from '@/lib/utils';
import type { AppSettings, Habit, HabitEntry } from '@/types/habit';

export interface UseNoteActionsParams {
  habits: Habit[];
  entries: HabitEntry[];
  settings: AppSettings;
  upsertLocalEntries: (updated: HabitEntry[]) => void;
  showToast: (msg: string) => void;
  t: (key: TKey, params?: Record<string, string | number>) => string;
}

/** Per-habit notes, entry soft-delete, and free journal notes. */
export function useNoteActions({
  habits,
  entries,
  settings,
  upsertLocalEntries,
  showToast,
  t,
}: UseNoteActionsParams) {
  const handleAddNote = async (habitId: string, dateKey: string, note: string) => {
    const trimmed = note.trim();
    if (!trimmed) return;
    const targetHabit = habits.find((h) => h.id === habitId);
    if (habitId === JOURNAL_FREE_NOTE_HABIT_ID || targetHabit?.type === 'journal') {
      const entry = createFreeNote({
        id: createId(),
        note: trimmed,
        dateKey,
        dayRolloverHour: settings.dayRolloverHour,
      });
      await db.entries.put(entry);
      upsertLocalEntries([entry]);
      showToast(t('toastSavedNote'));
      return;
    }
    const nowIso = new Date().toISOString();
    const entry: HabitEntry = {
      id: createId(),
      habitId,
      dateKey,
      kind: 'note',
      value: 0,
      note: trimmed,
      occurredAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    await db.entries.put(entry);
    upsertLocalEntries([entry]);
    showToast(t('toastSavedNote'));
  };

  const handleDeleteEntry = async (entryId: string) => {
    const existing = entries.find((e) => e.id === entryId);
    if (!existing) return;
    const nowIso = new Date().toISOString();
    const deleted = { ...existing, deletedAt: nowIso, updatedAt: nowIso };
    await db.entries.put(deleted);
    upsertLocalEntries([deleted]);
  };

  const handleSaveFreeNote = async (payload: JournalNoteSavePayload) => {
    const now = new Date();
    if (payload.entryId) {
      const existing = entries.find((e) => e.id === payload.entryId);
      if (!existing) return;
      const updated = updateFreeNote(
        existing,
        {
          note: payload.note,
          occurredAt: payload.occurredAt,
          dateKey: payload.dateKey,
          hasTime: payload.hasTime,
        },
        now,
      );
      await db.entries.put(updated);
      upsertLocalEntries([updated]);
    } else {
      const created = createFreeNote({
        id: createId(),
        note: payload.note,
        dateKey: payload.dateKey,
        dayRolloverHour: settings.dayRolloverHour,
        occurredAt: payload.occurredAt,
        hasTime: payload.hasTime,
        now,
      });
      await db.entries.put(created);
      upsertLocalEntries([created]);
    }
  };

  const handleDeleteFreeNote = async (entry: HabitEntry) => {
    const deleted = softDeleteFreeNote(entry);
    await db.entries.put(deleted);
    upsertLocalEntries([deleted]);
  };

  return {
    handleAddNote,
    handleDeleteEntry,
    handleSaveFreeNote,
    handleDeleteFreeNote,
  };
}
