import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatFullMonthYear,
  formatMonthYearComma,
  formatRelativeDateTitle,
  formatTimeHHmm,
  formatWeekHeaderSubtitle,
  getEffectiveDateKey,
  getMondayWeekDays,
  getMonthPickTarget,
} from './date';

test('formatRelativeDateTitle returns Vietnamese relative labels and short weekday date', () => {
  assert.equal(formatRelativeDateTitle('2026-12-09', '2026-12-09', 'vi'), 'Hôm nay');
  assert.equal(formatRelativeDateTitle('2026-12-08', '2026-12-09', 'vi'), 'Hôm qua');
  assert.equal(formatRelativeDateTitle('2026-12-10', '2026-12-09', 'vi'), 'Ngày mai');
  assert.equal(formatRelativeDateTitle('2026-12-07', '2026-12-09', 'vi'), 'T2, 7 Thg 12');
  assert.equal(formatRelativeDateTitle('2026-12-06', '2026-12-09', 'vi'), 'CN, 6 Thg 12');
  assert.equal(formatRelativeDateTitle('2025-12-07', '2026-12-09', 'vi'), 'CN, 7 Thg 12, 2025');
});

test('formatRelativeDateTitle returns English relative labels and short weekday date', () => {
  assert.equal(formatRelativeDateTitle('2026-12-09', '2026-12-09', 'en'), 'Today');
  assert.equal(formatRelativeDateTitle('2026-12-08', '2026-12-09', 'en'), 'Yesterday');
  assert.equal(formatRelativeDateTitle('2026-12-10', '2026-12-09', 'en'), 'Tomorrow');
  assert.equal(formatRelativeDateTitle('2026-12-07', '2026-12-09', 'en'), 'Mon, Dec 7');
  assert.equal(formatRelativeDateTitle('2025-12-07', '2026-12-09', 'en'), 'Sun, Dec 7, 2025');
});

test('formatRelativeDateTitle respects dayRolloverHour', () => {
  // 02:30 on Dec 9 with rollover at 04:00 is still effective Dec 8
  const earlyMorning = new Date(2026, 11, 9, 2, 30, 0);
  const effToday = getEffectiveDateKey(earlyMorning, 4);
  assert.equal(effToday, '2026-12-08');
  assert.equal(formatRelativeDateTitle('2026-12-08', effToday, 'vi'), 'Hôm nay');
  assert.equal(formatRelativeDateTitle('2026-12-07', effToday, 'vi'), 'Hôm qua');
  assert.equal(formatRelativeDateTitle('2026-12-09', effToday, 'vi'), 'Ngày mai');
});

test('formatWeekHeaderSubtitle shows month/year within same month and date range across 2 months', () => {
  // Week of 2026-12-07..2026-12-13 (all in December)
  const decWeek = getMondayWeekDays('2026-12-09');
  assert.equal(formatWeekHeaderSubtitle(decWeek, 'vi'), 'Tháng 12, 2026');
  assert.equal(formatWeekHeaderSubtitle(decWeek, 'en'), 'December 2026');

  // Week of 2026-11-30..2026-12-06 (spans Nov -> Dec)
  const crossMonthWeek = getMondayWeekDays('2026-12-02');
  assert.equal(formatWeekHeaderSubtitle(crossMonthWeek, 'vi'), '30 Thg 11 – 6 Thg 12');
  assert.equal(formatWeekHeaderSubtitle(crossMonthWeek, 'en'), 'Nov 30 – Dec 6');
});

test('formatMonthYearComma formats comma title and formatFullMonthYear omits comma', () => {
  assert.equal(formatMonthYearComma(2026, 11, 'vi'), 'Tháng 12, 2026');
  assert.equal(formatMonthYearComma(2026, 0, 'vi'), 'Tháng 1, 2026');
  assert.equal(formatMonthYearComma(2026, 11, 'en'), 'December 2026');

  assert.equal(formatFullMonthYear(2026, 10, 'vi'), 'Tháng 11 2026');
  assert.equal(formatFullMonthYear(2026, 11, 'vi'), 'Tháng 12 2026');
  assert.equal(formatFullMonthYear(2026, 0, 'vi'), 'Tháng 1 2026');
  assert.equal(formatFullMonthYear(2026, 10, 'en'), 'November 2026');
});

test('getMonthPickTarget selects todayKey for current month, day 1 otherwise, and flags unchanged month', () => {
  const todayKey = '2026-12-11';

  // Jump from Nov 2026 into Dec 2026 (current month) -> picks todayKey
  assert.deepEqual(getMonthPickTarget(todayKey, 2026, 10, 2026, 11), {
    year: 2026,
    month0: 11,
    selectedDateKey: '2026-12-11',
    changed: true,
  });

  // Jump from Dec 2026 into Jan 2027 -> picks 1st of Jan 2027
  assert.deepEqual(getMonthPickTarget(todayKey, 2026, 11, 2027, 0), {
    year: 2027,
    month0: 0,
    selectedDateKey: '2027-01-01',
    changed: true,
  });

  // Re-pick currently viewed month -> changed is false
  assert.equal(getMonthPickTarget(todayKey, 2026, 10, 2026, 10).changed, false);
});

test('formatTimeHHmm formats ISO timestamp or returns null', () => {
  assert.equal(formatTimeHHmm(null), null);
  assert.equal(formatTimeHHmm('invalid'), null);
  const d = new Date(2026, 11, 9, 8, 5, 0);
  assert.equal(formatTimeHHmm(d.toISOString()), '08:05');
});
