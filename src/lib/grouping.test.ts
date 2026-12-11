import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatDateKey,
  formatGoalPillNumber,
  getEffectiveDateKey,
  parseDateKey,
} from './date';
import {
  getDefaultTaskDueDateKey,
  getEffectiveGroupCollapsed,
  getGroupProgress,
  getOverdueTasks,
  getRestrictOnlyGroupProgress,
  groupHabitsByPeriod,
  isHabitCompletedInPeriod,
  isHabitNamePillDimmed,
  isRestrictOnlyGroup,
  resolveGroupCollapseOnCompletionChange,
  resolveGroupCollapseOnManualToggle,
  shouldAutoCollapseGroup,
  sortHabitsInGroup,
} from './grouping';
import { DelayedCompletionController } from './useDelayedCompletionMap';
import { SUGGESTION_SECTIONS, toHabitDraft } from './suggestions';
import { clampCustomPeriodDays, getTimerModeSummary } from './habitForm';
import type { Habit, HabitEntry } from '@/types/habit';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  const id = overrides.id ?? 'habit-1';
  return {
    id,
    name: overrides.name ?? id,
    type: 'count',
    section: 'daily',
    target: 1,
    unit: 'lần',
    weeklyDays: [0, 1, 2, 3, 4, 5, 6],
    goalType: 'positive',
    goalPeriod: 'day',
    quitStartedAt: null,
    sortOrder: 0,
    archived: false,
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

function makeEntry(overrides: Partial<HabitEntry> = {}): HabitEntry {
  return {
    id: overrides.id ?? 'entry-1',
    habitId: overrides.habitId ?? 'task-1',
    dateKey: overrides.dateKey ?? '2026-12-09',
    kind: 'progress',
    value: 1,
    note: '',
    occurredAt: '2026-12-09T10:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

test('groupHabitsByPeriod groups every period in strict order and hides empty groups', () => {
  const habits: Habit[] = [
    makeHabit({ id: 'quit-1', type: 'quit', section: 'other', goalPeriod: undefined }),
    makeHabit({ id: 'custom-1', type: 'timer', goalPeriod: 'custom', customPeriodDays: 3 }),
    makeHabit({ id: 'year-1', type: 'count', goalPeriod: 'year' }),
    makeHabit({ id: 'month-1', type: 'journal', goalPeriod: 'month' }),
    makeHabit({ id: 'week-1', type: 'count', goalType: 'negative', goalPeriod: 'week' }),
    makeHabit({ id: 'day-1', type: 'count', goalPeriod: 'day' }),
    makeHabit({ id: 'day-2', type: 'timer', goalPeriod: 'day' }),
  ];

  const grouped = groupHabitsByPeriod(habits);
  assert.deepEqual(
    grouped.map((g) => [g.key, g.habits.map((h) => h.id)]),
    [
      ['day', ['day-1', 'day-2']],
      ['week', ['week-1']],
      ['month', ['month-1']],
      ['year', ['year-1']],
      ['custom', ['custom-1']],
      ['other', ['quit-1']],
    ],
  );

  // Empty groups (month, year, custom, other) are omitted completely
  const onlyDayAndWeek = groupHabitsByPeriod([
    makeHabit({ id: 'w', goalPeriod: 'week' }),
    makeHabit({ id: 'd', goalPeriod: 'day' }),
  ]);
  assert.deepEqual(
    onlyDayAndWeek.map((g) => g.key),
    ['day', 'week'],
  );
});

test('groupHabitsByPeriod sends quit to other, periodless mood/weight/journal to day, and drops archived/deleted/tasks', () => {
  const habits: Habit[] = [
    makeHabit({ id: 'mood-no-period', type: 'mood', goalPeriod: undefined }),
    makeHabit({ id: 'weight-no-period', type: 'weight', goalPeriod: undefined }),
    makeHabit({ id: 'journal-no-period', type: 'journal', goalPeriod: undefined }),
    makeHabit({ id: 'weight-weekly', type: 'weight', goalPeriod: 'week' }),
    makeHabit({ id: 'quit-habit', type: 'quit', section: 'daily', goalPeriod: 'day' }),
    makeHabit({ id: 'archived-habit', type: 'count', goalPeriod: 'day', archived: true }),
    makeHabit({ id: 'deleted-habit', type: 'count', goalPeriod: 'week', deletedAt: '2026-12-08T00:00:00.000Z' }),
    makeHabit({ id: 'task-item', type: 'task', dueDateKey: '2026-12-08' }),
  ];

  const grouped = groupHabitsByPeriod(habits);
  assert.deepEqual(
    grouped.map((g) => [g.key, g.habits.map((h) => h.id)]),
    [
      ['day', ['mood-no-period', 'weight-no-period', 'journal-no-period']],
      ['week', ['weight-weekly']],
      ['other', ['quit-habit']],
    ],
  );
});

test('groupHabitsByPeriod moves habit when goalPeriod is updated', () => {
  const original = makeHabit({ id: 'study', type: 'timer', goalPeriod: 'day' });
  const initialGroups = groupHabitsByPeriod([original]);
  assert.deepEqual(initialGroups.map((g) => g.key), ['day']);

  const updated: Habit = { ...original, goalPeriod: 'month' };
  const nextGroups = groupHabitsByPeriod([updated]);
  assert.deepEqual(nextGroups.map((g) => g.key), ['month']);
});

test('groupHabitsByPeriod ignores habit.section for all non-quit types (legacy other section stays in period group)', () => {
  const habits: Habit[] = [
    makeHabit({ id: 'count-other-sec', type: 'count', section: 'other', goalPeriod: 'day' }),
    makeHabit({ id: 'timer-other-sec', type: 'timer', section: 'other', goalPeriod: 'day' }),
    makeHabit({ id: 'journal-other-sec', type: 'journal', section: 'other', goalPeriod: 'day' }),
    makeHabit({ id: 'mood-other-sec', type: 'mood', section: 'other', goalPeriod: 'day' }),
    makeHabit({ id: 'weight-other-sec', type: 'weight', section: 'other', goalPeriod: 'day' }),
    makeHabit({ id: 'count-daily-sec-week', type: 'count', section: 'daily', goalPeriod: 'week' }),
    makeHabit({ id: 'quit-daily-sec', type: 'quit', section: 'daily', goalPeriod: 'day' }),
  ];

  const grouped = groupHabitsByPeriod(habits);
  assert.deepEqual(
    grouped.map((g) => [g.key, g.habits.map((h) => h.id)]),
    [
      [
        'day',
        [
          'count-other-sec',
          'timer-other-sec',
          'journal-other-sec',
          'mood-other-sec',
          'weight-other-sec',
        ],
      ],
      ['week', ['count-daily-sec-week']],
      ['other', ['quit-daily-sec']],
    ],
  );
});

test('getTimerModeSummary returns concise mode-only text and clampCustomPeriodDays clamps 2..365', () => {
  assert.equal(getTimerModeSummary('stopwatch', 'vi'), 'Bấm giờ');
  assert.equal(getTimerModeSummary('countdown', 'vi'), 'Đếm ngược');
  assert.equal(getTimerModeSummary('stopwatch', 'en'), 'Stopwatch');
  assert.equal(getTimerModeSummary('countdown', 'en'), 'Countdown');

  assert.equal(clampCustomPeriodDays(1), 2);
  assert.equal(clampCustomPeriodDays(0), 2);
  assert.equal(clampCustomPeriodDays('invalid'), 2);
  assert.equal(clampCustomPeriodDays(14), 14);
  assert.equal(clampCustomPeriodDays(400), 365);
});

test('getGroupProgress handles empty, 0/n, partial, and n/n across day/week/month/year/custom', () => {
  assert.deepEqual(getGroupProgress([], [], '2026-12-09'), {
    completed: 0,
    total: 0,
    ratio: 0,
  });

  // Daily group: 0/3 -> 2/3 -> 3/3
  const dayHabits: Habit[] = [
    makeHabit({ id: 'd1', type: 'count', goalPeriod: 'day', target: 2 }),
    makeHabit({ id: 'd2', type: 'timer', goalPeriod: 'day', target: 30 }),
    makeHabit({ id: 'd3', type: 'mood', goalPeriod: 'day', target: 100 }),
  ];
  assert.deepEqual(getGroupProgress(dayHabits, [], '2026-12-09'), {
    completed: 0,
    total: 3,
    ratio: 0,
  });

  const partialEntries: HabitEntry[] = [
    makeEntry({ id: 'e1', habitId: 'd1', dateKey: '2026-12-09', value: 2 }),
    makeEntry({ id: 'e2', habitId: 'd2', dateKey: '2026-12-09', value: 15 }),
    makeEntry({ id: 'e3', habitId: 'd3', dateKey: '2026-12-09', kind: 'measure', value: 75, valueScale: 100 }),
  ];
  const partial = getGroupProgress(dayHabits, partialEntries, '2026-12-09');
  assert.equal(partial.completed, 2);
  assert.equal(partial.total, 3);
  assert.ok(Math.abs(partial.ratio - 2 / 3) < 1e-9);

  const fullEntries: HabitEntry[] = [
    ...partialEntries,
    makeEntry({ id: 'e4', habitId: 'd2', dateKey: '2026-12-09', value: 15 }),
  ];
  assert.deepEqual(getGroupProgress(dayHabits, fullEntries, '2026-12-09'), {
    completed: 3,
    total: 3,
    ratio: 1,
  });

  // Week group (2026-12-09 is Wed; week = Dec 7..Dec 13)
  const weekHabits: Habit[] = [
    makeHabit({ id: 'w1', type: 'count', goalPeriod: 'week', target: 3 }),
    makeHabit({ id: 'w2', type: 'journal', goalPeriod: 'week', target: 2 }),
  ];
  const weekEntries: HabitEntry[] = [
    makeEntry({ id: 'we0', habitId: 'w1', dateKey: '2026-12-06', value: 5 }), // prior week, ignored
    makeEntry({ id: 'we1', habitId: 'w1', dateKey: '2026-12-07', value: 2 }),
    makeEntry({ id: 'we2', habitId: 'w1', dateKey: '2026-12-09', value: 1 }), // 3/3 this week
    makeEntry({ id: 'we3', habitId: 'w2', dateKey: '2026-12-08', value: 1 }), // 1/2 this week
  ];
  assert.deepEqual(getGroupProgress(weekHabits, weekEntries, '2026-12-09'), {
    completed: 1,
    total: 2,
    ratio: 0.5,
  });

  // Month group (December 2026)
  const monthHabits: Habit[] = [
    makeHabit({ id: 'm1', type: 'count', goalPeriod: 'month', target: 4 }),
  ];
  const monthEntries: HabitEntry[] = [
    makeEntry({ id: 'me0', habitId: 'm1', dateKey: '2026-11-30', value: 4 }), // prior month, ignored
    makeEntry({ id: 'me1', habitId: 'm1', dateKey: '2026-12-01', value: 2 }),
    makeEntry({ id: 'me2', habitId: 'm1', dateKey: '2026-12-09', value: 2 }),
  ];
  assert.deepEqual(getGroupProgress(monthHabits, monthEntries, '2026-12-09'), {
    completed: 1,
    total: 1,
    ratio: 1,
  });

  // Year group (2026)
  const yearHabits: Habit[] = [
    makeHabit({ id: 'y1', type: 'timer', goalPeriod: 'year', target: 100 }),
  ];
  const yearEntries: HabitEntry[] = [
    makeEntry({ id: 'ye0', habitId: 'y1', dateKey: '2025-12-31', value: 100 }), // prior year, ignored
    makeEntry({ id: 'ye1', habitId: 'y1', dateKey: '2026-03-15', value: 60 }),
    makeEntry({ id: 'ye2', habitId: 'y1', dateKey: '2026-11-01', value: 40 }),
  ];
  assert.deepEqual(getGroupProgress(yearHabits, yearEntries, '2026-12-09'), {
    completed: 1,
    total: 1,
    ratio: 1,
  });

  // Custom N-day group (created 2026-12-01, span = 3 -> buckets [1..3], [4..6], [7..9])
  const customHabits: Habit[] = [
    makeHabit({
      id: 'c1',
      type: 'count',
      goalPeriod: 'custom',
      customPeriodDays: 3,
      target: 3,
      createdAt: '2026-12-01T08:00:00.000Z',
    }),
  ];
  const customEntries: HabitEntry[] = [
    makeEntry({ id: 'ce0', habitId: 'c1', dateKey: '2026-12-06', value: 3 }), // previous 3-day bucket
    makeEntry({ id: 'ce1', habitId: 'c1', dateKey: '2026-12-07', value: 2 }),
    makeEntry({ id: 'ce2', habitId: 'c1', dateKey: '2026-12-09', value: 1 }), // current bucket total = 3
  ];
  assert.deepEqual(getGroupProgress(customHabits, customEntries, '2026-12-09'), {
    completed: 1,
    total: 1,
    ratio: 1,
  });
});

test('getGroupProgress excludes negative (Hạn chế) habits from numerator and denominator', () => {
  const posHabit = makeHabit({
    id: 'pos-week',
    type: 'count',
    goalType: 'positive',
    goalPeriod: 'week',
    target: 2,
  });
  const negHabit = makeHabit({
    id: 'neg-week',
    type: 'count',
    goalType: 'negative',
    goalPeriod: 'week',
    target: 1,
  });

  // Mixed group: only pos-week counts (0/1), even though neg-week has 0 used
  assert.deepEqual(getGroupProgress([posHabit, negHabit], [], '2026-12-09'), {
    completed: 0,
    total: 1,
    ratio: 0,
  });

  // Completing pos-week yields 1/1 regardless of neg-week usage or overage
  const entries: HabitEntry[] = [
    makeEntry({ id: 'n1', habitId: 'pos-week', dateKey: '2026-12-08', value: 2 }),
    makeEntry({ id: 'n2', habitId: 'neg-week', dateKey: '2026-12-09', value: 2 }),
  ];
  assert.deepEqual(getGroupProgress([posHabit, negHabit], entries, '2026-12-09'), {
    completed: 1,
    total: 1,
    ratio: 1,
  });

  // Group containing only negative habits returns total: 0 so header hides the ring
  assert.deepEqual(getGroupProgress([negHabit], [], '2026-12-09'), {
    completed: 0,
    total: 0,
    ratio: 0,
  });
});

test('formatGoalPillNumber formats integers and decimal hours up to 2 decimals without trailing zeros', () => {
  assert.equal(formatGoalPillNumber(150, 'vi'), '150');
  assert.equal(formatGoalPillNumber(90, 'en'), '90');
  assert.equal(formatGoalPillNumber(1.5, 'vi'), '1,5');
  assert.equal(formatGoalPillNumber(1.5, 'en'), '1.5');
  assert.equal(formatGoalPillNumber(2.0, 'vi'), '2');
  assert.equal(formatGoalPillNumber(0.25, 'vi'), '0,25');
  assert.equal(formatGoalPillNumber(1 / 3, 'vi'), '0,33');
  assert.equal(formatGoalPillNumber(1 / 60, 'en'), '0.02');
  assert.equal(formatGoalPillNumber(0, 'vi'), '0');
});

test('rowReduce (Hạn chế) presets default to count + negative goalType while other presets stay positive', () => {
  const countSection = SUGGESTION_SECTIONS.find((s) => s.id === 'count');
  assert.ok(countSection);
  const reduceRow = countSection.rows.find((r) => r.rowLabelKey === 'rowReduce');
  assert.ok(reduceRow && reduceRow.items.length >= 5);

  for (const item of reduceRow.items) {
    const draft = toHabitDraft(item, 'vi');
    assert.equal(draft.type, 'count');
    assert.equal(draft.goalType, 'negative');
  }

  const fitnessRow = countSection.rows.find((r) => r.rowLabelKey === 'rowFitness');
  assert.ok(fitnessRow && fitnessRow.items.length > 0);
  assert.equal(toHabitDraft(fitnessRow.items[0], 'vi').goalType, 'positive');
});

test('getOverdueTasks filters yesterday/today/tomorrow/no-deadline/completed and sorts oldest first', () => {
  const habits: Habit[] = [
    makeHabit({ id: 'due-dec05', type: 'task', dueDateKey: '2026-12-05' }),
    makeHabit({ id: 'due-yesterday', type: 'task', dueDateKey: '2026-12-08' }),
    makeHabit({ id: 'due-today', type: 'task', dueDateKey: '2026-12-09' }),
    makeHabit({ id: 'due-tomorrow', type: 'task', dueDateKey: '2026-12-10' }),
    makeHabit({ id: 'no-deadline', type: 'task', dueDateKey: null }),
    makeHabit({ id: 'done-yesterday', type: 'task', dueDateKey: '2026-12-08' }),
    makeHabit({ id: 'archived-task', type: 'task', dueDateKey: '2026-12-04', archived: true }),
    makeHabit({ id: 'not-a-task', type: 'count', dueDateKey: '2026-12-04' }),
  ];

  const entries: HabitEntry[] = [
    makeEntry({ habitId: 'done-yesterday', dateKey: '2026-12-09', kind: 'progress', value: 1 }),
  ];

  const overdue = getOverdueTasks(habits, entries, { todayKey: '2026-12-09' });
  assert.deepEqual(
    overdue.map((t) => t.id),
    ['due-dec05', 'due-yesterday'],
  );
});

test('getOverdueTasks respects dayRolloverHour around midnight', () => {
  // 2026-12-09 02:30 local time with dayRolloverHour = 4 -> effective today is 2026-12-08
  const lateNight = new Date(2026, 11, 9, 2, 30, 0);
  const tasks: Habit[] = [
    makeHabit({ id: 'due-dec07', type: 'task', dueDateKey: '2026-12-07' }),
    makeHabit({ id: 'due-dec08', type: 'task', dueDateKey: '2026-12-08' }),
  ];

  // Still effective Dec 8 -> due-dec08 is NOT overdue yet, only due-dec07 is overdue
  const withRollover4 = getOverdueTasks(tasks, [], {
    now: lateNight,
    dayRolloverHour: 4,
  });
  assert.deepEqual(
    withRollover4.map((t) => t.id),
    ['due-dec07'],
  );

  // With rollover = 0 at 02:30 on Dec 9 -> effective today is Dec 9, so both Dec 7 and Dec 8 are overdue
  const withRollover0 = getOverdueTasks(tasks, [], {
    now: lateNight,
    dayRolloverHour: 0,
  });
  assert.deepEqual(
    withRollover0.map((t) => t.id),
    ['due-dec07', 'due-dec08'],
  );
});

test('task dueDateKey YYYY-MM-DD round-trips across past, today, and future without timezone shift', () => {
  const keys = ['2025-01-31', '2026-12-09', '2026-12-10', '2027-06-15', '2030-03-01'];
  for (const key of keys) {
    const roundTripped = formatDateKey(parseDateKey(key));
    assert.equal(roundTripped, key);
  }
});

test('future-due tasks are never included in getOverdueTasks and never duplicated in habit groups', () => {
  const habits: Habit[] = [
    makeHabit({ id: 'task-yesterday', type: 'task', dueDateKey: '2026-12-08' }),
    makeHabit({ id: 'task-today', type: 'task', dueDateKey: '2026-12-09' }),
    makeHabit({ id: 'task-tomorrow', type: 'task', dueDateKey: '2026-12-10' }),
    makeHabit({ id: 'task-next-week', type: 'task', dueDateKey: '2026-12-16' }),
    makeHabit({ id: 'task-next-year', type: 'task', dueDateKey: '2027-12-09' }),
    makeHabit({ id: 'task-no-deadline', type: 'task', dueDateKey: null }),
  ];

  const overdue = getOverdueTasks(habits, [], { todayKey: '2026-12-09' });
  assert.deepEqual(
    overdue.map((t) => t.id),
    ['task-yesterday'],
  );

  // Habits grouping ignores tasks completely so yesterday/future tasks cannot duplicate
  const habitGroups = groupHabitsByPeriod(habits);
  assert.deepEqual(habitGroups, []);
});

test('getDefaultTaskDueDateKey clamps past strip dates to todayKey and preserves today/future', () => {
  const todayKey = '2026-12-09';
  assert.equal(getDefaultTaskDueDateKey('2026-12-07', todayKey), '2026-12-09');
  assert.equal(getDefaultTaskDueDateKey('2026-12-08', todayKey), '2026-12-09');
  assert.equal(getDefaultTaskDueDateKey('2026-12-09', todayKey), '2026-12-09');
  assert.equal(getDefaultTaskDueDateKey('2026-12-10', todayKey), '2026-12-10');
  assert.equal(getDefaultTaskDueDateKey('2027-01-15', todayKey), '2027-01-15');
  assert.equal(getDefaultTaskDueDateKey('', todayKey), '2026-12-09');

  // Rollover hour integration: at 2026-12-09 02:30 with dayRolloverHour=4, effective today is 2026-12-08
  const lateNight = new Date(2026, 11, 9, 2, 30, 0);
  const effectiveToday = getEffectiveDateKey(lateNight, 4);
  assert.equal(effectiveToday, '2026-12-08');
  assert.equal(getDefaultTaskDueDateKey('2026-12-07', effectiveToday), '2026-12-08');
  assert.equal(getDefaultTaskDueDateKey('2026-12-09', effectiveToday), '2026-12-09');
});

test('isHabitCompletedInPeriod evaluates Weight and Mood completion using >= 1 measure entry within period bounds', () => {
  const entries: HabitEntry[] = [
    makeEntry({
      id: 'w-prev-week',
      habitId: 'weight-week',
      dateKey: '2026-12-06', // Sunday of prior week
      kind: 'measure',
      value: 64.2,
    }),
    makeEntry({
      id: 'w-in-week-1',
      habitId: 'weight-week',
      dateKey: '2026-12-07', // Monday of Dec 7..13 week
      kind: 'measure',
      value: 63.8,
      timestamp: '2026-12-07T07:30:00.000Z',
    }),
    makeEntry({
      id: 'w-in-week-2',
      habitId: 'weight-week',
      dateKey: '2026-12-07', // multiple same-day entries allowed
      kind: 'measure',
      value: 64.0,
      timestamp: '2026-12-07T19:00:00.000Z',
    }),
    makeEntry({
      id: 'm-month-entry',
      habitId: 'mood-month',
      dateKey: '2026-12-02',
      kind: 'measure',
      value: 75,
      valueScale: 100,
    }),
  ];

  const weightDay = makeHabit({ id: 'weight-day', type: 'weight', goalPeriod: 'day', target: 0 });
  const weightWeek = makeHabit({ id: 'weight-week', type: 'weight', goalPeriod: 'week', target: 0 });
  const moodDay = makeHabit({ id: 'mood-day', type: 'mood', goalPeriod: 'day', target: 100 });
  const moodMonth = makeHabit({ id: 'mood-month', type: 'mood', goalPeriod: 'month', target: 100 });
  const weightCustom = makeHabit({
    id: 'weight-custom',
    type: 'weight',
    goalPeriod: 'custom',
    customPeriodDays: 3,
    target: 0,
    createdAt: '2026-12-01T08:00:00.000Z',
  });

  // Weight day with 0 entries is incomplete; even if prior week had entries, weekly weight is completed on Dec 9
  assert.equal(isHabitCompletedInPeriod(weightDay, entries, '2026-12-09'), false);
  assert.equal(isHabitCompletedInPeriod(weightWeek, entries, '2026-12-09'), true);
  // Looking at a later week (Dec 14..20) with no entry returns false
  assert.equal(isHabitCompletedInPeriod(weightWeek, entries, '2026-12-15'), false);

  // Mood day with 0 entries is incomplete; Mood month with Dec 2 entry is completed on Dec 9
  assert.equal(isHabitCompletedInPeriod(moodDay, entries, '2026-12-09'), false);
  assert.equal(isHabitCompletedInPeriod(moodMonth, entries, '2026-12-09'), true);
  assert.equal(isHabitCompletedInPeriod(moodMonth, entries, '2026-11-30'), false);

  // Custom 3-day period for Weight: bucket [7..9] matches Dec 8 entry, misses Dec 6
  const customMissEntries: HabitEntry[] = [
    makeEntry({
      id: 'wc-1',
      habitId: 'weight-custom',
      dateKey: '2026-12-06',
      kind: 'measure',
      value: 63.0,
    }),
  ];
  assert.equal(isHabitCompletedInPeriod(weightCustom, customMissEntries, '2026-12-09'), false);

  const customHitEntries: HabitEntry[] = [
    makeEntry({
      id: 'wc-2',
      habitId: 'weight-custom',
      dateKey: '2026-12-08',
      kind: 'measure',
      value: 62.7,
    }),
  ];
  assert.equal(isHabitCompletedInPeriod(weightCustom, customHitEntries, '2026-12-09'), true);

  // getGroupProgress includes weightWeek cleanly
  const weekGroup = getGroupProgress([weightWeek], entries, '2026-12-09');
  assert.deepEqual(weekGroup, { completed: 1, total: 1, ratio: 1 });
});

test('quit habit create and edit preserve section, quitStartedAt, quitMilestonesEnabled, and quitMilestones while always grouping under other', async () => {
  const { resolveQuitHabitSaveFields } = await import('./habitForm');
  const { getQuitNextMilestone } = await import('./date');

  const nowIso = '2026-12-10T10:00:00.000Z';
  const createdFields = resolveQuitHabitSaveFields(
    {
      type: 'quit',
      section: 'other',
      quitStartedAt: '2026-12-09T08:30:00.000Z',
      quitMilestonesEnabled: true,
      quitMilestones: ['1d', '1w', '1m'],
    },
    null,
    nowIso,
  );
  assert.deepEqual(createdFields, {
    section: 'other',
    quitStartedAt: '2026-12-09T08:30:00.000Z',
    quitMilestonesEnabled: true,
    quitMilestones: ['1d', '1w', '1m'],
  });

  // Editing an older Quit habit that stored section: 'daily' keeps section: 'daily' intact
  // without exposing "Nhóm hiển thị" in the form, while still grouping it into 'other'.
  const existingQuit = makeHabit({
    id: 'quit-legacy-daily',
    type: 'quit',
    section: 'daily',
    goalPeriod: 'day',
    quitStartedAt: '2026-12-01T08:00:00.000Z',
    quitMilestonesEnabled: true,
    quitMilestones: ['3d', '1m'],
  });
  const updatedFields = resolveQuitHabitSaveFields(
    {
      type: 'quit',
      section: 'other',
      quitStartedAt: '2026-12-02T09:15:00.000Z',
      quitMilestonesEnabled: false,
      quitMilestones: ['3d', '1m'],
    },
    existingQuit,
    nowIso,
  );
  assert.equal(updatedFields.section, 'daily');
  assert.equal(updatedFields.quitStartedAt, '2026-12-02T09:15:00.000Z');
  assert.equal(updatedFields.quitMilestonesEnabled, false);
  assert.deepEqual(updatedFields.quitMilestones, ['3d', '1m']);

  const savedDailySectionQuit = makeHabit({
    ...existingQuit,
    ...updatedFields,
  });
  const savedOtherSectionQuit = makeHabit({
    id: 'quit-other-section',
    type: 'quit',
    section: 'other',
    goalPeriod: 'week',
    quitStartedAt: createdFields.quitStartedAt,
    quitMilestonesEnabled: createdFields.quitMilestonesEnabled,
    quitMilestones: createdFields.quitMilestones,
  });

  const grouped = groupHabitsByPeriod([savedDailySectionQuit, savedOtherSectionQuit]);
  assert.deepEqual(
    grouped.map((g) => [g.key, g.habits.map((h) => h.id)]),
    [['other', ['quit-legacy-daily', 'quit-other-section']]],
  );

  // Saved milestone selections remain functional
  assert.deepEqual(
    getQuitNextMilestone(savedOtherSectionQuit, 12 * 3600, true, 'vi'),
    { label: '1 ngày', percent: 50 },
  );
  assert.deepEqual(
    getQuitNextMilestone(savedDailySectionQuit, 12 * 3600, true, 'vi'),
    { label: null, percent: 0 },
  );
});

test('sortHabitsInGroup enforces 3 stable tiers: incomplete positive -> completed positive -> negative (all types)', () => {
  const habits: Habit[] = [
    makeHabit({ id: 'neg-1', type: 'count', goalType: 'negative', sortOrder: 0 }),
    makeHabit({ id: 'pos-count-1', type: 'count', goalType: 'positive', sortOrder: 1 }),
    makeHabit({ id: 'pos-timer-1', type: 'timer', goalType: 'positive', sortOrder: 2 }),
    makeHabit({ id: 'neg-2', type: 'timer', goalType: 'negative', sortOrder: 3 }),
    makeHabit({ id: 'pos-journal-1', type: 'journal', goalType: 'positive', sortOrder: 4 }),
    makeHabit({ id: 'pos-weight-1', type: 'weight', goalType: 'positive', sortOrder: 5 }),
    makeHabit({ id: 'pos-mood-1', type: 'mood', goalType: 'positive', sortOrder: 6 }),
  ];

  // Initial: none done -> all positive in original order, then all negative in original order
  assert.deepEqual(
    sortHabitsInGroup(habits, new Map()).map((h) => h.id),
    [
      'pos-count-1',
      'pos-timer-1',
      'pos-journal-1',
      'pos-weight-1',
      'pos-mood-1',
      'neg-1',
      'neg-2',
    ],
  );

  // Complete count, journal, mood; also mark neg-1 as "true" in done map (negative must NEVER move!)
  const doneMap = new Map<string, boolean>([
    ['neg-1', true],
    ['pos-count-1', true],
    ['pos-journal-1', true],
    ['pos-mood-1', true],
  ]);
  assert.deepEqual(
    sortHabitsInGroup(habits, doneMap).map((h) => h.id),
    [
      'pos-timer-1',
      'pos-weight-1',
      'pos-count-1',
      'pos-journal-1',
      'pos-mood-1',
      'neg-1',
      'neg-2',
    ],
  );

  // Undo pos-journal-1 -> returns cleanly to tier (a) preserving its original relative order between pos-timer-1 and pos-weight-1
  doneMap.set('pos-journal-1', false);
  assert.deepEqual(
    sortHabitsInGroup(habits, doneMap).map((h) => h.id),
    [
      'pos-timer-1',
      'pos-journal-1',
      'pos-weight-1',
      'pos-count-1',
      'pos-mood-1',
      'neg-1',
      'neg-2',
    ],
  );
});

test('DelayedCompletionController delays sorting updates by 1500ms, cancels rapid undo, and syncs immediately on context switch', async () => {
  const ctrl = new DelayedCompletionController(60);
  let commits = 0;

  const initial = new Map<string, boolean>([
    ['h1', false],
    ['h2', false],
  ]);
  ctrl.sync(initial, '2026-12-10|2026-12-10|today', () => {
    commits += 1;
  });
  assert.equal(ctrl.getSnapshot(initial, '2026-12-10|2026-12-10|today').get('h1'), false);

  // Toggle h1 -> true: must stay false before delay expires
  const step1 = new Map<string, boolean>([
    ['h1', true],
    ['h2', false],
  ]);
  ctrl.sync(step1, '2026-12-10|2026-12-10|today', () => {
    commits += 1;
  });
  assert.equal(ctrl.getSnapshot(step1, '2026-12-10|2026-12-10|today').get('h1'), false);

  // Rapid undo h1 -> false before delay expires -> cancels pending timer, never commits
  const undoStep = new Map<string, boolean>([
    ['h1', false],
    ['h2', false],
  ]);
  ctrl.sync(undoStep, '2026-12-10|2026-12-10|today', () => {
    commits += 1;
  });
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(commits, 0);
  assert.equal(ctrl.getSnapshot(undoStep, '2026-12-10|2026-12-10|today').get('h1'), false);

  // Complete h1 again and wait past delay -> commits true
  ctrl.sync(step1, '2026-12-10|2026-12-10|today', () => {
    commits += 1;
  });
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(commits, 1);
  assert.equal(ctrl.getSnapshot(step1, '2026-12-10|2026-12-10|today').get('h1'), true);

  // Date switch syncs immediately (0ms) without waiting
  const nextDateMap = new Map<string, boolean>([
    ['h1', false],
    ['h2', true],
  ]);
  ctrl.sync(nextDateMap, '2026-12-09|2026-12-10|today', () => {
    commits += 1;
  });
  const snap = ctrl.getSnapshot(nextDateMap, '2026-12-09|2026-12-10|today');
  assert.equal(snap.get('h1'), false);
  assert.equal(snap.get('h2'), true);

  ctrl.dispose();
});

test('isHabitNamePillDimmed dims negative pills when limit > 0 and used >= limit, never dims limit=0, and undoes cleanly', () => {
  const negLimit3 = makeHabit({ id: 'neg-3', type: 'count', goalType: 'negative', target: 3 });
  const negLimit0 = makeHabit({ id: 'neg-0', type: 'count', goalType: 'negative', target: 0 });
  const posLimit3 = makeHabit({ id: 'pos-3', type: 'count', goalType: 'positive', target: 3 });

  assert.equal(isHabitNamePillDimmed(negLimit3, 0), false);
  assert.equal(isHabitNamePillDimmed(negLimit3, 2), false);
  assert.equal(isHabitNamePillDimmed(negLimit3, 3), true);
  assert.equal(isHabitNamePillDimmed(negLimit3, 5), true); // over limit still dimmed
  assert.equal(isHabitNamePillDimmed(negLimit3, 2), false); // undo back under limit

  // Limit 0 never dims
  assert.equal(isHabitNamePillDimmed(negLimit0, 0), false);
  assert.equal(isHabitNamePillDimmed(negLimit0, 2), false);

  // Positive parity
  assert.equal(isHabitNamePillDimmed(posLimit3, 2), false);
  assert.equal(isHabitNamePillDimmed(posLimit3, 3), true);
});

test('Khối 4 auto-collapse state transitions respect rising edges, manual overrides, undo, and restrict-only defaults', () => {
  // Restrict-only period groups default to collapsed; normal/other groups default to open
  assert.equal(getEffectiveGroupCollapsed(undefined, true), true);
  assert.equal(getEffectiveGroupCollapsed(undefined, false), false);

  // Normal group: rising edge false -> true triggers auto-collapse
  assert.equal(
    shouldAutoCollapseGroup({
      hasNormalHabits: true,
      prevGroupDone: false,
      nextGroupDone: true,
      record: undefined,
    }),
    true,
  );

  // Does NOT trigger if already done on initial state (prevGroupDone: true, nextGroupDone: true)
  assert.equal(
    shouldAutoCollapseGroup({
      hasNormalHabits: true,
      prevGroupDone: true,
      nextGroupDone: true,
      record: undefined,
    }),
    false,
  );

  // User manually expands an auto-collapsed done group -> suppresses auto-collapse while still done
  const autoCollapsed = { collapsed: true, source: 'auto' as const, suppressAutoCollapse: false };
  const manuallyExpanded = resolveGroupCollapseOnManualToggle(autoCollapsed, false, true);
  assert.deepEqual(manuallyExpanded, {
    collapsed: false,
    source: 'manual',
    suppressAutoCollapse: true,
  });
  assert.equal(
    shouldAutoCollapseGroup({
      hasNormalHabits: true,
      prevGroupDone: false,
      nextGroupDone: true,
      record: manuallyExpanded,
    }),
    false,
  );

  // Undo (done -> not-done) clears suppressAutoCollapse on manuallyExpanded, stays open
  const afterUndoFromManualOpen = resolveGroupCollapseOnCompletionChange({
    hasNormalHabits: true,
    prevGroupDone: true,
    nextGroupDone: false,
    record: manuallyExpanded,
  });
  assert.equal(afterUndoFromManualOpen.nextRecord?.suppressAutoCollapse, false);
  assert.equal(afterUndoFromManualOpen.nextRecord?.collapsed, false);

  // Re-completing after the not-done cycle CAN auto-collapse again
  assert.equal(
    shouldAutoCollapseGroup({
      hasNormalHabits: true,
      prevGroupDone: false,
      nextGroupDone: true,
      record: afterUndoFromManualOpen.nextRecord,
    }),
    true,
  );

  // Undo from auto-collapsed reopens automatically
  const afterUndoFromAuto = resolveGroupCollapseOnCompletionChange({
    hasNormalHabits: true,
    prevGroupDone: true,
    nextGroupDone: false,
    record: autoCollapsed,
  });
  assert.deepEqual(afterUndoFromAuto.nextRecord, {
    collapsed: false,
    source: 'default',
    suppressAutoCollapse: false,
  });

  // Undo from manual collapse does NOT reopen
  const manualCollapsed = { collapsed: true, source: 'manual' as const, suppressAutoCollapse: true };
  const afterUndoFromManualClose = resolveGroupCollapseOnCompletionChange({
    hasNormalHabits: true,
    prevGroupDone: true,
    nextGroupDone: false,
    record: manualCollapsed,
  });
  assert.equal(afterUndoFromManualClose.nextRecord, undefined);
});

test('isRestrictOnlyGroup and getRestrictOnlyGroupProgress calculate average remaining ratio across periods and limit=0', () => {
  const negDayA = makeHabit({
    id: 'neg-day-a',
    type: 'count',
    goalType: 'negative',
    goalPeriod: 'day',
    target: 4,
    unit: 'ly',
  });
  const negDayB = makeHabit({
    id: 'neg-day-b',
    type: 'timer',
    goalType: 'negative',
    goalPeriod: 'day',
    target: 60,
    unit: 'phút',
  });
  const negLimitZero = makeHabit({
    id: 'neg-zero',
    type: 'count',
    goalType: 'negative',
    goalPeriod: 'day',
    target: 0,
  });
  const posDay = makeHabit({
    id: 'pos-day',
    type: 'count',
    goalType: 'positive',
    goalPeriod: 'day',
    target: 1,
  });
  const negWeek = makeHabit({
    id: 'neg-week',
    type: 'count',
    goalType: 'negative',
    goalPeriod: 'week',
    target: 4,
  });
  const quitHabit = makeHabit({ id: 'quit-x', type: 'quit', goalType: 'negative' });

  // Classification checks
  assert.equal(isRestrictOnlyGroup('day', [negDayA, negDayB]), true);
  assert.equal(isRestrictOnlyGroup('day', [negDayA, posDay]), false);
  assert.equal(isRestrictOnlyGroup('other', [quitHabit]), false);
  assert.equal(isRestrictOnlyGroup('day', []), false);

  // Mixed group returns null
  assert.equal(getRestrictOnlyGroupProgress([negDayA, posDay], [], '2026-12-09'), null);

  // Unused restrict-only group is 100% full (ratio = 1)
  assert.deepEqual(getRestrictOnlyGroupProgress([negDayA, negDayB], [], '2026-12-09'), {
    count: 2,
    ratio: 1,
  });

  // Partial + over-limit clamping: negDayA used 6/4 -> clamp 0; negDayB used 30/60 -> 0.5 => average = 0.25
  const entriesDay: HabitEntry[] = [
    makeEntry({ id: 'e1', habitId: 'neg-day-a', dateKey: '2026-12-09', value: 6 }),
    makeEntry({ id: 'e2', habitId: 'neg-day-b', dateKey: '2026-12-09', value: 30 }),
  ];
  const res = getRestrictOnlyGroupProgress([negDayA, negDayB], entriesDay, '2026-12-09');
  assert.ok(res);
  assert.equal(res.count, 2);
  assert.ok(Math.abs(res.ratio - 0.25) < 1e-9);

  // Exhausted / over all limits -> 0
  const entriesExhausted: HabitEntry[] = [
    makeEntry({ id: 'e3', habitId: 'neg-day-a', dateKey: '2026-12-09', value: 4 }),
    makeEntry({ id: 'e4', habitId: 'neg-day-b', dateKey: '2026-12-09', value: 60 }),
  ];
  assert.deepEqual(
    getRestrictOnlyGroupProgress([negDayA, negDayB], entriesExhausted, '2026-12-09'),
    { count: 2, ratio: 0 },
  );

  // limit === 0: 1 when used <= 0, 0 when used > 0
  assert.deepEqual(getRestrictOnlyGroupProgress([negLimitZero], [], '2026-12-09'), {
    count: 1,
    ratio: 1,
  });
  assert.deepEqual(
    getRestrictOnlyGroupProgress(
      [negLimitZero],
      [makeEntry({ id: 'ez', habitId: 'neg-zero', dateKey: '2026-12-09', value: 1 })],
      '2026-12-09',
    ),
    { count: 1, ratio: 0 },
  );

  // Weekly negative habit aggregates across week bounds (2026-12-07..13)
  const weekEntries: HabitEntry[] = [
    makeEntry({ id: 'ew0', habitId: 'neg-week', dateKey: '2026-12-06', value: 4 }), // prior week ignored
    makeEntry({ id: 'ew1', habitId: 'neg-week', dateKey: '2026-12-07', value: 1 }),
    makeEntry({ id: 'ew2', habitId: 'neg-week', dateKey: '2026-12-09', value: 1 }), // 2/4 remaining = 0.5
  ];
  assert.deepEqual(
    getRestrictOnlyGroupProgress([negWeek], weekEntries, '2026-12-09'),
    { count: 1, ratio: 0.5 },
  );

  // Existing getGroupProgress contract stays intact
  assert.deepEqual(getGroupProgress([negDayA, negDayB], [], '2026-12-09'), {
    completed: 0,
    total: 0,
    ratio: 0,
  });
});



