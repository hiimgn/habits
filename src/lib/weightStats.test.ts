import assert from 'node:assert/strict';
import test from 'node:test';
import { composeLocalTimestamp, createWeightEntry, deleteWeightEntry } from './measureRecords';
import {
  UNICODE_MINUS,
  computeWeightMiniSparkline,
  computeWeightStats,
  formatMeasureNumber,
  formatRelativeDaysLabel,
  formatWeightDisplay,
  shiftMeasurePeriodAnchor,
} from './weightStats';
import type { HabitEntry } from '@/types/habit';

function makeWeight(
  id: string,
  dateKey: string,
  hour: number,
  minute: number,
  value: number,
  options: { dayRolloverHour?: number; deletedAt?: string | null; habitId?: string } = {},
): HabitEntry {
  const ts = composeLocalTimestamp(dateKey, hour, minute);
  const base = createWeightEntry({
    id,
    habitId: options.habitId ?? 'h-weight',
    value,
    timestamp: ts,
    dayRolloverHour: options.dayRolloverHour ?? 0,
  });
  return options.deletedAt ? { ...base, deletedAt: options.deletedAt } : base;
}

test('1. same-day multiple entries: week/month take last record of day, day chart plots all entries chronologically', () => {
  const todayKey = '2026-12-10';
  const entries: HabitEntry[] = [
    makeWeight('w1', '2026-12-08', 7, 15, 65.0),
    makeWeight('w2', '2026-12-08', 21, 30, 66.2),
    makeWeight('w3', '2026-12-10', 8, 0, 65.4),
    makeWeight('w4', '2026-12-10', 19, 45, 65.8),
  ];

  // Week view: Dec 7..13 (Mon..Sun). Dec 8 takes 66.2, Dec 10 takes 65.8
  const weekStats = computeWeightStats({
    entries,
    habitId: 'h-weight',
    period: 'week',
    anchorDateKey: todayKey,
    todayKey,
    targetKg: null,
    lang: 'vi',
  });
  const dec08 = weekStats.chartPoints.find((p) => p.key === '2026-12-08');
  const dec10 = weekStats.chartPoints.find((p) => p.key === '2026-12-10');
  const dec09 = weekStats.chartPoints.find((p) => p.key === '2026-12-09');
  assert.equal(dec08?.value, 66.2);
  assert.equal(dec10?.value, 65.8);
  assert.equal(dec09?.value, null);
  // Stats compute across all 4 records in period
  assert.equal(weekStats.periodRecordsCount, 4);
  assert.equal(weekStats.avg, 65.6);
  assert.equal(weekStats.min, 65.0);
  assert.equal(weekStats.max, 66.2);

  // Month view: Dec 2026
  const monthStats = computeWeightStats({
    entries,
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: todayKey,
    todayKey,
    targetKg: null,
    lang: 'vi',
  });
  assert.equal(monthStats.chartPoints.length, 31);
  assert.equal(monthStats.chartPoints.find((p) => p.key === '2026-12-08')?.value, 66.2);
  assert.equal(monthStats.chartPoints.find((p) => p.key === '2026-12-10')?.value, 65.8);

  // Day view on 2026-12-10: both entries plotted in time order
  const dayStats = computeWeightStats({
    entries,
    habitId: 'h-weight',
    period: 'day',
    anchorDateKey: '2026-12-10',
    todayKey,
    targetKg: null,
    lang: 'vi',
  });
  assert.deepEqual(
    dayStats.chartPoints.map((p) => [p.label, p.value]),
    [
      ['08:00', 65.4],
      ['19:45', 65.8],
    ],
  );
});

