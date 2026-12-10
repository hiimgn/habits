import assert from 'node:assert/strict';
import test from 'node:test';
import { getEffectiveDateKey, getHabitSegmentCount, getHabitStartDateKey } from './date';
import { getProgressRingState } from './progressRing';
import type { Habit } from '@/types/habit';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: overrides.id ?? 'h-1',
    name: overrides.name ?? 'Test Habit',
    type: 'count',
    section: 'daily',
    target: 6,
    unit: 'ly',
    weeklyDays: [0, 1, 2, 3, 4, 5, 6],
    goalType: 'positive',
    goalPeriod: 'day',
    quitStartedAt: null,
    sortOrder: 0,
    archived: false,
    createdAt: '2026-12-05T08:00:00.000Z',
    updatedAt: '2026-12-05T08:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

test('positive habit mode & segments: count 1..12 dashed vs >12, timer, journal, and decimal solid', () => {
  assert.equal(getHabitSegmentCount(makeHabit({ type: 'count', target: 6 })), 6);
  assert.equal(getHabitSegmentCount(makeHabit({ type: 'count', target: 12 })), 12);
  assert.equal(getHabitSegmentCount(makeHabit({ type: 'count', target: 13 })), 1);
  assert.equal(getHabitSegmentCount(makeHabit({ type: 'count', target: 90 })), 1);
  assert.equal(getHabitSegmentCount(makeHabit({ type: 'count', target: 1.5 })), 1);
  assert.equal(getHabitSegmentCount(makeHabit({ type: 'timer', target: 90, unit: 'phút' })), 1);
  assert.equal(getHabitSegmentCount(makeHabit({ type: 'timer', target: 6, unit: 'phút' })), 1);
  assert.equal(getHabitSegmentCount(makeHabit({ type: 'journal', target: 5, unit: 'lần' })), 1);

  const solid90 = getProgressRingState({ type: 'count', goalType: 'positive', target: 90 }, 45);
  assert.equal(solid90.mode, 'solid');
  assert.equal(solid90.segments, 1);

  const solid13 = getProgressRingState({ type: 'count', goalType: 'positive', target: 13 }, 13);
  assert.equal(solid13.mode, 'solid');
  assert.equal(solid13.segments, 1);

  const timer90 = getProgressRingState({ type: 'timer', goalType: 'positive', target: 90 }, 45);
  assert.equal(timer90.mode, 'solid');
  assert.equal(timer90.segments, 1);
});

