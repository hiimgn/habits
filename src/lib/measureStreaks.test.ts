import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateHabitStreakAsOf,
  calculateHabitStreaks,
  getHabitStreakRuns,
} from './date';
import type { Habit, HabitEntry, HabitGoalPeriod, HabitType } from '../types/habit';

function makeMeasureHabit(
  type: Extract<HabitType, 'weight' | 'mood'>,
  goalPeriod: HabitGoalPeriod = 'day',
  customPeriodDays?: number,
): Habit {
  return {
    id: `h-${type}`,
    name: type === 'weight' ? 'Cân nặng' : 'Tâm trạng',
    type,
    section: 'other',
    target: type === 'mood' ? 100 : 0,
    unit: type === 'weight' ? 'kg' : '',
    weeklyDays: [0, 1, 2, 3, 4, 5, 6],
    goalPeriod,
    customPeriodDays,
    quitStartedAt: null,
    sortOrder: 0,
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: null,
  };
}

function makeMeasureEntry(
  id: string,
  habitId: string,
  dateKey: string,
  value: number,
  deletedAt: string | null = null,
): HabitEntry {
  const iso = `${dateKey}T08:00:00.000Z`;
  return {
    id,
    habitId,
    dateKey,
    kind: 'measure',
    value,
    note: '',
    occurredAt: iso,
    timestamp: iso,
    hasTime: true,
    updatedAt: iso,
    deletedAt,
  };
}

test('daily streak preserves prior streak when today is not yet logged and ignores soft-deleted entries', () => {
  const habit = makeMeasureHabit('weight', 'day');
  const todayKey = '2026-12-10';
  const entries: HabitEntry[] = [
    makeMeasureEntry('e1', habit.id, '2026-12-07', 65.2),
    makeMeasureEntry('e2', habit.id, '2026-12-08', 65.0),
    makeMeasureEntry('e3', habit.id, '2026-12-09', 64.9),
    makeMeasureEntry('e4-del', habit.id, '2026-12-10', 64.5, '2026-12-10T09:00:00.000Z'),
  ];

  // Dec 7, 8, 9 completed; Dec 10 incomplete -> live streak stays 3 (not 0, not 4)
  const streaks = calculateHabitStreaks(habit, new Map(), todayKey, Date.now(), undefined, entries);
  assert.deepEqual(streaks, { currentStreak: 3, bestStreak: 3 });

  // Adding a Dec 10 record increments current & best to 4
  const withToday = [...entries, makeMeasureEntry('e4', habit.id, '2026-12-10', 64.8)];
  const afterToday = calculateHabitStreaks(habit, new Map(), todayKey, Date.now(), undefined, withToday);
  assert.deepEqual(afterToday, { currentStreak: 4, bestStreak: 4 });

  // Multiple entries on the same day still count as 1 day
  const multiSameDay = [...withToday, makeMeasureEntry('e4b', habit.id, '2026-12-10', 64.7)];
  assert.equal(
    calculateHabitStreaks(habit, new Map(), todayKey, Date.now(), undefined, multiSameDay).currentStreak,
    4,
  );
});

test('missing previous period resets currentStreak while preserving bestStreak across Weight and Mood', () => {
  for (const type of ['weight', 'mood'] as const) {
    const habit = makeMeasureHabit(type, 'day');
    const todayKey = '2026-12-10';
    const entries: HabitEntry[] = [
      // Historical 4-day run: Dec 3..6
      makeMeasureEntry('a1', habit.id, '2026-12-03', type === 'mood' ? 50 : 65.1),
      makeMeasureEntry('a2', habit.id, '2026-12-04', type === 'mood' ? 70 : 65.2),
      makeMeasureEntry('a3', habit.id, '2026-12-05', type === 'mood' ? 75 : 65.0),
      makeMeasureEntry('a4', habit.id, '2026-12-06', type === 'mood' ? 90 : 64.9),
      // Missed Dec 7, 8, 9, 10
    ];

    const s1 = calculateHabitStreaks(habit, new Map(), todayKey, Date.now(), undefined, entries);
    assert.deepEqual(s1, { currentStreak: 0, bestStreak: 4 });

    // Logging Dec 10 starts new current streak = 1 while best stays 4
    const s2 = calculateHabitStreaks(
      habit,
      new Map(),
      todayKey,
      Date.now(),
      undefined,
      [...entries, makeMeasureEntry('b1', habit.id, '2026-12-10', type === 'mood' ? 72 : 64.8)],
    );
    assert.deepEqual(s2, { currentStreak: 1, bestStreak: 4 });

    const runs = getHabitStreakRuns(habit, new Map(), todayKey, undefined, entries);
    assert.equal(runs.length, 1);
    assert.equal(runs[0].length, 4);
    assert.equal(runs[0].isCurrent, false);
  }
});