test('2. empty period returns null stats, formatted "—", and hasPeriodData false while keeping overall current', () => {
  const entries: HabitEntry[] = [makeWeight('w1', '2026-11-15', 7, 0, 68.5)];

  const emptyMonth = computeWeightStats({
    entries,
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 65,
    lang: 'vi',
  });

  assert.equal(emptyMonth.hasAnyRecords, true);
  assert.equal(emptyMonth.hasPeriodData, false);
  assert.equal(emptyMonth.avg, null);
  assert.equal(emptyMonth.min, null);
  assert.equal(emptyMonth.max, null);
  assert.equal(emptyMonth.delta, null);
  assert.equal(emptyMonth.formattedAvg, '—');
  assert.equal(emptyMonth.formattedMin, '—');
  assert.equal(emptyMonth.formattedMax, '—');
  assert.equal(emptyMonth.deltaText, '—');
  // Current weight stays independent of viewed period
  assert.equal(emptyMonth.current?.value, 68.5);
  assert.equal(emptyMonth.current?.formattedWithUnit, '68,5 kg');
});

test('3. period delta compares last in period vs last strictly before period, and all-time uses last minus first', () => {
  const entries: HabitEntry[] = [
    makeWeight('w1', '2025-12-20', 8, 0, 72.0),
    makeWeight('w2', '2026-11-28', 8, 0, 70.0), // last before Dec 2026
    makeWeight('w3', '2026-12-03', 8, 0, 69.2),
    makeWeight('w4', '2026-12-10', 8, 0, 68.5),
  ];

  // Dec 2026: last in Dec (68.5) - last before Dec (70.0) = -1.5
  const decStats = computeWeightStats({
    entries,
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 65,
    lang: 'vi',
  });
  assert.equal(decStats.delta, -1.5);
  assert.equal(decStats.deltaText, `↓ ${UNICODE_MINUS}1,5 kg`);

  // Dec 2025 has no prior record before Dec 2025 -> delta null ("—")
  const dec2025Stats = computeWeightStats({
    entries,
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2025-12-20',
    todayKey: '2026-12-10',
    targetKg: 65,
    lang: 'vi',
  });
  assert.equal(dec2025Stats.delta, null);
  assert.equal(dec2025Stats.deltaText, '—');

  // All time: last (68.5) - first (72.0) = -3.5
  const allStats = computeWeightStats({
    entries,
    habitId: 'h-weight',
    period: 'all',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 65,
    lang: 'vi',
  });
  assert.equal(allStats.delta, -3.5);
  assert.equal(allStats.deltaText, `↓ ${UNICODE_MINUS}3,5 kg`);
  assert.deepEqual(
    allStats.chartPoints.map((p) => [p.label, p.value]),
    [
      ['2025', 72],
      ['2026', 68.5],
    ],
  );
});

