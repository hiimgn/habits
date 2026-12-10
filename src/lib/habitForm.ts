import type { Lang } from '@/lib/i18n';
import type { Habit, HabitDraft, HabitSection } from '@/types/habit';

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