test('weekly streak respects Mon-Sun boundaries and incomplete current week', () => {
  const habit = makeMeasureHabit('weight', 'week');
  // 2026-12-10 is Thu (week: Dec 7 Mon - Dec 13 Sun)
  // Prev week: Nov 30 Mon - Dec 6 Sun
  // 2 weeks ago: Nov 23 Mon - Nov 29 Sun
  const todayKey = '2026-12-10';
  const entries: HabitEntry[] = [
    makeMeasureEntry('w1', habit.id, '2026-11-29', 70.0), // Sun of 2 weeks ago
    makeMeasureEntry('w2a', habit.id, '2026-12-01', 69.5), // Tue of prev week
    makeMeasureEntry('w2b', habit.id, '2026-12-06', 69.2), // Sun of prev week
  ];

  // Current week not logged yet -> preserves 2-week streak!
  const beforeThisWeek = calculateHabitStreaks(
    habit,
    new Map(),
    todayKey,
    Date.now(),
    undefined,
    entries,
  );
  assert.deepEqual(beforeThisWeek, { currentStreak: 2, bestStreak: 2 });

  // Selecting Monday Dec 7 (inside ongoing week) preserves 2-week streak; Sunday Nov 29 gives 1; Nov 22 (missed) gives 0
  assert.equal(
    calculateHabitStreakAsOf(habit, new Map(), '2026-12-07', todayKey, Date.now(), undefined, entries),
    2,
  );
  assert.equal(
    calculateHabitStreakAsOf(habit, new Map(), '2026-11-29', todayKey, Date.now(), undefined, entries),
    1,
  );
  assert.equal(
    calculateHabitStreakAsOf(habit, new Map(), '2026-11-22', todayKey, Date.now(), undefined, entries),
    0,
  );

  // Adding Mon Dec 7 increments streak to 3
  const afterThisWeek = calculateHabitStreaks(
    habit,
    new Map(),
    todayKey,
    Date.now(),
    undefined,
    [...entries, makeMeasureEntry('w3', habit.id, '2026-12-07', 69.0)],
  );
  assert.deepEqual(afterThisWeek, { currentStreak: 3, bestStreak: 3 });
});

test('monthly, yearly, and custom period streaks calculate consecutive periods for both Mood and Weight', () => {
  // Monthly Mood
  const moodMonth = makeMeasureHabit('mood', 'month');
  const monthEntries = [
    makeMeasureEntry('m1', moodMonth.id, '2026-09-15', 70),
    makeMeasureEntry('m2', moodMonth.id, '2026-10-02', 90),
    makeMeasureEntry('m3', moodMonth.id, '2026-11-28', 50),
  ];
  assert.deepEqual(
    calculateHabitStreaks(moodMonth, new Map(), '2026-12-10', Date.now(), undefined, monthEntries),
    { currentStreak: 3, bestStreak: 3 },
  );

  // Yearly Weight
  const weightYear = makeMeasureHabit('weight', 'year');
  const yearEntries = [
    makeMeasureEntry('y1', weightYear.id, '2024-06-01', 72),
    makeMeasureEntry('y2', weightYear.id, '2025-12-31', 68),
  ];
  assert.deepEqual(
    calculateHabitStreaks(weightYear, new Map(), '2026-12-10', Date.now(), undefined, yearEntries),
    { currentStreak: 2, bestStreak: 2 },
  );

  // Custom every 3 days anchored at 2026-01-01:
  // buckets starting Dec 1: check specific anchor matching createdAt=2026-12-01
  const weightCustom: Habit = {
    ...makeMeasureHabit('weight', 'custom', 3),
    createdAt: '2026-12-01T00:00:00.000Z',
  };
  // Buckets: [Dec 1..3], [Dec 4..6], [Dec 7..9], [Dec 10..12]
  const customEntries = [
    makeMeasureEntry('c1', weightCustom.id, '2026-12-02', 65),
    makeMeasureEntry('c2', weightCustom.id, '2026-12-04', 64.8),
    makeMeasureEntry('c3', weightCustom.id, '2026-12-09', 64.5),
  ];
  assert.deepEqual(
    calculateHabitStreaks(weightCustom, new Map(), '2026-12-10', Date.now(), undefined, customEntries),
    { currentStreak: 3, bestStreak: 3 },
  );
});