test('positive habit progress across 0, half, 100%, 101%, 200%, 201%, 450% and odd/decimal values', () => {
  const drink6 = { type: 'count' as const, goalType: 'positive' as const, target: 6 };

  // 0
  const s0 = getProgressRingState(drink6, 0);
  assert.equal(s0.mode, 'segments');
  assert.equal(s0.segments, 6);
  assert.equal(s0.cycle, 0);
  assert.deepEqual(s0.layers, []);
  assert.equal(s0.badgeLabel, '');
  assert.equal(s0.fillRatio, 0);
  assert.equal(s0.satisfied, false);

  // Half (3 / 6)
  const sHalf = getProgressRingState(drink6, 3);
  assert.equal(sHalf.cycle, 1);
  assert.deepEqual(sHalf.layers, [{ from: 0, to: 0.5, color: 'primary', direction: 'cw' }]);
  assert.equal(sHalf.badgeLabel, '');
  assert.equal(sHalf.fillRatio, 0.5);
  assert.equal(sHalf.satisfied, false);

  // Odd fractional value (2.5 / 6)
  const sOdd = getProgressRingState(drink6, 2.5);
  assert.equal(sOdd.cycle, 1);
  assert.ok(Math.abs(sOdd.layers[0].to - 2.5 / 6) < 1e-6);
  assert.equal(sOdd.badgeLabel, '');

  // Full 100% (6 / 6)
  const s100 = getProgressRingState(drink6, 6);
  assert.equal(s100.cycle, 1);
  assert.deepEqual(s100.layers, [{ from: 0, to: 1, color: 'primary', direction: 'cw' }]);
  assert.equal(s100.badgeLabel, '');
  assert.equal(s100.fillRatio, 1);
  assert.equal(s100.satisfied, true);

  // 7 / 6 (~116.7%) -> 1 dashed segment blue + ×2
  const s7 = getProgressRingState(drink6, 7);
  assert.equal(s7.cycle, 2);
  assert.equal(s7.badgeLabel, '×2');
  assert.equal(s7.badgeTone, 'over');
  assert.equal(s7.fillRatio, 1);
  assert.equal(s7.layers.length, 2);
  assert.deepEqual(s7.layers[0], { from: 0, to: 1, color: 'primary', direction: 'cw' });
  assert.equal(s7.layers[1].color, 'over');
  assert.ok(Math.abs(s7.layers[1].to - 1 / 6) < 1e-6);

  // Solid 101% (101 / 100)
  const s101 = getProgressRingState({ type: 'count', goalType: 'positive', target: 100 }, 101);
  assert.equal(s101.mode, 'solid');
  assert.equal(s101.cycle, 2);
  assert.equal(s101.badgeLabel, '×2');
  assert.equal(s101.layers[1].color, 'over');
  assert.ok(Math.abs(s101.layers[1].to - 0.01) < 1e-6);

  // 200% (12 / 6) -> full blue + ×2
  const s200 = getProgressRingState(drink6, 12);
  assert.equal(s200.cycle, 2);
  assert.equal(s200.badgeLabel, '×2');
  assert.deepEqual(s200.layers, [
    { from: 0, to: 1, color: 'primary', direction: 'cw' },
    { from: 0, to: 1, color: 'over', direction: 'cw' },
  ]);

  // 201%+ (13 / 6 and 201 / 100) -> warning layer + ×3
  const s13 = getProgressRingState(drink6, 13);
  assert.equal(s13.cycle, 3);
  assert.equal(s13.badgeLabel, '×3');
  assert.equal(s13.badgeTone, 'warning');
  assert.equal(s13.layers[0].color, 'over');
  assert.equal(s13.layers[1].color, 'warning');
  assert.ok(Math.abs(s13.layers[1].to - 1 / 6) < 1e-6);

  const s201 = getProgressRingState({ type: 'count', goalType: 'positive', target: 100 }, 201);
  assert.equal(s201.cycle, 3);
  assert.equal(s201.badgeLabel, '×3');
  assert.equal(s201.layers[1].color, 'warning');
  assert.ok(Math.abs(s201.layers[1].to - 0.01) < 1e-6);

  // 450% (450 / 100) -> cycle 5 (×5), warning color, neutral box fill stays 1
  const s450 = getProgressRingState({ type: 'count', goalType: 'positive', target: 100 }, 450);
  assert.equal(s450.cycle, 5);
  assert.equal(s450.badgeLabel, '×5');
  assert.equal(s450.badgeTone, 'warning');
  assert.deepEqual(s450.layers, [{ from: 0, to: 1, color: 'warning', direction: 'cw' }]);
  assert.equal(s450.fillRatio, 1);
});

