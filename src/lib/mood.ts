import { Smile } from 'lucide-react';
import type { Lang } from '@/lib/i18n';
import { createId, normalizeHabitNameKey } from '@/lib/utils';
import type { Habit, HabitEntry, MoodFactor } from '@/types/habit';

export const MOOD_SCORE_MIN = 0;
export const MOOD_SCORE_MAX = 100;
export const MOOD_SCORE_DEFAULT = 50;
export const MOOD_FACTOR_MAX_LENGTH = 20;
export const MOOD_CUSTOM_FACTORS_MAX = 30;

export type MoodBandId = 'terrible' | 'bad' | 'okay' | 'good' | 'great';

export interface MoodBand {
  id: MoodBandId;
  min: number;
  max: number;
  midpoint: number;
  label: { vi: string; en: string };
}

export const MOOD_BANDS: readonly MoodBand[] = [
  { id: 'terrible', min: 0, max: 20, midpoint: 10, label: { vi: 'Rất tệ', en: 'Terrible' } },
  { id: 'bad', min: 21, max: 40, midpoint: 30, label: { vi: 'Tệ', en: 'Bad' } },
  { id: 'okay', min: 41, max: 60, midpoint: 50, label: { vi: 'Ổn', en: 'Okay' } },
  { id: 'good', min: 61, max: 80, midpoint: 70, label: { vi: 'Tốt', en: 'Good' } },
  { id: 'great', min: 81, max: 100, midpoint: 90, label: { vi: 'Tuyệt vời', en: 'Great' } },
] as const;

export interface MoodDefaultFactor {
  id: string;
  label: { vi: string; en: string };
}

export const MOOD_DEFAULT_FACTORS: readonly MoodDefaultFactor[] = [
  { id: 'family', label: { vi: 'Gia đình', en: 'Family' } },
  { id: 'friends', label: { vi: 'Bạn bè', en: 'Friends' } },
  { id: 'partner', label: { vi: 'Người yêu', en: 'Partner' } },
  { id: 'health', label: { vi: 'Sức khỏe', en: 'Health' } },
  { id: 'sleep', label: { vi: 'Giấc ngủ', en: 'Sleep' } },
  { id: 'work', label: { vi: 'Công việc', en: 'Work' } },
  { id: 'study', label: { vi: 'Học tập', en: 'Study' } },
  { id: 'money', label: { vi: 'Tiền bạc', en: 'Money' } },
  { id: 'hobby', label: { vi: 'Sở thích', en: 'Hobby' } },
  { id: 'weather', label: { vi: 'Thời tiết', en: 'Weather' } },
  { id: 'news', label: { vi: 'Tin tức', en: 'News' } },
] as const;

export const LEGACY_MOOD_SCORE_MAP: Readonly<Record<number, number>> = {
  1: 10,
  2: 30,
  3: 50,
  4: 70,
  5: 90,
};

const DEFAULT_FACTOR_BY_ID = new Map<string, MoodDefaultFactor>(
  MOOD_DEFAULT_FACTORS.map((f) => [f.id, f]),
);

export function clampMoodScore(score: number): number {
  if (!Number.isFinite(score)) return MOOD_SCORE_DEFAULT;
  return Math.max(MOOD_SCORE_MIN, Math.min(MOOD_SCORE_MAX, Math.round(score)));
}

export function getMoodBand(score: number): MoodBand {
  const safe = clampMoodScore(score);
  for (const band of MOOD_BANDS) {
    if (safe >= band.min && safe <= band.max) {
      return band;
    }
  }
  return MOOD_BANDS[2];
}

export function getMoodBandLabel(score: number, lang: Lang = 'vi'): string {
  return getMoodBand(score).label[lang];
}

export function formatMoodScoreDisplay(score: number | undefined, lang: Lang = 'vi'): string {
  if (score === undefined || !Number.isFinite(score)) {
    return lang === 'vi' ? 'Chưa ghi' : 'Not logged';
  }
  const safe = clampMoodScore(score);
  return `${safe} · ${getMoodBandLabel(safe, lang)}`;
}

export function getMoodLabel(value: number | undefined, lang: Lang = 'vi'): string {
  return formatMoodScoreDisplay(value, lang);
}

export function getMoodIcon(_value?: number | undefined) {
  return Smile;
}

/**
 * Idempotently normalize a legacy Mood entry (1..5 without valueScale) into 0..100 scale.
 * Already-migrated entries (`valueScale === 100`) keep their exact value (even 1..5 on 0..100 scale).
 */