test('4. delta sentiment reflects lose goal, gain goal, zero change, and no-goal neutral rule', () => {
  // Lose goal: initial 70, target 65
  const loseDrop = computeWeightStats({
    entries: [makeWeight('a', '2026-11-30', 8, 0, 70), makeWeight('b', '2026-12-05', 8, 0, 68.5)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-05',
    todayKey: '2026-12-10',
    targetKg: 65,
  });
  assert.equal(loseDrop.deltaSentiment, 'good');

  const loseGain = computeWeightStats({
    entries: [makeWeight('a', '2026-11-30', 8, 0, 70), makeWeight('b', '2026-12-05', 8, 0, 71.2)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-05',
    todayKey: '2026-12-10',
    targetKg: 65,
  });
  assert.equal(loseGain.deltaSentiment, 'bad');

  // Gain goal: initial 50, target 58
  const gainUp = computeWeightStats({
    entries: [makeWeight('a', '2026-11-30', 8, 0, 50), makeWeight('b', '2026-12-05', 8, 0, 52)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-05',
    todayKey: '2026-12-10',
    targetKg: 58,
  });
  assert.equal(gainUp.deltaSentiment, 'good');
  assert.equal(gainUp.deltaText, '↑ +2 kg');

  const gainDown = computeWeightStats({
    entries: [makeWeight('a', '2026-11-30', 8, 0, 50), makeWeight('b', '2026-12-05', 8, 0, 49.5)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-05',
    todayKey: '2026-12-10',
    targetKg: 58,
  });
  assert.equal(gainDown.deltaSentiment, 'bad');

  // Zero delta -> neutral
  const flat = computeWeightStats({
    entries: [makeWeight('a', '2026-11-30', 8, 0, 70), makeWeight('b', '2026-12-05', 8, 0, 70)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-05',
    todayKey: '2026-12-10',
    targetKg: 65,
  });
  assert.equal(flat.deltaSentiment, 'neutral');
  assert.equal(flat.deltaText, '0 kg');

  // No goal enabled -> always neutral
  const noGoal = computeWeightStats({
    entries: [makeWeight('a', '2026-11-30', 8, 0, 70), makeWeight('b', '2026-12-05', 8, 0, 68)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-05',
    todayKey: '2026-12-10',
    targetKg: null,
  });
  assert.equal(noGoal.deltaSentiment, 'neutral');
});

test('5. goal progress handles lose/gain, wrong direction (0%), reached/overshot (100%), and single-record (0%)', () => {
  // Single record -> 0%
  const single = computeWeightStats({
    entries: [makeWeight('s1', '2026-12-01', 8, 0, 70)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 65,
  });
  assert.equal(single.goalProgress?.progressPct, 0);
  assert.equal(single.goalProgress?.isReached, false);

  // Lose halfway (70 -> 67.5 toward 65 = 50%)
  const halfLose = computeWeightStats({
    entries: [makeWeight('a', '2026-12-01', 8, 0, 70), makeWeight('b', '2026-12-05', 8, 0, 67.5)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 65,
  });
  assert.equal(halfLose.goalProgress?.progressPct, 50);
  assert.equal(halfLose.goalProgress?.remainingKg, 2.5);
  assert.equal(halfLose.goalProgress?.isReached, false);

  // Wrong direction (70 -> 72 when target is 65) -> 0%
  const wrongLose = computeWeightStats({
    entries: [makeWeight('a', '2026-12-01', 8, 0, 70), makeWeight('b', '2026-12-05', 8, 0, 72)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 65,
  });
  assert.equal(wrongLose.goalProgress?.progressPct, 0);
  assert.equal(wrongLose.goalProgress?.isReached, false);

  // Overshot goal (70 -> 64.2 when target is 65) -> 100% + isReached true
  const reachedLose = computeWeightStats({
    entries: [makeWeight('a', '2026-12-01', 8, 0, 70), makeWeight('b', '2026-12-05', 8, 0, 64.2)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 65,
  });
  assert.equal(reachedLose.goalProgress?.progressPct, 100);
  assert.equal(reachedLose.goalProgress?.isReached, true);

  // Gain progress (50 -> 54 toward 58 = 50%) & wrong direction (49 -> 0%)
  const halfGain = computeWeightStats({
    entries: [makeWeight('a', '2026-12-01', 8, 0, 50), makeWeight('b', '2026-12-05', 8, 0, 54)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 58,
  });
  assert.equal(halfGain.goalProgress?.direction, 'gain');
  assert.equal(halfGain.goalProgress?.progressPct, 50);

  const reachedGain = computeWeightStats({
    entries: [makeWeight('a', '2026-12-01', 8, 0, 50), makeWeight('b', '2026-12-05', 8, 0, 59)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 58,
  });
  assert.equal(reachedGain.goalProgress?.progressPct, 100);
  assert.equal(reachedGain.goalProgress?.isReached, true);
});

test('6. soft-deleted entries (deletedAt) are completely ignored', () => {
  const active = makeWeight('w1', '2026-12-05', 8, 0, 66.0);
  const softDeleted = deleteWeightEntry(makeWeight('w2', '2026-12-10', 8, 0, 79.9));

  const stats = computeWeightStats({
    entries: [active, softDeleted],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: null,
  });

  assert.equal(stats.periodRecordsCount, 1);
  assert.equal(stats.current?.value, 66);
  assert.equal(stats.avg, 66);
});

test('7. dayRolloverHour shifts 01:30 entry cleanly into prior day/week/month', () => {
  // Dec 1 2026 01:30 local with dayRolloverHour=3 -> belongs to 2026-11-30 (November)!
  const lateNight = makeWeight('late', '2026-12-01', 1, 30, 68.4, { dayRolloverHour: 3 });

  const novStats = computeWeightStats({
    entries: [lateNight],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-11-15',
    todayKey: '2026-12-10',
    targetKg: null,
    dayRolloverHour: 3,
  });
  assert.equal(novStats.periodRecordsCount, 1);
  assert.equal(novStats.chartPoints.find((p) => p.key === '2026-11-30')?.value, 68.4);

  const decStats = computeWeightStats({
    entries: [lateNight],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: null,
    dayRolloverHour: 3,
  });
  assert.equal(decStats.periodRecordsCount, 0);
});

test('8. period bounds, year last-of-month series, navigation clamping (no future), and 30-day sparkline', () => {
  const todayKey = '2026-12-10';
  // Cannot shift forward into future week/month/year/day
  assert.equal(shiftMeasurePeriodAnchor('day', todayKey, 1, todayKey), todayKey);
  assert.equal(shiftMeasurePeriodAnchor('week', todayKey, 1, todayKey), todayKey);
  assert.equal(shiftMeasurePeriodAnchor('month', todayKey, 1, todayKey), todayKey);
  assert.equal(shiftMeasurePeriodAnchor('year', todayKey, 1, todayKey), todayKey);

  // Can shift backward then back forward cleanly
  const prevMonth = shiftMeasurePeriodAnchor('month', todayKey, -1, todayKey);
  assert.equal(prevMonth.slice(0, 7), '2026-11');
  assert.equal(shiftMeasurePeriodAnchor('month', prevMonth, 1, todayKey), todayKey);

  // Year chart takes last record in each month
  const entries: HabitEntry[] = [
    makeWeight('m1-a', '2026-01-05', 8, 0, 72.0),
    makeWeight('m1-b', '2026-01-25', 8, 0, 71.0),
    makeWeight('m12-a', '2026-12-01', 8, 0, 68.0),
    makeWeight('m12-b', '2026-12-10', 8, 0, 67.5),
  ];
  const yearStats = computeWeightStats({
    entries,
    habitId: 'h-weight',
    period: 'year',
    anchorDateKey: todayKey,
    todayKey,
    targetKg: null,
    lang: 'vi',
  });
  assert.equal(yearStats.chartPoints.length, 12);
  assert.equal(yearStats.chartPoints[0].value, 71);
  assert.equal(yearStats.chartPoints[11].value, 67.5);
  assert.equal(yearStats.chartPoints[5].value, null);

  // Mini 30-day sparkline
  const spark = computeWeightMiniSparkline(entries, 'h-weight', todayKey, 30, 0);
  assert.equal(spark.points.length, 30);
  assert.equal(spark.nonNullPoints.length, 2);
  assert.equal(spark.min, 67.5);
  assert.equal(spark.max, 68);
});

test('9. localized number formatting and relative day labels follow vi/en & real minus rules', () => {
  assert.equal(formatMeasureNumber(51.0, 'vi'), '51');
  assert.equal(formatMeasureNumber(51.5, 'vi'), '51,5');
  assert.equal(formatMeasureNumber(51.5, 'en'), '51.5');
  assert.equal(formatMeasureNumber(-0.5, 'vi'), `${UNICODE_MINUS}0,5`);
  assert.equal(formatWeightDisplay(51.5, 'vi'), '51,5 kg');
  assert.equal(formatWeightDisplay(51, 'vi'), '51 kg');
  assert.equal(formatWeightDisplay(51.5, 'en'), '51.5 kg');

  assert.equal(formatRelativeDaysLabel('2026-12-10', '2026-12-10', 'vi'), 'hôm nay');
  assert.equal(formatRelativeDaysLabel('2026-12-09', '2026-12-10', 'vi'), 'hôm qua');
  assert.equal(formatRelativeDaysLabel('2026-12-06', '2026-12-10', 'vi'), '4 ngày trước');
  assert.equal(formatRelativeDaysLabel('2026-12-06', '2026-12-10', 'en'), '4 days ago');
});

test('10. target equal to initial weight (maintain) & completely empty records', () => {
  // Completely empty records across month and all
  const emptyAll = computeWeightStats({
    entries: [],
    habitId: 'h-weight',
    period: 'all',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 60,
    lang: 'vi',
  });
  assert.equal(emptyAll.hasAnyRecords, false);
  assert.equal(emptyAll.hasPeriodData, false);
  assert.equal(emptyAll.current, null);
  assert.equal(emptyAll.formattedAvg, '—');
  assert.equal(emptyAll.deltaText, '—');
  assert.equal(emptyAll.goalProgress?.initialKg, null);
  assert.equal(emptyAll.goalProgress?.progressPct, 0);

  // Target == initial with only 1 record -> 0% progress, maintain direction
  const oneAtTarget = computeWeightStats({
    entries: [makeWeight('w1', '2026-12-01', 8, 0, 60.0)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 60.0,
  });
  assert.equal(oneAtTarget.goalProgress?.direction, 'maintain');
  assert.equal(oneAtTarget.goalProgress?.progressPct, 0);
  assert.equal(oneAtTarget.goalProgress?.isReached, false);

  // Target == initial with >= 2 records and still at target -> 100% + isReached true
  const twoAtTarget = computeWeightStats({
    entries: [makeWeight('w1', '2026-12-01', 8, 0, 60.0), makeWeight('w2', '2026-12-09', 8, 0, 60.0)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 60.0,
  });
  assert.equal(twoAtTarget.goalProgress?.direction, 'maintain');
  assert.equal(twoAtTarget.goalProgress?.progressPct, 100);
  assert.equal(twoAtTarget.goalProgress?.isReached, true);
  assert.equal(twoAtTarget.goalProgress?.remainingKg, 0);

  // Target == initial with >= 2 records and drifted away -> 0% + isReached false
  const driftedMaintain = computeWeightStats({
    entries: [makeWeight('w1', '2026-12-01', 8, 0, 60.0), makeWeight('w2', '2026-12-09', 8, 0, 61.5)],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: 60.0,
  });
  assert.equal(driftedMaintain.goalProgress?.direction, 'maintain');
  assert.equal(driftedMaintain.goalProgress?.progressPct, 0);
  assert.equal(driftedMaintain.goalProgress?.isReached, false);
  assert.equal(driftedMaintain.goalProgress?.remainingKg, 1.5);
});

test('11. Mon-Sun week boundaries & localized period window labels', () => {
  // 2026-12-06 is Sunday, 2026-12-07 is Monday, 2026-12-13 is Sunday
  const sunPrev = makeWeight('sun-prev', '2026-12-06', 21, 0, 65.2);
  const monCurr = makeWeight('mon-curr', '2026-12-07', 8, 0, 64.8);
  const sunCurr = makeWeight('sun-curr', '2026-12-13', 20, 0, 64.5);

  const weekStats = computeWeightStats({
    entries: [sunPrev, monCurr, sunCurr],
    habitId: 'h-weight',
    period: 'week',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-13',
    targetKg: null,
    lang: 'vi',
  });

  assert.equal(weekStats.window.startKey, '2026-12-07');
  assert.equal(weekStats.window.endKey, '2026-12-13');
  assert.equal(weekStats.periodRecordsCount, 2); // excludes Dec 6 Sunday!
  assert.equal(weekStats.delta, -0.7); // 64.5 - 65.2
  assert.equal(weekStats.window.label, '7 – 13/12');

  const monthStats = computeWeightStats({
    entries: [sunPrev],
    habitId: 'h-weight',
    period: 'month',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: null,
    lang: 'vi',
  });
  assert.equal(monthStats.window.label, 'Tháng 12 2026');

  const dayStats = computeWeightStats({
    entries: [sunPrev],
    habitId: 'h-weight',
    period: 'day',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: null,
    lang: 'vi',
  });
  assert.equal(dayStats.window.label, '10/12/2026');

  const allStats = computeWeightStats({
    entries: [sunPrev],
    habitId: 'h-weight',
    period: 'all',
    anchorDateKey: '2026-12-10',
    todayKey: '2026-12-10',
    targetKg: null,
    lang: 'vi',
  });
  assert.equal(allStats.window.label, 'Toàn bộ thời gian');
});

