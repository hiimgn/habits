import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDateKey, getEffectiveDateKey, parseDateKey } from './date';
import {
  MAX_TASK_NOTE_LENGTH,
  buildDateKeyFromYMD,
  computeNextTaskDueDate,
  formatTaskDueLine,
  formatTaskFullDateWithWeekday,
  formatTaskShortDayMonth,
  getDayDot,
  getQuickAddDefaultDueDateKey,
  getTaskGroups,
  getTodayNavigationTarget,
  isOnToday,
  normalizeTaskNote,
  normalizeTaskPriority,
  normalizeTaskRecord,
  normalizeTasksWithEntries,
  searchTasks,
} from './tasks';
import { DelayedCompletionController } from './useDelayedCompletionMap';
import type { Habit, HabitEntry } from '../types/habit';

function makeTask(overrides: Partial<Habit> & { id: string }): Habit {
  return {
    name: `Task ${overrides.id}`,
    type: 'task',
    section: 'other',
    target: 1,
    unit: 'task',
    weeklyDays: [0, 1, 2, 3, 4, 5, 6],
    quitStartedAt: null,
    dueDateKey: null,
    sortOrder: 0,
    archived: false,
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

function makeProgressEntry(taskId: string, dateKey: string, occurredAt: string): HabitEntry {
  return {
    id: `e-${taskId}`,
    habitId: taskId,
    dateKey,
    kind: 'progress',
    value: 1,
    note: '',
    occurredAt,
    updatedAt: occurredAt,
    deletedAt: null,
  };
}

test('getTaskGroups groups By day strictly without duplicates and handles past selectedDateKey', () => {
  const todayKey = '2026-12-11';
  const yesterdayKey = '2026-12-10';
  const tomorrowKey = '2026-12-12';
  const nextYearKey = '2027-01-15';

  const overdueOld = makeTask({
    id: 'ov-old',
    dueDateKey: '2026-12-08',
    priority: 'low',
    createdAt: '2026-12-01T08:00:00.000Z',
  });
  const overdueYesterdayLow = makeTask({
    id: 'ov-y-low',
    dueDateKey: yesterdayKey,
    priority: 'low',
    createdAt: '2026-12-01T08:00:00.000Z',
  });
  const overdueYesterdayHigh = makeTask({
    id: 'ov-y-high',
    dueDateKey: yesterdayKey,
    priority: 'high',
    createdAt: '2026-12-02T08:00:00.000Z',
  });
  const todayMed = makeTask({
    id: 'today-med',
    dueDateKey: todayKey,
    priority: 'medium',
  });
  const todayHigh = makeTask({
    id: 'today-high',
    dueDateKey: todayKey,
    priority: 'high',
  });
  const noDueNone = makeTask({
    id: 'nodue-none',
    dueDateKey: null,
    priority: 'none',
  });
  const tomorrowTask = makeTask({
    id: 'tmr',
    dueDateKey: tomorrowKey,
    priority: 'high',
  });
  const nextYearTask = makeTask({
    id: 'next-yr',
    dueDateKey: nextYearKey,
    priority: 'medium',
  });
  const doneDueYesterdayCompletedToday = makeTask({
    id: 'done-y-comp-today',
    dueDateKey: yesterdayKey,
    completedAt: '2026-12-11T10:00:00.000Z',
    completedDateKey: todayKey,
  });
  const doneDueTodayCompletedToday = makeTask({
    id: 'done-today',
    dueDateKey: todayKey,
    completedAt: '2026-12-11T11:00:00.000Z',
    completedDateKey: todayKey,
  });
  const deletedTask = makeTask({
    id: 'deleted',
    dueDateKey: todayKey,
    deletedAt: '2026-12-11T09:00:00.000Z',
  });
  const archivedTask = makeTask({
    id: 'archived',
    dueDateKey: todayKey,
    archived: true,
  });
  const regularHabit = makeTask({
    id: 'habit-ignored',
    type: 'count',
    dueDateKey: todayKey,
  });

  const all = [
    overdueOld,
    overdueYesterdayLow,
    overdueYesterdayHigh,
    todayMed,
    todayHigh,
    noDueNone,
    tomorrowTask,
    nextYearTask,
    doneDueYesterdayCompletedToday,
    doneDueTodayCompletedToday,
    deletedTask,
    archivedTask,
    regularHabit,
  ];

  const entries = [
    makeProgressEntry(doneDueYesterdayCompletedToday.id, todayKey, '2026-12-11T10:00:00.000Z'),
    makeProgressEntry(doneDueTodayCompletedToday.id, todayKey, '2026-12-11T11:00:00.000Z'),
  ];

  // Selecting today
  const byToday = getTaskGroups(all, 'byDay', todayKey, todayKey, { entries });
  assert.deepEqual(
    byToday.overdue.map((t) => t.id),
    ['ov-old', 'ov-y-high', 'ov-y-low'],
  );
  assert.deepEqual(
    byToday.todo.map((t) => t.id),
    ['today-high', 'today-med', 'nodue-none'],
  );
  assert.deepEqual(
    byToday.completed.map((t) => t.id),
    ['done-today', 'done-y-comp-today'],
  );

  // Selecting yesterday (in the past): overdue still shows all overdue tasks, todo ONLY has undated tasks,
  // and completed shows doneDueYesterdayCompletedToday because dueDateKey === yesterdayKey (only once!).
  const byYesterday = getTaskGroups(all, 'byDay', yesterdayKey, todayKey, { entries });
  assert.deepEqual(
    byYesterday.overdue.map((t) => t.id),
    ['ov-old', 'ov-y-high', 'ov-y-low'],
  );
  assert.deepEqual(
    byYesterday.todo.map((t) => t.id),
    ['nodue-none'],
  );
  assert.deepEqual(
    byYesterday.completed.map((t) => t.id),
    ['done-y-comp-today'],
  );

  // Selecting tomorrow: overdue stays independent of selectedDateKey
  const byTomorrow = getTaskGroups(all, 'byDay', tomorrowKey, todayKey, { entries });
  assert.deepEqual(
    byTomorrow.overdue.map((t) => t.id),
    ['ov-old', 'ov-y-high', 'ov-y-low'],
  );
  assert.deepEqual(
    byTomorrow.todo.map((t) => t.id),
    ['tmr', 'nodue-none'],
  );
  assert.deepEqual(byTomorrow.completed, []);

  // Verify zero duplicates in All mode + upcoming ascending order
  const allMode = getTaskGroups(all, 'all', todayKey, todayKey, { entries });
  assert.deepEqual(
    allMode.overdue.map((t) => t.id),
    ['ov-old', 'ov-y-high', 'ov-y-low'],
  );
  assert.deepEqual(
    allMode.today.map((t) => t.id),
    ['today-high', 'today-med'],
  );
  assert.deepEqual(
    allMode.upcoming.map((b) => [b.dateKey, b.tasks.map((t) => t.id)]),
    [
      [tomorrowKey, ['tmr']],
      [nextYearKey, ['next-yr']],
    ],
  );
  assert.deepEqual(
    allMode.noDue.map((t) => t.id),
    ['nodue-none'],
  );
  assert.deepEqual(
    allMode.completed.map((t) => t.id),
    ['done-today', 'done-y-comp-today'],
  );

  const seenIds = new Set<string>();
  for (const bucket of [
    allMode.overdue,
    allMode.today,
    ...allMode.upcoming.map((u) => u.tasks),
    allMode.noDue,
    allMode.completed,
  ]) {
    for (const item of bucket) {
      assert.equal(seenIds.has(item.id), false, `Duplicate task ${item.id} found`);
      seenIds.add(item.id);
    }
  }
  assert.equal(seenIds.has('deleted'), false);
  assert.equal(seenIds.has('archived'), false);
  assert.equal(seenIds.has('habit-ignored'), false);
});

test('getDayDot respects priority hierarchy, ignores done/deleted/undated tasks', () => {
  const dk = '2026-12-11';
  const high = makeTask({ id: 'h', dueDateKey: dk, priority: 'high' });
  const med = makeTask({ id: 'm', dueDateKey: dk, priority: 'medium' });
  const low = makeTask({ id: 'l', dueDateKey: dk, priority: 'low' });
  const none = makeTask({ id: 'n', dueDateKey: dk, priority: 'none' });
  const undatedHigh = makeTask({ id: 'u', dueDateKey: null, priority: 'high' });
  const deletedHigh = makeTask({
    id: 'del',
    dueDateKey: dk,
    priority: 'high',
    deletedAt: '2026-12-11T00:00:00.000Z',
  });

  // Undated & deleted high never trigger a dot
  assert.equal(getDayDot([undatedHigh, deletedHigh]), null);

  // Full hierarchy: high > medium > low > none
  assert.equal(getDayDot([none, low, med, high]), 'high');
  assert.equal(
    getDayDot([none, low, med, high], { entries: [makeProgressEntry('h', dk, '2026-12-11T01:00:00Z')] }),
    'medium',
  );
  assert.equal(
    getDayDot([none, low], {}),
    'low',
  );
  assert.equal(
    getDayDot([none], {}),
    'none',
  );
  assert.equal(
    getDayDot([none], { entries: [makeProgressEntry('n', dk, '2026-12-11T01:00:00Z')] }),
    null,
  );
});

test('DelayedCompletionController waits SORT_DELAY_MS, cancels on undo, and pauses while covered', async () => {
  const ctrl = new DelayedCompletionController(60);
  const ctx = 'byDay|2026-12-11|2026-12-11';
  let commits = 0;

  // Initial sync -> immediate (no wait)
  ctrl.sync(new Map([['t1', false]]), ctx, () => {
    commits += 1;
  }, false);
  assert.equal(ctrl.getSnapshot(new Map([['t1', false]]), ctx).get('t1'), false);

  // Check t1 while uncovered -> stays false until timer fires
  const checkedMap = new Map([['t1', true]]);
  ctrl.sync(checkedMap, ctx, () => {
    commits += 1;
  }, false);
  assert.equal(ctrl.getSnapshot(checkedMap, ctx).get('t1'), false);
  assert.equal(ctrl.hasPendingTimers(), true);

  // Undo before delay expires -> timer cancelled, zero commits
  const uncheckedMap = new Map([['t1', false]]);
  ctrl.sync(uncheckedMap, ctx, () => {
    commits += 1;
  }, false);
  assert.equal(ctrl.hasPendingTimers(), false);
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(commits, 0);

  // Check while covered -> timer cancelled/deferred until uncovered
  ctrl.sync(checkedMap, ctx, () => {
    commits += 1;
  }, true);
  assert.equal(ctrl.hasPendingTimers(), false);
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(commits, 0);
  assert.equal(ctrl.getSnapshot(checkedMap, ctx).get('t1'), false);

  // Uncover -> countdown runs and commits after delayMs
  ctrl.sync(checkedMap, ctx, () => {
    commits += 1;
  }, false);
  assert.equal(ctrl.hasPendingTimers(), true);
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(commits, 1);
  assert.equal(ctrl.getSnapshot(checkedMap, ctx).get('t1'), true);
  ctrl.dispose();
});

test('quick-add defaults, priority/note normalization, and YMD date round-trip work without timezone shift', () => {
  const todayKey = '2026-12-11';
  assert.equal(getQuickAddDefaultDueDateKey('byDay', '2026-12-09', todayKey), todayKey);
  assert.equal(getQuickAddDefaultDueDateKey('byDay', '2026-12-15', todayKey), '2026-12-15');
  assert.equal(getQuickAddDefaultDueDateKey('all', '2026-12-15', todayKey), null);

  assert.equal(normalizeTaskPriority(undefined), 'none');
  assert.equal(normalizeTaskPriority('invalid'), 'none');
  assert.equal(normalizeTaskPriority('medium'), 'medium');
  assert.equal(normalizeTaskNote('a'.repeat(650)).length, MAX_TASK_NOTE_LENGTH);

  for (const [y, m, d, expected] of [
    [2026, 12, 10, '2026-12-10'],
    [2026, 12, 11, '2026-12-11'],
    [2026, 12, 12, '2026-12-12'],
    [2027, 3, 1, '2027-03-01'],
    [2027, 2, 30, '2027-02-28'],
  ] as const) {
    const built = buildDateKeyFromYMD(y, m, d);
    assert.equal(built, expected);
    assert.equal(formatDateKey(parseDateKey(built)), expected);
  }

  assert.equal(formatTaskFullDateWithWeekday('2026-12-11', 'vi'), 'T6, 11 Thg 12 2026');
  assert.equal(formatTaskShortDayMonth('2026-12-11', 'vi'), '11 Thg 12');
  assert.equal(formatTaskDueLine('2026-12-11', '2026-12-11', 'vi'), 'Hôm nay');
  assert.equal(formatTaskDueLine('2026-12-10', '2026-12-11', 'vi'), 'Hôm qua');
  assert.equal(formatTaskDueLine('2027-01-15', '2026-12-11', 'vi'), 'T6, 15 Thg 1, 2027');
});

test('normalizeTaskRecord & normalizeTasksWithEntries handle legacy completed tasks idempotently without changing updatedAt', () => {
  const legacyCompletedDated = makeTask({
    id: 'legacy-1',
    dueDateKey: '2026-12-09',
    updatedAt: '2026-12-09T12:00:00.000Z',
  });
  const legacyCompletedUndated = makeTask({
    id: 'legacy-2',
    dueDateKey: null,
    createdAt: '2026-12-05T14:30:00.000Z',
    updatedAt: '2026-12-05T14:30:00.000Z',
  });

  const entries = [
    makeProgressEntry('legacy-1', '2026-12-09', '2026-12-09T15:00:00.000Z'),
    makeProgressEntry('legacy-2', '2026-12-05', '2026-12-05T15:00:00.000Z'),
  ];

  const pass1 = normalizeTasksWithEntries([legacyCompletedDated, legacyCompletedUndated], entries, 0);
  assert.equal(pass1[0].priority, 'none');
  assert.equal(pass1[0].note, '');
  assert.equal(pass1[0].completedDateKey, '2026-12-09');
  assert.equal(pass1[0].completedAt, '2026-12-09T15:00:00.000Z');
  assert.equal(pass1[0].updatedAt, '2026-12-09T12:00:00.000Z');

  assert.equal(pass1[1].completedDateKey, '2026-12-05');
  assert.equal(pass1[1].updatedAt, '2026-12-05T14:30:00.000Z');

  // Running twice produces zero changes (exact reference equality)
  const pass2 = normalizeTasksWithEntries(pass1, entries, 0);
  assert.equal(pass2, pass1);
  assert.equal(normalizeTaskRecord(pass1[0]), pass1[0]);
});

test('searchTasks is NFC-normalized, case-insensitive, diacritic-sensitive, matches name and note', () => {
  const t1 = makeTask({
    id: 't1',
    name: 'Báo cáo tuần 12',
    dueDateKey: '2026-12-12',
  });
  const t2 = makeTask({
    id: 't2',
    name: 'Gọi điện cho mẹ',
    note: 'Nhớ hỏi lịch Tuần tới',
    dueDateKey: '2026-12-13',
  });
  const tDone = makeTask({
    id: 't3',
    name: 'Nộp tuần trước',
    completedAt: '2026-12-10T09:00:00.000Z',
    completedDateKey: '2026-12-10',
  });
  const entries = [makeProgressEntry('t3', '2026-12-10', '2026-12-10T09:00:00.000Z')];

  // Unaccented "tuan" must NOT match "tuần"
  assert.deepEqual(searchTasks([t1, t2, tDone], 'tuan', { entries }), []);

  // Case-insensitive accented "TUẦN" matches t1 (name), t2 (note), then tDone (completed last)
  assert.deepEqual(
    searchTasks([tDone, t2, t1], 'TUẦN', { entries }).map((t) => t.id),
    ['t1', 't2', 't3'],
  );
});

test('computeNextTaskDueDate handles daily, weekly, end-of-month clamping, leap year, and overdue catch-up', () => {
  assert.equal(computeNextTaskDueDate('2026-12-15', 'none', '2026-12-15'), null);
  assert.equal(computeNextTaskDueDate('2026-12-15', 'daily', '2026-12-15'), '2026-12-16');
  assert.equal(computeNextTaskDueDate('2026-12-15', 'weekly', '2026-12-15'), '2026-12-22');
  // Jan 31 -> Feb 28 (2026 non-leap)
  assert.equal(computeNextTaskDueDate('2026-01-31', 'monthly', '2026-01-31'), '2026-02-28');
  // Feb 29 (2024 leap) -> Feb 28 (2025 non-leap)
  assert.equal(computeNextTaskDueDate('2024-02-29', 'yearly', '2024-02-29'), '2025-02-28');
  // Overdue monthly task due Dec 5 completed on Dec 15 -> next due Jan 5 (keeps day 5)
  assert.equal(computeNextTaskDueDate('2026-12-05', 'monthly', '2026-12-15'), '2027-01-05');
});

test('isOnToday checks both selectedDateKey and viewed month/year including around dayRolloverHour', () => {
  const todayKey = '2026-12-11';
  assert.equal(isOnToday('2026-12-11', 2026, 11, todayKey), true);
  assert.equal(isOnToday('2026-12-10', 2026, 11, todayKey), false);
  assert.equal(isOnToday('2026-12-11', 2026, 10, todayKey), false);
  assert.equal(isOnToday('2026-12-11', 2025, 11, todayKey), false);

  // Around dayRolloverHour = 4 (03:59 still counts as 2026-12-10; 04:00 rolls over to 2026-12-11)
  const rolloverHour = 4;
  const beforeRollover = getEffectiveDateKey(new Date(2026, 11, 11, 3, 59, 0), rolloverHour);
  const afterRollover = getEffectiveDateKey(new Date(2026, 11, 11, 4, 0, 0), rolloverHour);
  assert.equal(beforeRollover, '2026-12-10');
  assert.equal(afterRollover, '2026-12-11');

  assert.equal(isOnToday('2026-12-10', 2026, 11, beforeRollover), true);
  // Without user action, once clock crosses rolloverHour, old selectedDateKey is no longer on today
  assert.equal(isOnToday('2026-12-10', 2026, 11, afterRollover), false);
});

test('getTodayNavigationTarget returns today year/month0/dateKey from any prior Calendar state', () => {
  const todayKey = '2026-12-11';
  const target = getTodayNavigationTarget(todayKey);
  assert.deepEqual(target, {
    year: 2026,
    month0: 11,
    selectedDateKey: '2026-12-11',
  });
  assert.equal(isOnToday(target.selectedDateKey, target.year, target.month0, todayKey), true);

  // Year rollover / Leap day target also satisfies isOnToday immediately
  const janTarget = getTodayNavigationTarget('2027-01-01');
  assert.deepEqual(janTarget, {
    year: 2027,
    month0: 0,
    selectedDateKey: '2027-01-01',
  });
  assert.equal(isOnToday(janTarget.selectedDateKey, janTarget.year, janTarget.month0, '2027-01-01'), true);
});

test('Calendar bottom-nav + default due date matches By day, past selected date, and All mode rules', () => {
  const todayKey = '2026-12-11';
  // By day + today -> today
  assert.equal(getQuickAddDefaultDueDateKey('byDay', '2026-12-11', todayKey), '2026-12-11');
  // By day + future selected date -> future selected date
  assert.equal(getQuickAddDefaultDueDateKey('byDay', '2026-12-20', todayKey), '2026-12-20');
  // By day + past selected date -> clamped to todayKey
  assert.equal(getQuickAddDefaultDueDateKey('byDay', '2026-12-01', todayKey), '2026-12-11');
  // By day + empty fallback -> todayKey
  assert.equal(getQuickAddDefaultDueDateKey('byDay', '', todayKey), '2026-12-11');
  // All mode -> no due date regardless of selected date
  assert.equal(getQuickAddDefaultDueDateKey('all', '2026-12-20', todayKey), null);
  assert.equal(getQuickAddDefaultDueDateKey('all', '2026-12-01', todayKey), null);
});

