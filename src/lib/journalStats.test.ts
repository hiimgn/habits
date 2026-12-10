import assert from 'node:assert/strict';
import test from 'node:test';
import { createFreeNote, JOURNAL_FREE_NOTE_HABIT_ID } from './journalNotes';
import { computeJournalStats } from './journalStats';
import type { Habit, HabitEntry } from '@/types/habit';

function makeJournalHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h-journal',
    name: 'Viết nhật ký',
    type: 'journal',
    section: 'daily',
    target: 20,
    unit: 'từ',
    weeklyDays: [0, 1, 2, 3, 4, 5, 6],
    goalType: 'positive',
    goalPeriod: 'day',
    quitStartedAt: null,
    sortOrder: 0,
    archived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

test('computeJournalStats computes month stats, elapsed-day average, goalLineValue, and ignores non-free notes', () => {
  const habit = makeJournalHabit({ target: 5, unit: 'từ', goalPeriod: 'day' });
  const todayKey = '2026-12-10'; // Thursday of week 2026-12-07..13
  const nowMs = new Date(2026, 11, 10, 18, 0, 0).getTime();

  const entries: HabitEntry[] = [
    createFreeNote({
      id: 'n-1',
      note: 'Một hai ba bốn năm', // 5 words on Dec 08
      dateKey: '2026-12-08',
      now: new Date(2026, 11, 8, 9, 0, 0),
    }),
    createFreeNote({
      id: 'n-2',
      note: 'Sáu bảy tám chín mười mười-một', // 6 words on Dec 09
      dateKey: '2026-12-09',
      now: new Date(2026, 11, 9, 20, 0, 0),
    }),
    createFreeNote({
      id: 'n-3',
      note: 'Chín chữ đủ rồi nè nha', // 6 words on Dec 10 (today)
      dateKey: '2026-12-10',
      now: new Date(2026, 11, 10, 15, 0, 0),
    }),
    // Noise in another habit: must NOT leak into journal stats
    {
      id: 'noise-count',
      habitId: 'h-count',
      dateKey: '2026-12-10',
      kind: 'note',
      value: 0,
      note: 'Ghi chú của thói quen khác mười từ dư',
      occurredAt: new Date(2026, 11, 10, 12, 0, 0).toISOString(),
      updatedAt: new Date(2026, 11, 10, 12, 0, 0).toISOString(),
      deletedAt: null,
    },
    // Soft-deleted free note: must NOT count
    {
      id: 'deleted-free',
      habitId: JOURNAL_FREE_NOTE_HABIT_ID,
      dateKey: '2026-12-10',
      kind: 'note',
      value: 0,
      note: 'Đã xóa mềm',
      occurredAt: new Date(2026, 11, 10, 13, 0, 0).toISOString(),
      updatedAt: new Date(2026, 11, 10, 13, 0, 0).toISOString(),
      deletedAt: new Date(2026, 11, 10, 13, 5, 0).toISOString(),
    },
  ];

  const monthRes = computeJournalStats({
    habit,
    entries,
    period: 'month',
    anchorDateKey: todayKey,
    todayKey,
    lang: 'vi',
    nowMs,
  });

  assert.equal(monthRes.hasAnyNotes, true);
  assert.equal(monthRes.hasPeriodData, true);
  assert.equal(monthRes.useWords, true);
  assert.equal(monthRes.unitLabel, 'từ');
  assert.equal(monthRes.periodTotal, 17);
  assert.equal(monthRes.writingDaysCount, 3);
  // 10 elapsed days in Dec 2026 up to 2026-12-10 -> 17 / 10 = 1.7
  assert.ok(monthRes.dailyAvg !== null);
  assert.ok(Math.abs(monthRes.dailyAvg - 1.7) < 1e-6);
  assert.equal(monthRes.formattedDailyAvg, '1,7 từ');
  assert.equal(monthRes.todayProgressValue, 6);
  assert.equal(monthRes.todayTarget, 5);
  assert.equal(monthRes.todayProgressPct, 100);
  assert.equal(monthRes.currentStreak, 3);
  assert.equal(monthRes.bestStreak, 3);
  assert.equal(monthRes.goalLineValue, 5);
  assert.equal(monthRes.chartPoints.length, 31);
  assert.deepEqual(monthRes.xAxisTicks, ['1', '8', '15', '22', '31']);
  assert.ok(monthRes.yAxisDomain && monthRes.yAxisDomain[1] >= 6);
});

