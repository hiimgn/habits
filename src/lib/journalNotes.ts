import type { Habit, HabitEntry } from '../types/habit';
import {
  buildHabitTotalsByDate,
  getEffectiveDateKey,
  parseDateKey,
  resolveEntryEffectiveDateKey,
  resolveEntryTimestampIso,
} from './date';

export const JOURNAL_FREE_NOTE_HABIT_ID = 'journal-free-note';
export const MAX_FREE_NOTE_LENGTH = 5000;

export function isFreeNoteEntry(entry: HabitEntry): boolean {
  return (
    !entry.deletedAt &&
    entry.kind === 'note' &&
    entry.habitId === JOURNAL_FREE_NOTE_HABIT_ID &&
    (entry.note || '').trim().length > 0
  );
}

export function isWordUnit(unit?: string | null): boolean {
  const normalized = (unit ?? '').trim().toLowerCase();
  return (
    normalized === 'từ' ||
    normalized === 'tu' ||
    normalized === 'word' ||
    normalized === 'words'
  );
}

export function countWords(text: string): number {
  const trimmed = (text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export interface CreateFreeNoteInput {
  id?: string;
  note: string;
  dateKey: string;
  dayRolloverHour?: number;
  now?: Date;
}

export function createFreeNote({
  id,
  note,
  dateKey,
  dayRolloverHour = 0,
  now = new Date(),
}: CreateFreeNoteInput): HabitEntry {
  const nowIso = now.toISOString();
  const trimmed = (note || '').trim().slice(0, MAX_FREE_NOTE_LENGTH);
  const todayKey = getEffectiveDateKey(now, dayRolloverHour);
  const isToday = dateKey === todayKey;
  let occurredAt = nowIso;
  if (!isToday) {
    const base = parseDateKey(dateKey);
    occurredAt = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      12,
      0,
      0,
      0,
    ).toISOString();
  }

  return {
    id:
      id ??
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`),
    habitId: JOURNAL_FREE_NOTE_HABIT_ID,
    dateKey,
    kind: 'note',
    value: 0,
    note: trimmed,
    hasTime: isToday,
    occurredAt,
    updatedAt: nowIso,
    deletedAt: null,
  };
}

export function updateFreeNote(
  entry: HabitEntry,
  nextNote: string,
  now = new Date(),
): HabitEntry {
  const nowIso = now.toISOString();
  const trimmed = (nextNote || '').trim().slice(0, MAX_FREE_NOTE_LENGTH);
  if (!trimmed) {
    return {
      ...entry,
      note: '',
      updatedAt: nowIso,
      deletedAt: nowIso,
    };
  }
  return {
    ...entry,
    note: trimmed,
    updatedAt: nowIso,
  };
}

export function softDeleteFreeNote(
  entry: HabitEntry,
  now = new Date(),
): HabitEntry {
  const nowIso = now.toISOString();
  return {
    ...entry,
    updatedAt: nowIso,
    deletedAt: nowIso,
  };
}

export function getFreeNotes(entries: readonly HabitEntry[]): HabitEntry[] {
  return entries
    .filter(isFreeNoteEntry)
    .sort((a, b) => {
      const tsCmp = resolveEntryTimestampIso(b).localeCompare(
        resolveEntryTimestampIso(a),
      );
      if (tsCmp !== 0) return tsCmp;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
}

export function getJournalDayTotals(
  entries: readonly HabitEntry[],
  habitOrUnit?: Pick<Habit, 'unit'> | string | null,
  dayRolloverHour = 0,
): Map<string, number> {
  const unit =
    typeof habitOrUnit === 'string' || habitOrUnit == null
      ? habitOrUnit
      : habitOrUnit.unit;
  const useWords = isWordUnit(unit);
  const totals = new Map<string, number>();

  for (const entry of entries) {
    if (!isFreeNoteEntry(entry)) continue;
    const dk = resolveEntryEffectiveDateKey(entry, dayRolloverHour);
    const amount = useWords ? countWords(entry.note) : 1;
    if (amount > 0) {
      totals.set(dk, (totals.get(dk) || 0) + amount);
    }
  }
  return totals;
}

export function buildHabitTotalsByDateForHabit(
  habit: Pick<Habit, 'id' | 'type' | 'unit'>,
  entries: HabitEntry[],
  dayRolloverHour = 0,
): Map<string, number> {
  if (habit.type === 'journal') {
    return getJournalDayTotals(entries, habit, dayRolloverHour);
  }
  return buildHabitTotalsByDate(entries, habit.id);
}

/**
 * Idempotent v4 migration & import/sync normalization for journal entries:
 * - Active `kind: 'note'` entries belonging to legacy `type === 'journal'` habits
 *   are converted into free notes (`habitId = JOURNAL_FREE_NOTE_HABIT_ID`), or
 *   soft-deleted if blank.
 * - Active `kind: 'progress'` entries belonging to legacy `type === 'journal'` habits
 *   are soft-deleted so journal daily totals are computed purely from free notes.
 * - Notes on non-journal habits (`count`, `timer`, `quit`, `mood`, `weight`, etc.)
 *   are NEVER modified.
 */
export function collectJournalV4Upgrades(
  habits: readonly Pick<Habit, 'id' | 'type'>[],
  entries: readonly HabitEntry[],
  nowIso = new Date().toISOString(),
): HabitEntry[] {
  const journalHabitIds = new Set(
    habits
      .filter((h) => h.type === 'journal' && h.id !== JOURNAL_FREE_NOTE_HABIT_ID)
      .map((h) => h.id),
  );
  if (journalHabitIds.size === 0) return [];

  const upgrades: HabitEntry[] = [];
  for (const entry of entries) {
    if (entry.deletedAt) continue;
    if (entry.habitId === JOURNAL_FREE_NOTE_HABIT_ID) continue;
    if (!journalHabitIds.has(entry.habitId)) continue;

    const nextUpdatedAt =
      entry.updatedAt && entry.updatedAt >= nowIso
        ? new Date(new Date(entry.updatedAt).getTime() + 1).toISOString()
        : nowIso;

    if (entry.kind === 'note') {
      const trimmed = (entry.note || '').trim().slice(0, MAX_FREE_NOTE_LENGTH);
      if (!trimmed) {
        upgrades.push({
          ...entry,
          note: '',
          updatedAt: nextUpdatedAt,
          deletedAt: nextUpdatedAt,
        });
      } else {
        upgrades.push({
          ...entry,
          habitId: JOURNAL_FREE_NOTE_HABIT_ID,
          note: trimmed,
          value: 0,
          updatedAt: nextUpdatedAt,
        });
      }
    } else if (entry.kind === 'progress') {
      upgrades.push({
        ...entry,
        updatedAt: nextUpdatedAt,
        deletedAt: nextUpdatedAt,
      });
    }
  }
  return upgrades;
}