export function convertLegacyMoodEntry(entry: HabitEntry): HabitEntry {
  if (entry.kind !== 'measure') return entry;

  const existingFactors = Array.isArray(entry.factorIds)
    ? Array.from(
        new Set(
          entry.factorIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0,
          ),
        ),
      )
    : [];

  if (entry.valueScale === 100) {
    const safeVal = clampMoodScore(entry.value);
    const sameFactors =
      Array.isArray(entry.factorIds) &&
      entry.factorIds.length === existingFactors.length &&
      entry.factorIds.every((id, idx) => id === existingFactors[idx]);
    if (entry.value === safeVal && sameFactors) {
      return entry;
    }
    return {
      ...entry,
      value: safeVal,
      factorIds: existingFactors,
    };
  }

  let nextValue: number;
  if (
    Number.isInteger(entry.value) &&
    entry.value >= 1 &&
    entry.value <= 5 &&
    Object.prototype.hasOwnProperty.call(LEGACY_MOOD_SCORE_MAP, entry.value)
  ) {
    nextValue = LEGACY_MOOD_SCORE_MAP[entry.value];
  } else {
    nextValue = clampMoodScore(entry.value);
  }

  return {
    ...entry,
    value: nextValue,
    valueScale: 100,
    factorIds: existingFactors,
  };
}

export function getAllMoodFactors(
  habit: Pick<Habit, 'moodFactors'> | null | undefined,
  lang: Lang = 'vi',
): Array<{ id: string; label: string; isCustom: boolean }> {
  const defaults = MOOD_DEFAULT_FACTORS.map((f) => ({
    id: f.id,
    label: f.label[lang],
    isCustom: false,
  }));
  const custom = (habit?.moodFactors ?? [])
    .filter((f) => f && typeof f.id === 'string' && typeof f.label === 'string' && f.label.trim())
    .map((f) => ({
      id: f.id,
      label: f.label.trim(),
      isCustom: true,
    }));
  return [...defaults, ...custom];
}

export function resolveMoodFactorLabel(
  factorId: string,
  habit: Pick<Habit, 'moodFactors'> | null | undefined,
  lang: Lang = 'vi',
): string | null {
  const def = DEFAULT_FACTOR_BY_ID.get(factorId);
  if (def) return def.label[lang];
  const custom = (habit?.moodFactors ?? []).find((f) => f.id === factorId);
  if (custom && custom.label.trim()) return custom.label.trim();
  return null;
}

export function resolveMoodFactorLabels(
  factorIds: readonly string[] | undefined,
  habit: Pick<Habit, 'moodFactors'> | null | undefined,
  lang: Lang = 'vi',
): string[] {
  if (!Array.isArray(factorIds) || factorIds.length === 0) return [];
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const id of factorIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const label = resolveMoodFactorLabel(id, habit, lang);
    if (label) labels.push(label);
  }
  return labels;
}

export type AddMoodFactorResult =
  | { ok: true; factor: MoodFactor; nextMoodFactors: MoodFactor[] }
  | { ok: false; reason: 'empty' | 'too_long' | 'duplicate' | 'limit_reached' };

export function sanitizeMoodFactorLabel(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function addCustomMoodFactor(
  existingFactors: readonly MoodFactor[] | undefined,
  rawLabel: string,
): AddMoodFactorResult {
  const cleaned = sanitizeMoodFactorLabel(rawLabel);
  if (!cleaned) {
    return { ok: false, reason: 'empty' };
  }
  if (cleaned.length > MOOD_FACTOR_MAX_LENGTH) {
    return { ok: false, reason: 'too_long' };
  }

  const currentCustom = Array.isArray(existingFactors) ? [...existingFactors] : [];
  if (currentCustom.length >= MOOD_CUSTOM_FACTORS_MAX) {
    return { ok: false, reason: 'limit_reached' };
  }

  const candidateKey = normalizeHabitNameKey(cleaned);
  for (const def of MOOD_DEFAULT_FACTORS) {
    if (
      normalizeHabitNameKey(def.label.vi) === candidateKey ||
      normalizeHabitNameKey(def.label.en) === candidateKey
    ) {
      return { ok: false, reason: 'duplicate' };
    }
  }
  for (const custom of currentCustom) {
    if (normalizeHabitNameKey(custom.label) === candidateKey) {
      return { ok: false, reason: 'duplicate' };
    }
  }

  const factor: MoodFactor = {
    id: `cf_${createId()}`,
    label: cleaned,
  };

  return {
    ok: true,
    factor,
    nextMoodFactors: [...currentCustom, factor],
  };
}