test('computeJournalStats supports "lần" unit, week/day/year/all buckets, and empty period formatting ("—")', () => {
  const countHabit = makeJournalHabit({ target: 2, unit: 'lần', goalPeriod: 'day' });
  const todayKey = '2026-12-10';
  const nowMs = new Date(2026, 11, 10, 16, 0, 0).getTime();

  const entries: HabitEntry[] = [
    createFreeNote({
      id: 'd-10-a',
      note: 'Ghi chú 1 lúc 8h',
      dateKey: todayKey,
      occurredAt: new Date(2026, 11, 10, 8, 20, 0).toISOString(),
      hasTime: true,
      now: new Date(2026, 11, 10, 8, 20, 0),
    }),
    createFreeNote({
      id: 'd-10-b',
      note: 'Ghi chú 2 lúc 21h',
      dateKey: todayKey,
      occurredAt: new Date(2026, 11, 10, 21, 10, 0).toISOString(),
      hasTime: true,
      now: new Date(2026, 11, 10, 21, 10, 0),
    }),
  ];

  // Week view (Mon Dec 07 .. Sun Dec 13; elapsed = 4 days)
  const weekRes = computeJournalStats({
    habit: countHabit,
    entries,
    period: 'week',
    anchorDateKey: todayKey,
    todayKey,
    lang: 'en',
    nowMs,
  });
  assert.equal(weekRes.periodTotal, 2);
  assert.equal(weekRes.writingDaysCount, 1);
  assert.equal(weekRes.dailyAvg, 0.5);
  assert.equal(weekRes.formattedDailyAvg, '0.5 times');
  assert.equal(weekRes.chartPoints.length, 7);
  assert.equal(weekRes.chartPoints[3].current, 2); // Thursday
  assert.equal(weekRes.chartPoints[4].current, null); // Friday (future)
  assert.equal(weekRes.goalLineValue, 2);

  // Day view -> 24 hourly buckets, no goalLineValue
  const dayRes = computeJournalStats({
    habit: countHabit,
    entries,
    period: 'day',
    anchorDateKey: todayKey,
    todayKey,
    lang: 'vi',
    nowMs,
  });
  assert.equal(dayRes.chartPoints.length, 24);
  assert.equal(dayRes.chartPoints[8].current, 1);
  assert.equal(dayRes.chartPoints[21].current, 1);
  assert.equal(dayRes.goalLineValue, null);

  // Empty previous month -> hasPeriodData false & dailyAvg null ("—")
  const prevMonthEmpty = computeJournalStats({
    habit: countHabit,
    entries,
    period: 'month',
    anchorDateKey: '2026-11-10',
    todayKey,
    lang: 'vi',
    nowMs,
  });
  assert.equal(prevMonthEmpty.hasPeriodData, false);
  assert.equal(prevMonthEmpty.dailyAvg, null);
  assert.equal(prevMonthEmpty.formattedDailyAvg, '—');
  assert.equal(prevMonthEmpty.periodTotal, 0);
});

test('computeJournalStats handles year/all periods, monthly goalLineValue, and dayRolloverHour attribution', () => {
  const monthGoalHabit = makeJournalHabit({
    target: 10,
    unit: 'từ',
    goalPeriod: 'month',
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  const todayKey = '2026-12-10';
  const nowMs = new Date(2026, 11, 10, 16, 0, 0).getTime();

  // 01:30 AM on Dec 10 with dayRolloverHour = 3 -> counts on Dec 09
  const lateNote = createFreeNote({
    id: 'rollover-dec09',
    note: 'Viết lúc khuya một hai ba bốn năm', // 8 words
    dateKey: '2026-12-09',
    dayRolloverHour: 3,
    occurredAt: new Date(2026, 11, 10, 1, 30, 0).toISOString(),
    hasTime: true,
    now: new Date(2026, 11, 10, 1, 30, 0),
  });
  const novNote = createFreeNote({
    id: 'nov-note',
    note: 'Tháng mười một hai ba', // 5 words
    dateKey: '2026-11-15',
    now: new Date(2026, 10, 15, 10, 0, 0),
  });

  const yearRes = computeJournalStats({
    habit: monthGoalHabit,
    entries: [lateNote, novNote],
    period: 'year',
    anchorDateKey: todayKey,
    todayKey,
    dayRolloverHour: 3,
    lang: 'vi',
    nowMs,
  });
  assert.equal(yearRes.goalLineValue, 10);
  assert.equal(yearRes.chartPoints.length, 12);
  assert.equal(yearRes.chartPoints[10].current, 5); // Nov
  assert.equal(yearRes.chartPoints[11].current, 8); // Dec
  assert.equal(yearRes.periodTotal, 13);

  const allRes = computeJournalStats({
    habit: monthGoalHabit,
    entries: [lateNote, novNote],
    period: 'all',
    anchorDateKey: todayKey,
    todayKey,
    dayRolloverHour: 3,
    lang: 'vi',
    nowMs,
  });
  assert.equal(allRes.goalLineValue, 10);
  assert.equal(allRes.chartPoints.length, 2); // 11/26, 12/26
  assert.equal(allRes.writingDaysCount, 2);
  // 26 elapsed days from 2026-11-15 through 2026-12-10 -> 13 / 26 = 0.5
  assert.equal(allRes.dailyAvg, 0.5);
  assert.equal(allRes.formattedDailyAvg, '0,5 từ');

  // Day view on Dec 09 with rollover = 3 includes the 01:30 AM Dec 10 note at bucket 1h
  const dec09DayRes = computeJournalStats({
    habit: monthGoalHabit,
    entries: [lateNote, novNote],
    period: 'day',
    anchorDateKey: '2026-12-09',
    todayKey,
    dayRolloverHour: 3,
    lang: 'vi',
    nowMs,
  });
  assert.equal(dec09DayRes.periodTotal, 8);
  assert.equal(dec09DayRes.chartPoints[1].current, 8);
});
