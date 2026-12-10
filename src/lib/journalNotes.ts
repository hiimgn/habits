import type { Lang } from './i18n';
import type { Habit, HabitEntry } from '../types/habit';
import {
  addDays,
  buildHabitSkipsByDate,
  buildHabitTotalsByDate,
  calculateHabitStreaks,
  getEffectiveDateKey,
  getHabitPeriodBounds,
  getHabitPeriodTotal,
  isHabitGoalSatisfied,
  parseDateKey,
  resolveEntryEffectiveDateKey,
  resolveEntryTimestampIso,
} from './date';

export const JOURNAL_FREE_NOTE_HABIT_ID = 'journal-free-note';
export const MAX_FREE_NOTE_LENGTH = 20000;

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
  occurredAt?: string;
  hasTime?: boolean;
  now?: Date;
}

export function createFreeNote({
  id,
  note,
  dateKey,
  dayRolloverHour = 0,
  occurredAt: explicitOccurredAt,
  hasTime: explicitHasTime,
  now = new Date(),
}: CreateFreeNoteInput): HabitEntry {
  const nowIso = now.toISOString();
  const trimmed = (note || '').trim().slice(0, MAX_FREE_NOTE_LENGTH);
  const todayKey = getEffectiveDateKey(now, dayRolloverHour);
  const isToday = dateKey === todayKey;
  let occurredAt = explicitOccurredAt ?? nowIso;
  let hasTime = explicitHasTime ?? true;

  if (!explicitOccurredAt) {
    hasTime = isToday;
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
    hasTime,
    occurredAt,
    updatedAt: nowIso,
    deletedAt: null,
  };
}

export interface UpdateFreeNotePatch {
  note: string;
  occurredAt?: string;
  dateKey?: string;
  hasTime?: boolean;
}

