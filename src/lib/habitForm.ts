import type { HealthConnectAutoSource } from '@/integrations/types';
import { canonicalHabitNameKey } from '@/lib/habitNames';
import type { Lang } from '@/lib/i18n';
import type { Habit, HabitDraft, HabitGoalType, HabitSection, HabitType } from '@/types/habit';

export function clampCustomPeriodDays(value: number | string): number {
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return 2;
  return Math.max(2, Math.min(365, Math.round(num)));
}

/** Concise mode-only summary shown on the Timer row pill in HabitFormBody. */
export function getTimerModeSummary(
  mode: 'stopwatch' | 'countdown',
  lang: Lang,
): string {
  if (mode === 'countdown') {
    return lang === 'vi' ? 'Đếm ngược' : 'Countdown';
  }
  return lang === 'vi' ? 'Bấm giờ' : 'Stopwatch';
}

/**
 * Resolve persisted quit-habit fields (including legacy `section`) on create/update
 * so removing the "Nhóm hiển thị" control from the Quit form never drops or overwrites fields.
 */
export function resolveQuitHabitSaveFields(
  values: Pick<
    HabitDraft,
    'type' | 'section' | 'quitStartedAt' | 'quitMilestonesEnabled' | 'quitMilestones'
  >,
  existing: Pick<
    Habit,
    'section' | 'quitStartedAt' | 'quitMilestonesEnabled' | 'quitMilestones'
  > | null | undefined,
  nowIso: string,
): {
  section: HabitSection;
  quitStartedAt: string | null;
  quitMilestonesEnabled: boolean | undefined;
  quitMilestones: string[] | undefined;
} {
  if (values.type !== 'quit') {
    return {
      section: values.section,
      quitStartedAt: null,
      quitMilestonesEnabled: undefined,
      quitMilestones: undefined,
    };
  }
  return {
    section: existing ? existing.section : values.section || 'other',
    quitStartedAt: values.quitStartedAt || existing?.quitStartedAt || nowIso,
    quitMilestonesEnabled:
      values.quitMilestonesEnabled ?? existing?.quitMilestonesEnabled ?? true,
    quitMilestones: values.quitMilestones ?? existing?.quitMilestones,
  };
}

/**
 * Find any existing non-deleted journal habit (including archived).
 * Prefers an active journal habit if legacy data contains more than one.
 */
export function findExistingJournalHabit(
  habits: readonly Habit[],
  excludeId?: string,
): Habit | undefined {
  let archivedMatch: Habit | undefined;
  for (const h of habits) {
    if (h.deletedAt || h.type !== 'journal') continue;
    if (excludeId && h.id === excludeId) continue;
    if (!h.archived) return h;
    if (!archivedMatch) archivedMatch = h;
  }
  return archivedMatch;
}

const HEALTH_CONNECT_PRESET_KEYS = new Set<string>([
  '__preset__:exercise',
  '__preset__:run',
  '__preset__:cardio',
  '__preset__:lift_weights',
  '__preset__:yoga',
  '__preset__:stretch',
  '__preset__:sleep',
  '__preset__:steps',
  '__preset__:walk',
  '__preset__:distance',
  '__preset__:calories_burned',
]);

const HEALTH_CONNECT_UNITS = new Set<string>([
  'bước',
  'buoc',
  'step',
  'steps',
  'km',
  'kcal',
  'cal',
  'calo',
  'calorie',
  'calories',
]);

const HEALTH_CONNECT_KEYWORD_RE =
  /\b(exercise|workout|gym|run|running|jog|jogging|cardio|weightlifting|strength|yoga|stretch|stretching|walk|walking|steps|distance|calorie|calories|kcal|sleep|sleeping|swim|swimming|cycle|cycling|bike|biking|hike|hiking|badminton|tennis|football|soccer|basketball|pilates|hiit|plank|sport|sports|coros|hevy|the duc|the thao|tap gym|tap ta|nang ta|chay bo|di bo|buoc chan|so buoc|quang duong|calo|giac ngu|boi loi|dap xe|cau long|bong da|bong ro|nhay day|gian co)\b/;

function foldAsciiText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Determine whether the "Auto (Health Connect)" row should be visible in the Habit Form:
 * 1. Always show if an auto-source is already linked (`healthAutoSource !== 'none'`), so the user can view or turn it off.
 * 2. Require Health Connect to be connected (`healthConnectConnected`), positive goal, and `count` or `timer` tracking type.
 * 3. Require either an activity unit (`steps`, `km`, `kcal`, ...) or a fitness / activity / sleep habit name.
 */
export function shouldShowHealthConnectAutoRow({
  type,
  goalType,
  name,
  unit,
  healthAutoSource,
  healthConnectConnected,
}: {
  type: HabitType;
  goalType: HabitGoalType;
  name: string;
  unit: string;
  healthAutoSource: HealthConnectAutoSource;
  healthConnectConnected: boolean;
}): boolean {
  if (type !== 'count' && type !== 'timer') return false;
  if (healthAutoSource && healthAutoSource !== 'none') return true;
  if (!healthConnectConnected) return false;
  if (goalType === 'negative') return false;

  const cleanUnit = unit.trim().toLowerCase();
  const foldedUnit = foldAsciiText(cleanUnit);
  if (HEALTH_CONNECT_UNITS.has(cleanUnit) || HEALTH_CONNECT_UNITS.has(foldedUnit)) {
    return true;
  }

  const canonical = canonicalHabitNameKey(name);
  if (!canonical) return false;
  if (HEALTH_CONNECT_PRESET_KEYS.has(canonical)) {
    return true;
  }
  if (canonical.startsWith('__preset__:')) {
    // Matched a known non-fitness preset (e.g. Study, Read, Drink Water, Sleep Early, Wake Up Early, Meditate, Chores)
    return false;
  }

  const foldedName = foldAsciiText(name);
  if (
    foldedName === 'ngu' ||
    foldedName === 'boi' ||
    foldedName === 'chay'
  ) {
    return true;
  }
  return HEALTH_CONNECT_KEYWORD_RE.test(foldedName);
}
