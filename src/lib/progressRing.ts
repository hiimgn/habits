import { formatGoalPillNumber, normalizeHabitGoalType } from '@/lib/date';
import type { Lang } from '@/lib/i18n';
import type { Habit, HabitGoalType, HabitType } from '@/types/habit';

export type ProgressRingMode = 'segments' | 'solid';
export type ProgressRingColor = 'primary' | 'over' | 'warning' | 'destructive';
export type ProgressRingDirection = 'cw' | 'ccw';

export interface ProgressRingLayer {
  /** Normalized start position along the ring in [0, 1] (0 = 12 o'clock). */
  from: number;
  /** Normalized end position along the ring in [0, 1] (to >= from). */
  to: number;
  color: ProgressRingColor;
  direction: ProgressRingDirection;
}

export interface ProgressRingState {
  visible: boolean;
  mode: ProgressRingMode;
  segments: number;
  layers: ProgressRingLayer[];
  /** Cycle number for positive habits (0 when 0 logged, 1 for <=100%, 2 for 101-200%, ...). */
  cycle: number;
  /** Exceeded amount for negative habits (0 when within limit). */
  overAmount: number;
  /** '×2', '×3'... for positive cycles >= 2; '+1', '+2'... for negative overage; '' otherwise. */
  badgeLabel: string;
  /** Semantic color token for badgeLabel. */
  badgeTone: ProgressRingColor | null;
  /** Neutral background fill ratio in [0, 1] for the hero progress square. */
  fillRatio: number;
  /** Remaining allowance ratio in [0, 1] for negative habits (0 for positive). */
  remainingRatio: number;
  /** Whether the goal is satisfied for the given period value. */
  satisfied: boolean;
}

export interface ProgressRingHabitInput {
  type: HabitType;
  goalType?: HabitGoalType | string;
  target: number;
  unit?: string;
}

export interface ProgressRingOptions {
  /** Whether the evaluated date is valid for drawing progress (default true). */
  isValidDate?: boolean;
  /** Language used when formatting fractional '+N' overage badges (default 'vi'). */
  lang?: Lang;
}

const EPS = 1e-6;

/**
 * Determine whether a habit renders segmented dashes (count with integer target 1..12)
 * or a solid continuous ring (all other cases: target > 12, timer, journal, decimals).
 */
export function resolveProgressRingGeometry(
  habit: Pick<Habit, 'type' | 'target'>,
): { mode: ProgressRingMode; segments: number } {
  if (
    habit.type === 'count' &&
    Number.isInteger(habit.target) &&
    habit.target >= 1 &&
    habit.target <= 12
  ) {
    return { mode: 'segments', segments: habit.target };
  }
  return { mode: 'solid', segments: 1 };
}

/**
 * Unified pure progress ring state calculator shared across all 4 UI places:
 * (1) HabitCard quick-action ring, (2) HabitDetailSheet calendar cells,
 * (3) Hero square border, and (4) Hero square neutral fill.
 */
