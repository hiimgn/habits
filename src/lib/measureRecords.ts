import { formatDateKey, getEffectiveDateKey, parseDateKey, resolveEntryTimestampIso } from '@/lib/date';
import type { Lang } from '@/lib/i18n';
import {
  clampMoodScore,
  convertLegacyMoodEntry,
  getMoodBandLabel,
  resolveMoodFactorLabels,
} from '@/lib/mood';
import type { Habit, HabitEntry, HabitType } from '@/types/habit';

export const WEIGHT_MIN_KG = 20;
export const WEIGHT_MAX_KG = 300;
export const MEASURE_NOTE_MAX_LENGTH = 280;

export type WeightParseResult =
  | { ok: true; value: number }
  | { ok: false; reason: 'empty' | 'invalid' | 'out_of_range' };

export function roundWeightKg(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatWeightKgValue(value: number): string {
  if (!Number.isFinite(value)) return '';
  const rounded = roundWeightKg(value);
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  return Number.isInteger(normalized) ? String(normalized) : normalized.toFixed(1);
}

/**
 * Parse a user-typed weight string accepting both comma `,` and dot `.` decimal separators.
 * Enforces range [20, 300] kg and rounds to at most 1 decimal place.
 */
export function parseWeightInput(raw: string): WeightParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, reason: 'empty' };
  }
  const normalized = trimmed.replaceAll(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) {
    return { ok: false, reason: 'invalid' };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) {
    return { ok: false, reason: 'invalid' };
  }
  if (num < WEIGHT_MIN_KG || num > WEIGHT_MAX_KG) {
    return { ok: false, reason: 'out_of_range' };
  }
  return { ok: true, value: roundWeightKg(num) };
}

export function composeLocalTimestamp(dateKey: string, hour: number, minute: number): string {
  const base = parseDateKey(dateKey);
  const safeHour = Math.max(0, Math.min(23, Math.floor(hour || 0)));
  const safeMin = Math.max(0, Math.min(59, Math.floor(minute || 0)));
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    safeHour,
    safeMin,
    0,
    0,
  ).toISOString();
}

export function extractLocalDateAndTime(
  timestampIso: string | undefined | null,
  fallbackDateKey?: string,
): { dateKey: string; hour: number; minute: number } {
  if (timestampIso) {
    const dt = new Date(timestampIso);
    if (Number.isFinite(dt.getTime())) {
      return {
        dateKey: formatDateKey(dt),
        hour: dt.getHours(),
        minute: dt.getMinutes(),
      };
    }
  }
  return {
    dateKey: fallbackDateKey || formatDateKey(new Date()),
    hour: 12,
    minute: 0,
  };
}

/** Derive effective dateKey from timestamp using the app's dayRolloverHour rule. */
export function computeEffectiveDateKeyFromTimestamp(
  timestampIso: string,
  dayRolloverHour: number,
): string {
  const dt = new Date(timestampIso);
  if (!Number.isFinite(dt.getTime())) {
    return getEffectiveDateKey(new Date(), dayRolloverHour);
  }
  return getEffectiveDateKey(dt, dayRolloverHour);
}

export function isTimestampInFuture(timestampIso: string, nowMs = Date.now()): boolean {
  const ms = new Date(timestampIso).getTime();
  return Number.isFinite(ms) && ms > nowMs;
}

export function getEntryTimestampIso(
  entry: Pick<HabitEntry, 'timestamp' | 'occurredAt' | 'dateKey' | 'hasTime'>,
): string {
  return resolveEntryTimestampIso(entry);
}

/**
 * Normalize legacy measure records without data loss:
 * - Missing timestamp falls back to valid occurredAt, or local 12:00 on dateKey when date-only.
 * - Missing note defaults to ''.
 * - When `habitType === 'mood'`, idempotently upgrades 1..5 legacy scores (without `valueScale`)
 *   into 10/30/50/70/90 with `valueScale: 100` and `factorIds: []`.
 */