export function updateFreeNote(
  entry: HabitEntry,
  nextNoteOrPatch: string | UpdateFreeNotePatch,
  now = new Date(),
): HabitEntry {
  const nowIso = now.toISOString();
  const patch: UpdateFreeNotePatch =
    typeof nextNoteOrPatch === 'string' ? { note: nextNoteOrPatch } : nextNoteOrPatch;
  const trimmed = (patch.note || '').trim().slice(0, MAX_FREE_NOTE_LENGTH);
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
    occurredAt: patch.occurredAt ?? entry.occurredAt,
    dateKey: patch.dateKey ?? entry.dateKey,
    hasTime: patch.hasTime !== undefined ? patch.hasTime : entry.hasTime,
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

const VI_SHORT_WEEKDAYS_BY_JS_DAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;
const EN_SHORT_WEEKDAYS_BY_JS_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const EN_SHORT_MONTHS = [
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

/**
 * Journal search matching:
 * - NFC-normalized
 * - Trims leading/trailing whitespace of query
 * - Case-insensitive (`toLocaleLowerCase('vi')`)
 * - Diacritic-SENSITIVE ("tuan" does NOT match "tuần")
 * - Single substring match (no tokenization)
 */
export function matchesJournalSearch(noteText: string, query: string): boolean {
  const normalizedQuery = (query || '').normalize('NFC').trim().toLocaleLowerCase('vi');
  if (!normalizedQuery) return true;
  const normalizedText = (noteText || '').normalize('NFC').toLocaleLowerCase('vi');
  return normalizedText.includes(normalizedQuery);
}

/**
 * Format day group headers for the Journal timeline:
 * - "Hôm nay" / "Today"
 * - "Hôm qua" / "Yesterday"
 * - Otherwise "T4, 9 Thg 12" (or "T4, 9 Thg 12, 2025" if different year from today)
 */
export function formatJournalDateGroupLabel(
  dateKey: string,
  todayKey: string,
  lang: Lang = 'vi',
): string {
  if (dateKey === todayKey) {
    return lang === 'vi' ? 'Hôm nay' : 'Today';
  }
  if (dateKey === addDays(todayKey, -1)) {
    return lang === 'vi' ? 'Hôm qua' : 'Yesterday';
  }
  const dt = parseDateKey(dateKey);
  const todayDt = parseDateKey(todayKey);
  const jsDay = dt.getDay();
  const d = dt.getDate();
  const m = dt.getMonth() + 1;
  const includeYear = dt.getFullYear() !== todayDt.getFullYear();

  if (lang === 'vi') {
    const weekday = VI_SHORT_WEEKDAYS_BY_JS_DAY[jsDay] || 'CN';
    return includeYear
      ? `${weekday}, ${d} Thg ${m}, ${dt.getFullYear()}`
      : `${weekday}, ${d} Thg ${m}`;
  }
  const weekday = EN_SHORT_WEEKDAYS_BY_JS_DAY[jsDay] || 'Sun';
  const monthLabel = EN_SHORT_MONTHS[m - 1] || 'Jan';
  return includeYear
    ? `${weekday}, ${monthLabel} ${d}, ${dt.getFullYear()}`
    : `${weekday}, ${monthLabel} ${d}`;
}

export interface JournalDateGroup {
  dateKey: string;
  label: string;
  entries: HabitEntry[];
}

export function groupFreeNotesByDate(
  notes: readonly HabitEntry[],
  options: {
    todayKey: string;
    dayRolloverHour?: number;
    lang?: Lang;
  },
): JournalDateGroup[] {
  const { todayKey, dayRolloverHour = 0, lang = 'vi' } = options;
  const byDate = new Map<string, HabitEntry[]>();

  for (const entry of notes) {
    if (!isFreeNoteEntry(entry)) continue;
    const dk = resolveEntryEffectiveDateKey(entry, dayRolloverHour);
    const bucket = byDate.get(dk);
    if (bucket) {
      bucket.push(entry);
    } else {
      byDate.set(dk, [entry]);
    }
  }

  const sortedDateKeys = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a));
  return sortedDateKeys.map((dk) => {
    const dayEntries = (byDate.get(dk) || []).sort((a, b) => {
      const tsCmp = resolveEntryTimestampIso(b).localeCompare(resolveEntryTimestampIso(a));
      if (tsCmp !== 0) return tsCmp;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
    return {
      dateKey: dk,
      label: formatJournalDateGroupLabel(dk, todayKey, lang),
      entries: dayEntries,
    };
  });
}

export function calculateJournalStreaks(
  habit: Habit,
  entries: readonly HabitEntry[],
  todayKey: string,
  dayRolloverHour = 0,
  nowMs = Date.now(),
): { currentStreak: number; bestStreak: number } {
  const totalsByDate = getJournalDayTotals(entries, habit, dayRolloverHour);
  const goalPeriod = habit.goalPeriod || 'day';

  if (goalPeriod === 'day') {
    const skipByDate = buildHabitSkipsByDate([...entries], habit.id);
    return calculateHabitStreaks(habit, totalsByDate, todayKey, nowMs, skipByDate);
  }

  let earliestKey = getEffectiveDateKey(new Date(habit.createdAt), dayRolloverHour);
  for (const dk of totalsByDate.keys()) {
    if (dk < earliestKey) earliestKey = dk;
  }
  if (earliestKey > todayKey) earliestKey = todayKey;

  const firstBounds = getHabitPeriodBounds(habit, earliestKey);
  const todayBounds = getHabitPeriodBounds(habit, todayKey);

  let running = 0;
  let bestStreak = 0;
  let cursorBounds = firstBounds;

  for (let guard = 0; guard < 2000 && cursorBounds.startKey <= todayBounds.startKey; guard += 1) {
    const total = getHabitPeriodTotal(habit, totalsByDate, cursorBounds.startKey);
    const hit = isHabitGoalSatisfied(habit, total);
    const isOngoing = cursorBounds.startKey === todayBounds.startKey;

    if (hit) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (!isOngoing) {
      running = 0;
    }
    cursorBounds = getHabitPeriodBounds(habit, addDays(cursorBounds.endKey, 1));
  }

  return { currentStreak: running, bestStreak };
}

function getJournalPeriodUnitLabel(
  goalPeriod: Habit['goalPeriod'],
  count: number,
  lang: Lang,
): string {
  if (lang === 'vi') {
    switch (goalPeriod) {
      case 'week':
        return 'tuần';
      case 'month':
        return 'tháng';
      case 'year':
        return 'năm';
      case 'custom':
        return 'chu kỳ';
      default:
        return 'ngày';
    }
  }
  const singular = Math.abs(count) === 1;
  switch (goalPeriod) {
    case 'week':
      return singular ? 'week' : 'weeks';
    case 'month':
      return singular ? 'month' : 'months';
    case 'year':
      return singular ? 'year' : 'years';
    case 'custom':
      return singular ? 'period' : 'periods';
    default:
      return singular ? 'day' : 'days';
  }
}

export function formatJournalHeaderSubtitle(params: {
  habit: Habit | null | undefined;
  entries: readonly HabitEntry[];
  todayKey: string;
  dayRolloverHour?: number;
  lang?: Lang;
  nowMs?: number;
}): string | null {
  const {
    habit,
    entries,
    todayKey,
    dayRolloverHour = 0,
    lang = 'vi',
    nowMs = Date.now(),
  } = params;

  if (!habit || habit.deletedAt || habit.archived || habit.type !== 'journal') {
    return null;
  }

  const { currentStreak } = calculateJournalStreaks(
    habit,
    entries,
    todayKey,
    dayRolloverHour,
    nowMs,
  );
  const todayWords = getJournalDayTotals(entries, 'từ', dayRolloverHour).get(todayKey) || 0;

  const todayPart =
    lang === 'vi'
      ? todayWords > 0
        ? `${todayWords} từ hôm nay`
        : 'Hôm nay chưa viết'
      : todayWords > 0
        ? `${todayWords} ${todayWords === 1 ? 'word' : 'words'} today`
        : 'Nothing written today';

  if (currentStreak <= 0) {
    return todayPart;
  }

  const periodUnit = getJournalPeriodUnitLabel(habit.goalPeriod, currentStreak, lang);
  const streakPart =
    lang === 'vi'
      ? `${currentStreak} ${periodUnit} liên tiếp`
      : `${currentStreak} ${periodUnit} in a row`;

  return `${streakPart} · ${todayPart}`;
}