export function getProgressRingState(
  habit: ProgressRingHabitInput,
  periodValue: number,
  options: ProgressRingOptions = {},
): ProgressRingState {
  const { isValidDate = true, lang = 'vi' } = options;
  const { mode, segments } = resolveProgressRingGeometry(habit);
  const goalType = normalizeHabitGoalType(habit.goalType);
  const rawTarget = Number.isFinite(habit.target) ? Math.max(0, habit.target) : 0;
  const safeVal = Number.isFinite(periodValue) ? Math.max(0, periodValue) : 0;

  if (!isValidDate) {
    return {
      visible: false,
      mode,
      segments,
      layers: [],
      cycle: 0,
      overAmount: 0,
      badgeLabel: '',
      badgeTone: null,
      fillRatio: 0,
      remainingRatio: 0,
      satisfied: false,
    };
  }

  if (goalType === 'negative') {
    const limit = rawTarget;
    const denom = limit > 0 ? limit : 1;
    const remaining = Math.max(0, limit - safeVal);
    const overAmount = Math.max(0, safeVal - limit);

    if (overAmount > EPS) {
      const overRatio = Math.min(1, overAmount / denom);
      const roundedOver = Math.round(overAmount * 100) / 100;
      const formattedOver = Number.isInteger(roundedOver)
        ? String(roundedOver)
        : formatGoalPillNumber(roundedOver, lang);
      return {
        visible: true,
        mode,
        segments,
        layers: [
          {
            from: 1 - overRatio,
            to: 1,
            color: 'destructive',
            direction: 'ccw',
          },
        ],
        cycle: 0,
        overAmount: roundedOver,
        badgeLabel: `+${formattedOver}`,
        badgeTone: 'destructive',
        fillRatio: 0,
        remainingRatio: 0,
        satisfied: false,
      };
    }

    if (remaining <= EPS) {
      return {
        visible: true,
        mode,
        segments,
        layers: [],
        cycle: 0,
        overAmount: 0,
        badgeLabel: '',
        badgeTone: null,
        fillRatio: 0,
        remainingRatio: 0,
        satisfied: true,
      };
    }

    const remainingRatio = Math.min(1, remaining / denom);
    const isLastTurnWarning = limit >= 2 - EPS && remaining <= 1 + EPS;
    return {
      visible: true,
      mode,
      segments,
      layers: [
        {
          from: 0,
          to: remainingRatio,
          color: isLastTurnWarning ? 'warning' : 'primary',
          direction: 'cw',
        },
      ],
      cycle: 0,
      overAmount: 0,
      badgeLabel: '',
      badgeTone: null,
      fillRatio: remainingRatio,
      remainingRatio,
      satisfied: true,
    };
  }

  // Positive goal direction (at least target)
  const denom = rawTarget > 0 ? rawTarget : 1;
  const rawRatio = safeVal / denom;
  const satisfied = safeVal >= denom - EPS;

  if (safeVal <= EPS) {
    return {
      visible: true,
      mode,
      segments,
      layers: [],
      cycle: 0,
      overAmount: 0,
      badgeLabel: '',
      badgeTone: null,
      fillRatio: 0,
      remainingRatio: 0,
      satisfied: false,
    };
  }

  if (rawRatio <= 1 + EPS) {
    const r1 = Math.min(1, rawRatio);
    return {
      visible: true,
      mode,
      segments,
      layers: [{ from: 0, to: r1, color: 'primary', direction: 'cw' }],
      cycle: 1,
      overAmount: 0,
      badgeLabel: '',
      badgeTone: null,
      fillRatio: r1,
      remainingRatio: 0,
      satisfied,
    };
  }

  if (rawRatio <= 2 + EPS) {
    const r2 = Math.min(1, Math.max(0, rawRatio - 1));
    return {
      visible: true,
      mode,
      segments,
      layers: [
        { from: 0, to: 1, color: 'primary', direction: 'cw' },
        { from: 0, to: r2, color: 'over', direction: 'cw' },
      ],
      cycle: 2,
      overAmount: 0,
      badgeLabel: '×2',
      badgeTone: 'over',
      fillRatio: 1,
      remainingRatio: 0,
      satisfied: true,
    };
  }

  if (rawRatio <= 3 + EPS) {
    const r3 = Math.min(1, Math.max(0, rawRatio - 2));
    return {
      visible: true,
      mode,
      segments,
      layers: [
        { from: 0, to: 1, color: 'over', direction: 'cw' },
        { from: 0, to: r3, color: 'warning', direction: 'cw' },
      ],
      cycle: 3,
      overAmount: 0,
      badgeLabel: '×3',
      badgeTone: 'warning',
      fillRatio: 1,
      remainingRatio: 0,
      satisfied: true,
    };
  }

  const cycle = Math.max(4, Math.ceil(rawRatio - EPS));
  return {
    visible: true,
    mode,
    segments,
    layers: [{ from: 0, to: 1, color: 'warning', direction: 'cw' }],
    cycle,
    overAmount: 0,
    badgeLabel: `×${cycle}`,
    badgeTone: 'warning',
    fillRatio: 1,
    remainingRatio: 0,
    satisfied: true,
  };
}