export function normalizeLegacyMeasureRecord(
  entry: HabitEntry,
  habitType?: HabitType,
): HabitEntry {
  if (entry.kind !== 'measure') return entry;

  const hasValidTimestamp =
    typeof entry.timestamp === 'string' && Number.isFinite(new Date(entry.timestamp).getTime());
  const hasValidOccurredAt =
    typeof entry.occurredAt === 'string' && Number.isFinite(new Date(entry.occurredAt).getTime());

  let resolvedTimestamp: string;
  if (hasValidTimestamp) {
    resolvedTimestamp = entry.timestamp as string;
  } else if (entry.hasTime !== false && hasValidOccurredAt) {
    resolvedTimestamp = entry.occurredAt;
  } else {
    resolvedTimestamp = composeLocalTimestamp(entry.dateKey, 12, 0);
  }

  const resolvedOccurredAt = hasValidOccurredAt ? entry.occurredAt : resolvedTimestamp;
  const resolvedNote = typeof entry.note === 'string' ? entry.note : '';

  const baseNormalized =
    entry.timestamp === resolvedTimestamp &&
    entry.occurredAt === resolvedOccurredAt &&
    entry.note === resolvedNote
      ? entry
      : {
          ...entry,
          timestamp: resolvedTimestamp,
          occurredAt: resolvedOccurredAt,
          note: resolvedNote,
        };

  if (habitType === 'mood') {
    return convertLegacyMoodEntry(baseNormalized);
  }

  return baseNormalized;
}

export function normalizeMeasureEntriesWithHabits(
  entries: readonly HabitEntry[],
  habits: readonly Pick<Habit, 'id' | 'type'>[],
): HabitEntry[] {
  const typeMap = new Map<string, HabitType>();
  for (const h of habits) {
    typeMap.set(h.id, h.type);
  }
  return entries.map((entry) =>
    normalizeLegacyMeasureRecord(entry, typeMap.get(entry.habitId)),
  );
}

/**
 * Pure additive upgrade helper for Dexie v1 -> v2 schema migration.
 * Returns only entries that needed normalization so unmodified entries keep exact identity.
 */
export function collectUpgradedMeasureEntriesV1ToV2(entries: readonly HabitEntry[]): HabitEntry[] {
  const updated: HabitEntry[] = [];
  for (const entry of entries) {
    if (entry.kind !== 'measure') continue;
    const normalized = normalizeLegacyMeasureRecord(entry);
    if (normalized !== entry) {
      updated.push(normalized);
    }
  }
  return updated;
}

/**
 * Pure additive upgrade helper for Dexie v2 -> v3 schema migration.
 * Converts legacy Mood entries (1..5 without valueScale) to 0..100 scale (`1->10..5->90`)
 * with `valueScale: 100` and `factorIds: []`, leaving Weight & already-migrated entries untouched.
 */
export function collectUpgradedMeasureEntriesV2ToV3(
  entries: readonly HabitEntry[],
  habits: readonly Pick<Habit, 'id' | 'type'>[],
): HabitEntry[] {
  const moodHabitIds = new Set<string>();
  for (const h of habits) {
    if (h.type === 'mood') moodHabitIds.add(h.id);
  }
  const updated: HabitEntry[] = [];
  for (const entry of entries) {
    if (entry.kind !== 'measure' || !moodHabitIds.has(entry.habitId)) continue;
    const normalized = normalizeLegacyMeasureRecord(entry, 'mood');
    if (normalized !== entry) {
      updated.push(normalized);
    }
  }
  return updated;
}

export function sanitizeMeasureNote(note: string | undefined | null): string {
  return (note ?? '').trim().slice(0, MEASURE_NOTE_MAX_LENGTH);
}

export interface CreateWeightEntryInput {
  id: string;
  habitId: string;
  value: number;
  timestamp: string;
  dayRolloverHour: number;
  note?: string;
  nowIso?: string;
}

export function createWeightEntry(input: CreateWeightEntryInput): HabitEntry {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const safeVal = roundWeightKg(input.value);
  return {
    id: input.id,
    habitId: input.habitId,
    dateKey: computeEffectiveDateKeyFromTimestamp(input.timestamp, input.dayRolloverHour),
    kind: 'measure',
    value: safeVal,
    note: sanitizeMeasureNote(input.note),
    hasTime: true,
    timestamp: input.timestamp,
    occurredAt: input.timestamp,
    updatedAt: nowIso,
    deletedAt: null,
  };
}