test('negative (Hạn chế) habit countdown, last-turn warning, exact limit, overage +N, and undo restoration', () => {
  const limit5 = { type: 'count' as const, goalType: 'negative' as const, target: 5 };

  // Unused (0 / 5) -> full primary ring, fillRatio 1
  const n0 = getProgressRingState(limit5, 0);
  assert.equal(n0.mode, 'segments');
  assert.equal(n0.segments, 5);
  assert.deepEqual(n0.layers, [{ from: 0, to: 1, color: 'primary', direction: 'cw' }]);
  assert.equal(n0.fillRatio, 1);
  assert.equal(n0.badgeLabel, '');
  assert.equal(n0.satisfied, true);

  // Used 1 of 5 -> 4/5 remaining (segment 5 left of 12 o'clock disappeared)
  const n1 = getProgressRingState(limit5, 1);
  assert.deepEqual(n1.layers, [{ from: 0, to: 0.8, color: 'primary', direction: 'cw' }]);
  assert.equal(n1.fillRatio, 0.8);
  assert.equal(n1.satisfied, true);

  // Last turn remaining (used 4 of 5) -> --warning
  const n4 = getProgressRingState(limit5, 4);
  assert.equal(n4.layers.length, 1);
  assert.equal(n4.layers[0].color, 'warning');
  assert.ok(Math.abs(n4.layers[0].to - 0.2) < 1e-6);
  assert.ok(Math.abs(n4.fillRatio - 0.2) < 1e-6);
  assert.equal(n4.satisfied, true);

  // Target = 1 at start (used 0) -> MUST NOT use warning
  const limit1 = { type: 'count' as const, goalType: 'negative' as const, target: 1 };
  const n1Start = getProgressRingState(limit1, 0);
  assert.deepEqual(n1Start.layers, [{ from: 0, to: 1, color: 'primary', direction: 'cw' }]);

  // Exactly at limit (5 / 5) -> empty ring & empty fill, still satisfied
  const n5 = getProgressRingState(limit5, 5);
  assert.deepEqual(n5.layers, []);
  assert.equal(n5.fillRatio, 0);
  assert.equal(n5.badgeLabel, '');
  assert.equal(n5.satisfied, true);

  // Over limit by 1 (6 / 5) -> red ccw segment + "+1", neutral fill stays empty
  const n6 = getProgressRingState(limit5, 6);
  assert.equal(n6.layers.length, 1);
  assert.equal(n6.layers[0].color, 'destructive');
  assert.equal(n6.layers[0].direction, 'ccw');
  assert.equal(n6.layers[0].to, 1);
  assert.ok(Math.abs(n6.layers[0].from - 0.8) < 1e-6);
  assert.equal(n6.badgeLabel, '+1');
  assert.equal(n6.badgeTone, 'destructive');
  assert.equal(n6.fillRatio, 0);
  assert.equal(n6.satisfied, false);

  // Exceeding by more than target (12 / 5 -> over 7) -> full red ring + "+7"
  const n12 = getProgressRingState(limit5, 12);
  assert.deepEqual(n12.layers, [{ from: 0, to: 1, color: 'destructive', direction: 'ccw' }]);
  assert.equal(n12.badgeLabel, '+7');
  assert.equal(n12.fillRatio, 0);
  assert.equal(n12.satisfied, false);

  // Undo (6 -> 5 -> 4 -> 1 -> 0) restores exact prior state
  assert.deepEqual(getProgressRingState(limit5, 5), n5);
  assert.deepEqual(getProgressRingState(limit5, 4), n4);
  assert.deepEqual(getProgressRingState(limit5, 1), n1);
  assert.deepEqual(getProgressRingState(limit5, 0), n0);
});

test('calendar date validity rules: negative unlogged days full from start..today, future & pre-start hidden', () => {
  const negHabit = makeHabit({
    type: 'count',
    goalType: 'negative',
    target: 5,
    createdAt: '2026-12-05T08:00:00.000Z',
  });
  const startKey = getHabitStartDateKey(negHabit, 0);
  assert.equal(startKey, '2026-12-05');

  // Effective today with rolloverHour = 4 at 2026-12-09 02:30 -> still 2026-12-08
  const todayKey = getEffectiveDateKey(new Date(2026, 11, 9, 2, 30, 0), 4);
  assert.equal(todayKey, '2026-12-08');

  const evalCalendarCell = (dateKey: string, loggedVal: number) => {
    const isValid = dateKey <= todayKey && dateKey >= startKey;
    return getProgressRingState(negHabit, loggedVal, { isValidDate: isValid });
  };

  // Before start date (2026-12-04): hidden
  const preStart = evalCalendarCell('2026-12-04', 0);
  assert.equal(preStart.visible, false);
  assert.deepEqual(preStart.layers, []);

  // Unlogged day within [startKey..todayKey] (2026-12-06): full ring
  const unloggedValid = evalCalendarCell('2026-12-06', 0);
  assert.equal(unloggedValid.visible, true);
  assert.deepEqual(unloggedValid.layers, [{ from: 0, to: 1, color: 'primary', direction: 'cw' }]);

  // Effective today (2026-12-08) with 1 used: 4/5 remaining
  const todayUsed1 = evalCalendarCell('2026-12-08', 1);
  assert.equal(todayUsed1.visible, true);
  assert.deepEqual(todayUsed1.layers, [{ from: 0, to: 0.8, color: 'primary', direction: 'cw' }]);

  // Future date relative to effective today (2026-12-09): hidden
  const futureCell = evalCalendarCell('2026-12-09', 0);
  assert.equal(futureCell.visible, false);
  assert.deepEqual(futureCell.layers, []);
});
