import { normalizeHabitGoalType } from '../date';
import type { Habit } from '../../types/habit';
import type { DeltaSentiment, GoodnessDirection, TrackingStatGroup } from './types';

export function isTimesLikeUnit(unit?: string | null): boolean {
  const lower = (unit || '').trim().toLowerCase();
  return lower === '' || lower === 'lần' || lower === 'lan' || lower === 'time' || lower === 'times';
}

/**
 * Map a habit's tracking configuration to one of the 4 statistics groups:
 * 1. binary: journal habits & positive daily count habits with target 1 time/day or no unit
 * 2. cumulative: timer habits & numeric count habits
 * 3. average: mood (0..100) & weight (kg)
 * 4. quit: abstinence / reset-based habits
 */
export function classifyHabitStatGroup(
  habit: Pick<Habit, 'type' | 'target' | 'unit' | 'goalType' | 'goalPeriod'>,
): TrackingStatGroup {
  if (habit.type === 'quit') return 'quit';
  if (habit.type === 'mood' || habit.type === 'weight') return 'average';
  if (habit.type === 'journal') return 'binary';
  if (habit.type === 'count') {
    const goalType = normalizeHabitGoalType(habit.goalType);
    const period = habit.goalPeriod || 'day';
    const hasNoUnit = !(habit.unit || '').trim();
    const isOneTimePerDay = habit.target <= 1 && period === 'day' && isTimesLikeUnit(habit.unit);
    if (goalType === 'positive' && (hasNoUnit || isOneTimePerDay)) {
      return 'binary';
    }
    return 'cumulative';
  }
  return 'cumulative';
}

/**
 * Determine goodness direction for period-over-period delta coloring:
 * - positive goals & mood: higher is better
 * - negative goals & quit resets: lower is better
 * - weight (and unconfigured / task): neutral (never green/red)
 */
export function getHabitGoodness(
  habit: Pick<Habit, 'type' | 'goalType'>,
): GoodnessDirection {
  if (habit.type === 'weight' || habit.type === 'task') return 'neutral';
  if (habit.type === 'mood') return 'higher';
  if (habit.type === 'quit') return 'lower';
  return normalizeHabitGoalType(habit.goalType) === 'negative' ? 'lower' : 'higher';
}

export function evaluateDeltaSentiment(
  delta: number,
  goodness: GoodnessDirection,
): DeltaSentiment {
  if (goodness === 'neutral' || Math.abs(delta) < 1e-6) {
    return 'neutral';
  }
  if (goodness === 'higher') {
    return delta > 0 ? 'positive' : 'negative';
  }
  return delta < 0 ? 'positive' : 'negative';
}