export interface UpdateWeightEntryInput {
  value: number;
  timestamp: string;
  dayRolloverHour: number;
  note?: string;
  nowIso?: string;
}

export function updateWeightEntry(
  existing: HabitEntry,
  input: UpdateWeightEntryInput,
): HabitEntry {
  const nowIso = input.nowIso ?? new Date().toISOString();
  return {
    ...existing,
    value: roundWeightKg(input.value),
    dateKey: computeEffectiveDateKeyFromTimestamp(input.timestamp, input.dayRolloverHour),
    note: sanitizeMeasureNote(input.note),
    hasTime: true,
    timestamp: input.timestamp,
    occurredAt: input.timestamp,
    updatedAt: nowIso,
  };
}

export interface CreateMoodEntryInput {
  id: string;
  habitId: string;
  value: number;
  factorIds?: readonly string[];
  timestamp: string;
  dayRolloverHour: number;
  note?: string;
  nowIso?: string;
}

function dedupeFactorIds(factorIds?: readonly string[]): string[] {
  if (!Array.isArray(factorIds) || factorIds.length === 0) return [];
  return Array.from(
    new Set(factorIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)),
  );
}

export function createMoodEntry(input: CreateMoodEntryInput): HabitEntry {
  const nowIso = input.nowIso ?? new Date().toISOString();
  return {
    id: input.id,
    habitId: input.habitId,
    dateKey: computeEffectiveDateKeyFromTimestamp(input.timestamp, input.dayRolloverHour),
    kind: 'measure',
    value: clampMoodScore(input.value),
    valueScale: 100,
    factorIds: dedupeFactorIds(input.factorIds),
    note: sanitizeMeasureNote(input.note),
    hasTime: true,
    timestamp: input.timestamp,
    occurredAt: input.timestamp,
    updatedAt: nowIso,
    deletedAt: null,
  };
}

export interface UpdateMoodEntryInput {
  value: number;
  factorIds?: readonly string[];
  timestamp: string;
  dayRolloverHour: number;
  note?: string;
  nowIso?: string;
}

export function updateMoodEntry(
  existing: HabitEntry,
  input: UpdateMoodEntryInput,
): HabitEntry {
  const nowIso = input.nowIso ?? new Date().toISOString();
  return {
    ...existing,
    value: clampMoodScore(input.value),
    valueScale: 100,
    factorIds: dedupeFactorIds(input.factorIds),
    dateKey: computeEffectiveDateKeyFromTimestamp(input.timestamp, input.dayRolloverHour),
    note: sanitizeMeasureNote(input.note),
    hasTime: true,
    timestamp: input.timestamp,
    occurredAt: input.timestamp,
    updatedAt: nowIso,
  };
}

