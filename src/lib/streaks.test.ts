import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateHabitStreakAsOf,
  calculateHabitStreaks,
  getHabitStreakRuns,
} from './date';
import type { Habit } from '../types/habit';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h-ex',
    name: 'Tập thể dục',
    type: 'count',
    section: 'daily',
    target: 1,
    unit: 'lần',
    weeklyDays: [0, 1, 2, 3, 4, 5, 6],
    dayScheduleMode: 'everyDay',
    goalType: 'positive',
    goalPeriod: 'day',
    stepAmount: 1,
    listId: 'default',
    quitStartedAt: null,
    sortOrder: 0,
    archived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

test('everyDay habit breaks streak immediately when yesterday (Mon) was missed', () => {
  const habit = makeHabit({ dayScheduleMode: 'everyDay' });
  // Sat Dec 12 & Sun Dec 13 completed; Mon Dec 14 missed; today is Tue Dec 15
  const totals = new Map<string, number>([
    ['2026-12-12', 1],
    ['2026-12-13', 1],
  ]);

  const beforeToday = calculateHabitStreaks(habit, totals, '2026-12-15', Date.now());
  assert.deepEqual(beforeToday, { currentStreak: 0, bestStreak: 2 });

  // Completing Tue Dec 15 starts a fresh streak of 1, NOT 3
  totals.set('2026-12-15', 1);
  const afterToday = calculateHabitStreaks(habit, totals, '2026-12-15', Date.now());
  assert.deepEqual(afterToday, { currentStreak: 1, bestStreak: 2 });
});

test('daysPerWeek=6 allows 1 rest day per week and breaks on the 2nd missed day in the same week', () => {
  const habit = makeHabit({ dayScheduleMode: 'daysPerWeek', daysPerWeek: 6 });
  // Last week (Dec 7..Dec 13): completed 6 days (rested Wed Dec 9 -> allowed 1 rest)
  // Actually let's log Sat Dec 12 & Sun Dec 13, skip Mon Dec 14 (1st rest of new week)
  const totals = new Map<string, number>([
    ['2026-12-12', 1],
    ['2026-12-13', 1],
  ]);

  // On Tue Dec 15, Mon Dec 14 used the 1 allowed rest day -> streak stays 2; logging Tue -> 3
  assert.equal(
    calculateHabitStreakAsOf(habit, totals, '2026-12-15', '2026-12-15', Date.now()),
    2,
  );
  totals.set('2026-12-15', 1);
  assert.equal(
    calculateHabitStreakAsOf(habit, totals, '2026-12-15', '2026-12-15', Date.now()),
    3,
  );

  // If Wed Dec 16 is ALSO missed (2nd rest day in the same week), by Thu Dec 17 the bridge over Mon Dec 14 breaks (streak drops from 3 to 1: only Tue Dec 15)
  assert.equal(
    calculateHabitStreakAsOf(habit, totals, '2026-12-17', '2026-12-17', Date.now()),
    1,
  );

  // And if Thu Dec 17 is also missed, by Fri Dec 18 streak is 0
  assert.equal(
    calculateHabitStreakAsOf(habit, totals, '2026-12-18', '2026-12-18', Date.now()),
    0,
  );
});

test('weekly period goal (6 times/week) counts consecutive weeks and keeps prior streak while current week is in progress', () => {
  const habit = makeHabit({
    goalPeriod: 'week',
    target: 6,
    createdAt: '2026-11-30T00:00:00.000Z',
  });
  // Week Nov 30..Dec 6: 6/6; Week Dec 7..Dec 13: 6/6; Current week Dec 14..Dec 20: 1/6 on Tue Dec 15
  const totals = new Map<string, number>([
    ['2026-11-30', 1],
    ['2026-12-01', 1],
    ['2026-12-02', 1],
    ['2026-12-03', 1],
    ['2026-12-04', 1],
    ['2026-12-05', 1],
    ['2026-12-07', 1],
    ['2026-12-08', 1],
    ['2026-12-09', 1],
    ['2026-12-10', 1],
    ['2026-12-11', 1],
    ['2026-12-12', 1],
    ['2026-12-15', 1],
  ]);

  // Ongoing week (1/6) preserves the 2-week streak
  assert.deepEqual(calculateHabitStreaks(habit, totals, '2026-12-15', Date.now()), {
    currentStreak: 2,
    bestStreak: 2,
  });

  // Completing 6/6 in the current week increments streak to 3 weeks (not +7 days)
  totals.set('2026-12-16', 5);
  assert.deepEqual(calculateHabitStreaks(habit, totals, '2026-12-16', Date.now()), {
    currentStreak: 3,
    bestStreak: 3,
  });

  const runs = getHabitStreakRuns(habit, totals, '2026-12-16');
  assert.equal(runs.length, 1);
  assert.equal(runs[0].length, 3);
  assert.equal(runs[0].isCurrent, true);
});