export function deleteWeightEntry(existing: HabitEntry, nowIso = new Date().toISOString()): HabitEntry {
  return {
    ...existing,
    deletedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function deleteAllMeasureEntriesForHabit(
  entries: readonly HabitEntry[],
  habitId: string,
  nowIso = new Date().toISOString(),
): HabitEntry[] {
  const updates: HabitEntry[] = [];
  for (const entry of entries) {
    if (!entry.deletedAt && entry.habitId === habitId && entry.kind === 'measure') {
      updates.push(deleteWeightEntry(entry, nowIso));
    }
  }
  return updates;
}

export function sortMeasureEntriesNewestFirst(entries: readonly HabitEntry[]): HabitEntry[] {
  return [...entries].sort((a, b) => {
    const msA = new Date(getEntryTimestampIso(a)).getTime();
    const msB = new Date(getEntryTimestampIso(b)).getTime();
    if (msA !== msB) return msB - msA;
    if (a.updatedAt !== b.updatedAt) return b.updatedAt.localeCompare(a.updatedAt);
    return b.id.localeCompare(a.id);
  });
}

export function getActiveWeightEntries(
  entries: readonly HabitEntry[],
  habitId: string,
): HabitEntry[] {
  const filtered = entries
    .filter((e) => !e.deletedAt && e.habitId === habitId && e.kind === 'measure')
    .map((e) => normalizeLegacyMeasureRecord(e, 'weight'));
  return sortMeasureEntriesNewestFirst(filtered);
}

export function getLatestWeightEntry(
  entries: readonly HabitEntry[],
  habitId: string,
  upToDateKey?: string,
): HabitEntry | null {
  const sorted = getActiveWeightEntries(entries, habitId);
  if (!upToDateKey) return sorted[0] ?? null;
  return sorted.find((e) => e.dateKey <= upToDateKey) ?? null;
}

export function getActiveMoodEntries(
  entries: readonly HabitEntry[],
  habitId: string,
): HabitEntry[] {
  const filtered = entries
    .filter((e) => !e.deletedAt && e.habitId === habitId && e.kind === 'measure')
    .map((e) => normalizeLegacyMeasureRecord(e, 'mood'));
  return sortMeasureEntriesNewestFirst(filtered);
}

export function getLatestMoodEntry(
  entries: readonly HabitEntry[],
  habitId: string,
  upToDateKey?: string,
): HabitEntry | null {
  const sorted = getActiveMoodEntries(entries, habitId);
  if (!upToDateKey) return sorted[0] ?? null;
  return sorted.find((e) => e.dateKey <= upToDateKey) ?? null;
}

export function formatWeightRecordDateParts(
  entry: Pick<HabitEntry, 'timestamp' | 'occurredAt' | 'dateKey' | 'hasTime'>,
): { dateDMY: string; timeHM: string; dateTimeDMY: string } {
  const iso = getEntryTimestampIso(entry);
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) {
    const [y, m, d] = entry.dateKey.split('-');
    const dateDMY = y && m && d ? `${d}/${m}/${y}` : entry.dateKey;
    return { dateDMY, timeHM: '12:00', dateTimeDMY: `${dateDMY} 12:00` };
  }
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = String(dt.getFullYear());
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  const dateDMY = `${dd}/${mm}/${yyyy}`;
  const timeHM = `${hh}:${min}`;
  return { dateDMY, timeHM, dateTimeDMY: `${dateDMY} ${timeHM}` };
}

export function escapeCsvCell(raw: string): string {
  const value = String(raw ?? '');
  if (/[",\r\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

export function buildWeightCsv(
  entries: readonly HabitEntry[],
  options: { unit?: string; lang?: Lang } = {},
): string {
  const unit = options.unit || 'kg';
  const lang = options.lang ?? 'vi';
  const header =
    lang === 'en'
      ? ['Date', 'Time', 'Weight', 'Unit', 'Note']
      : ['Ngày', 'Giờ', 'Cân nặng', 'Đơn vị', 'Ghi chú'];

  const sorted = sortMeasureEntriesNewestFirst(
    entries
      .filter((e) => !e.deletedAt && e.kind === 'measure')
      .map((e) => normalizeLegacyMeasureRecord(e, 'weight')),
  );
  const lines = [header.map(escapeCsvCell).join(',')];

  for (const entry of sorted) {
    const { dateDMY, timeHM } = formatWeightRecordDateParts(entry);
    const weightStr = formatWeightKgValue(entry.value);
    const noteStr = entry.note ?? '';
    lines.push([dateDMY, timeHM, weightStr, unit, noteStr].map(escapeCsvCell).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildMoodCsv(
  entries: readonly HabitEntry[],
  habit: Pick<Habit, 'moodFactors'> | null | undefined,
  options: { lang?: Lang } = {},
): string {
  const lang = options.lang ?? 'vi';
  const header =
    lang === 'en'
      ? ['Date', 'Time', 'Score', 'Band', 'Factors', 'Note']
      : ['Ngày', 'Giờ', 'Điểm', 'Mức', 'Yếu tố', 'Ghi chú'];

  const sorted = sortMeasureEntriesNewestFirst(
    entries
      .filter((e) => !e.deletedAt && e.kind === 'measure')
      .map((e) => normalizeLegacyMeasureRecord(e, 'mood')),
  );
  const lines = [header.map(escapeCsvCell).join(',')];

  for (const entry of sorted) {
    const { dateDMY, timeHM } = formatWeightRecordDateParts(entry);
    const score = clampMoodScore(entry.value);
    const bandLabel = getMoodBandLabel(score, lang);
    const factorsStr = resolveMoodFactorLabels(entry.factorIds, habit, lang).join('; ');
    const noteStr = entry.note ?? '';
    lines.push(
      [dateDMY, timeHM, String(score), bandLabel, factorsStr, noteStr]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
