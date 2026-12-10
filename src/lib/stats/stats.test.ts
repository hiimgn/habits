import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeHabitGoalType, normalizeHabitRecord } from '../date';
import type { Habit, HabitEntry, HabitGoalType } from '../../types/habit';
import {
  classifyHabitStatGroup,
  computeHabitPeriodStats,
  computeOverviewPeriodStats,
  getHabitGoodness,
} from './index';

function makeHabit(overrides: Partial<Habit>): Habit {
  return {
    id: overrides.id ?? 'h1',
    name: overrides.name ?? 'Test Habit',
    type: overrides.type ?? 'count',
    section: overrides.section ?? 'daily',
    goalType: overrides.goalType ?? 'positive',
    target: overrides.target ?? 1,
    unit: overrides.unit ?? 'lần',
    weeklyDays: overrides.weeklyDays ?? [0, 1, 2, 3, 4, 5, 6],
    quitStartedAt: overrides.quitStartedAt ?? null,
    sortOrder: overrides.sortOrder ?? 0,
    archived: overrides.archived ?? false,
    createdAt: overrides.createdAt ?? '2025-01-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2025-01-01T00:00:00.000Z',
    deletedAt: overrides.deletedAt ?? null,
    ...overrides,
  };
}

function makeEntry(overrides: Partial<HabitEntry>): HabitEntry {
  const dateKey = overrides.dateKey ?? '2026-12-01';
  const occurredAt = overrides.occurredAt ?? `${dateKey}T10:00:00.000Z`;
  return {
    id: overrides.id ?? `e-${Math.random().toString(36).slice(2)}`,
    habitId: overrides.habitId ?? 'h1',
    dateKey,
    kind: overrides.kind ?? 'progress',
    value: overrides.value ?? 1,
    note: overrides.note ?? '',
    occurredAt,
    updatedAt: overrides.updatedAt ?? occurredAt,
    deletedAt: overrides.deletedAt ?? null,
    ...overrides,
  };
}

test('classifyHabitStatGroup & getHabitGoodness classify all tracking types accurately', () => {
  const binaryCheck = makeHabit({ type: 'count', goalType: 'positive', target: 1, unit: 'lần', goalPeriod: 'day' });
  const binaryNoUnit = makeHabit({ type: 'count', goalType: 'positive', target: 1, unit: '', goalPeriod: 'day' });
  const weeklyBinaryTarget = makeHabit({ type: 'count', goalType: 'positive', target: 1, unit: 'lần', goalPeriod: 'week' });
  const numericCount = makeHabit({ type: 'count', goalType: 'positive', target: 8, unit: 'cốc', goalPeriod: 'day' });
  const negativeCount = makeHabit({ type: 'count', goalType: 'negative', target: 1, unit: 'lần', goalPeriod: 'day' });
  const timerHabit = makeHabit({ type: 'timer', goalType: 'positive', target: 30, unit: 'phút' });
  const journalHabit = makeHabit({ type: 'journal', goalType: 'positive', target: 1, unit: 'lần' });
  const moodHabit = makeHabit({ type: 'mood', target: 100, unit: 'điểm' });
  const weightHabit = makeHabit({ type: 'weight', target: 65, unit: 'kg' });
  const quitHabit = makeHabit({ type: 'quit', target: 0, unit: 'ngày', quitStartedAt: '2026-11-01T00:00:00.000Z' });

  assert.equal(classifyHabitStatGroup(binaryCheck), 'binary');
  assert.equal(classifyHabitStatGroup(binaryNoUnit), 'binary');
  assert.equal(classifyHabitStatGroup(journalHabit), 'binary');
  assert.equal(classifyHabitStatGroup(weeklyBinaryTarget), 'cumulative');
  assert.equal(classifyHabitStatGroup(numericCount), 'cumulative');
  assert.equal(classifyHabitStatGroup(negativeCount), 'cumulative');
  assert.equal(classifyHabitStatGroup(timerHabit), 'cumulative');
  assert.equal(classifyHabitStatGroup(moodHabit), 'average');
  assert.equal(classifyHabitStatGroup(weightHabit), 'average');
  assert.equal(classifyHabitStatGroup(quitHabit), 'quit');

  assert.equal(getHabitGoodness(binaryCheck), 'higher');
  assert.equal(getHabitGoodness(moodHabit), 'higher');
  assert.equal(getHabitGoodness(negativeCount), 'lower');
  assert.equal(getHabitGoodness(quitHabit), 'lower');
  assert.equal(getHabitGoodness(weightHabit), 'neutral');
});

test('Case 1: Mid-month compares equal elapsed days (days 1..9 vs prev month days 1..9)', () => {
  const habit = makeHabit({ type: 'count', goalType: 'positive', target: 8, unit: 'cốc', createdAt: '2026-10-01T00:00:00.000Z' });
  const entries: HabitEntry[] = [
    // Current Dec 1..9: total = 15
    makeEntry({ dateKey: '2026-12-01', value: 5 }),
    makeEntry({ dateKey: '2026-12-09', value: 10 }),
    // Prev Nov 1..9: total = 11 (days 10..30 should NOT count toward fair comparison!)
    makeEntry({ dateKey: '2026-11-02', value: 4 }),
    makeEntry({ dateKey: '2026-11-09', value: 7 }),
    makeEntry({ dateKey: '2026-11-15', value: 100 }),
    makeEntry({ dateKey: '2026-11-28', value: 200 }),
  ];

  const stats = computeHabitPeriodStats(habit, entries, {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });

  assert.equal(stats.headlineNumeric, 15);
  assert.equal(stats.comparison.hasPreviousData, true);
  // 15 - 11 = +4 (ignoring Nov 15 & Nov 28!)
  assert.equal(stats.comparison.delta, 4);
  assert.equal(stats.comparison.direction, 'up');
  assert.equal(stats.comparison.sentiment, 'positive');
  assert.equal(stats.comparison.formattedText, '▲ +4 cốc so với tháng trước');
  // Future days in Dec (day 10..31) must be null, prev days beyond day 9 must also be null
  const dec9 = stats.chartPoints.find((p) => p.label === '9');
  const dec15 = stats.chartPoints.find((p) => p.label === '15');
  assert.equal(dec9?.current, 10);
  assert.equal(dec9?.previous, 7);
  assert.equal(dec15?.current, null);
  assert.equal(dec15?.previous, null);
});

test('Case 2: Missing previous period data hides delta/previous curve and displays notice', () => {
  const habit = makeHabit({ type: 'timer', target: 30, unit: 'phút', createdAt: '2026-12-01T00:00:00.000Z' });
  const entries = [makeEntry({ dateKey: '2026-12-05', value: 45 })];

  const stats = computeHabitPeriodStats(habit, entries, {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });

  assert.equal(stats.comparison.hasComparisonPeriod, true);
  assert.equal(stats.comparison.hasPreviousData, false);
  assert.equal(stats.comparison.delta, null);
  assert.equal(stats.comparison.formattedText, 'Chưa có dữ liệu kỳ trước');
  assert.ok(stats.chartPoints.every((p) => p.previous === null));
});

test('Case 3: 31-day month vs 30-day month comparison (full completed & 31st day cap)', () => {
  const habit = makeHabit({ type: 'count', target: 5, unit: 'trang', createdAt: '2026-01-01T00:00:00.000Z' });
  const entries = [
    makeEntry({ dateKey: '2026-04-30', value: 10 }),
    makeEntry({ dateKey: '2026-05-01', value: 6 }),
    makeEntry({ dateKey: '2026-05-31', value: 12 }),
  ];

  // Viewing full May (today = June 5) vs full April
  const completedStats = computeHabitPeriodStats(habit, entries, {
    period: 'month',
    anchorKey: '2026-05-15',
    todayKey: '2026-06-05',
    lang: 'vi',
  });
  assert.equal(completedStats.headlineNumeric, 18);
  assert.equal(completedStats.comparison.delta, 8); // 18 - 10

  // Viewing partial May on May 31st vs April 1..30 (no April 31 point)
  const partial31Stats = computeHabitPeriodStats(habit, entries, {
    period: 'month',
    anchorKey: '2026-05-31',
    todayKey: '2026-05-31',
    lang: 'vi',
  });
  assert.equal(partial31Stats.bounds.prevBounds?.evalEndKey, '2026-04-30');
  const day31Point = partial31Stats.chartPoints.find((p) => p.label === '31');
  assert.equal(day31Point?.current, 12);
  assert.equal(day31Point?.previous, null);
});

test('Case 4: Leap year (2024-02-29) year bounds clamp previous year safely to 2023-02-28', () => {
  const habit = makeHabit({ type: 'count', target: 1, unit: 'lần', createdAt: '2023-01-01T00:00:00.000Z' });
  const entries = [
    makeEntry({ dateKey: '2023-02-28', value: 1 }),
    makeEntry({ dateKey: '2023-03-01', value: 1 }),
    makeEntry({ dateKey: '2024-02-28', value: 1 }),
    makeEntry({ dateKey: '2024-02-29', value: 1 }),
  ];

  const stats = computeHabitPeriodStats(habit, entries, {
    period: 'year',
    anchorKey: '2024-02-29',
    todayKey: '2024-02-29',
    lang: 'vi',
  });

  assert.equal(stats.bounds.prevBounds?.evalEndKey, '2023-02-28');
  assert.equal(stats.headlineNumeric, 2); // 2024-02-28 + 2024-02-29
  assert.equal(stats.comparison.delta, 1); // 2 - 1 (2023-03-01 excluded!)
});

test('Case 5: Week spanning two months compares Mon..Wed vs previous Mon..Wed across month boundary', () => {
  // Dec 2026: Mon 2026-11-30 .. Wed 2026-12-02 vs Mon 2026-11-23 .. Wed 2026-11-25
  const habit = makeHabit({ type: 'count', target: 10, unit: 'pages', createdAt: '2026-10-01T00:00:00.000Z' });
  const entries = [
    makeEntry({ dateKey: '2026-11-30', value: 10 }),
    makeEntry({ dateKey: '2026-12-02', value: 5 }),
    makeEntry({ dateKey: '2026-11-23', value: 8 }),
    makeEntry({ dateKey: '2026-11-26', value: 50 }), // Thu of prev week — should NOT count when today is Wed!
  ];

  const stats = computeHabitPeriodStats(habit, entries, {
    period: 'week',
    anchorKey: '2026-12-02',
    todayKey: '2026-12-02',
    lang: 'en',
  });

  assert.equal(stats.bounds.startKey, '2026-11-30');
  assert.equal(stats.bounds.prevBounds?.startKey, '2026-11-23');
  assert.equal(stats.bounds.prevBounds?.evalEndKey, '2026-11-25');
  assert.equal(stats.headlineNumeric, 15);
  assert.equal(stats.comparison.delta, 7); // 15 - 8
  assert.equal(stats.comparison.formattedText, '▲ +7 pages vs previous week');
});

test('Case 6: dayRolloverHour attributes early-morning logs cleanly to previous day when rollover >= hour', () => {
  const habit = makeHabit({ type: 'timer', target: 20, unit: 'phút', createdAt: '2026-12-01T00:00:00.000Z' });
  // 01:30 local time on 2026-12-09
  const earlyLocal = new Date(2026, 11, 9, 1, 30, 0);
  const entry = makeEntry({
    id: 'real-early',
    dateKey: `${earlyLocal.getFullYear()}-${String(earlyLocal.getMonth() + 1).padStart(2, '0')}-${String(earlyLocal.getDate()).padStart(2, '0')}`,
    occurredAt: earlyLocal.toISOString(),
    hasTime: true,
    value: 25,
  });

  const statsRollover3 = computeHabitPeriodStats(habit, [entry], {
    period: 'day',
    anchorKey: '2026-12-08',
    todayKey: '2026-12-08',
    dayRolloverHour: 3,
    lang: 'vi',
  });
  assert.equal(statsRollover3.headlineNumeric, 25);

  const statsRollover0 = computeHabitPeriodStats(habit, [entry], {
    period: 'day',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    dayRolloverHour: 0,
    lang: 'vi',
  });
  assert.equal(statsRollover0.headlineNumeric, 25);
});

test('Case 7: Goodness & neutral delta semantics (weight always neutral, negative goal reduction is positive)', () => {
  // Weight loss (-2 kg) and weight gain (+2 kg) MUST BOTH be neutral sentiment
  const weightHabit = makeHabit({ type: 'weight', target: 65, unit: 'kg', createdAt: '2026-10-01T00:00:00.000Z' });
  const weightLossEntries = [
    makeEntry({ kind: 'measure', dateKey: '2026-11-05', value: 70 }),
    makeEntry({ kind: 'measure', dateKey: '2026-12-05', value: 68 }),
  ];
  const lossStats = computeHabitPeriodStats(weightHabit, weightLossEntries, {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(lossStats.comparison.direction, 'down');
  assert.equal(lossStats.comparison.sentiment, 'neutral');
  assert.equal(lossStats.comparison.formattedText, '▼ −2 kg so với tháng trước');

  const weightGainEntries = [
    makeEntry({ kind: 'measure', dateKey: '2026-11-05', value: 65 }),
    makeEntry({ kind: 'measure', dateKey: '2026-12-05', value: 67 }),
  ];
  const gainStats = computeHabitPeriodStats(weightHabit, weightGainEntries, {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(gainStats.comparison.direction, 'up');
  assert.equal(gainStats.comparison.sentiment, 'neutral');

  // Negative goal count (e.g. cups of coffee): reducing from 6 to 2 => down arrow AND positive green sentiment
  const negHabit = makeHabit({ type: 'count', goalType: 'negative', target: 2, unit: 'cốc', createdAt: '2026-10-01T00:00:00.000Z' });
  const negEntries = [
    makeEntry({ dateKey: '2026-11-03', value: 6 }),
    makeEntry({ dateKey: '2026-12-03', value: 2 }),
  ];
  const negStats = computeHabitPeriodStats(negHabit, negEntries, {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(negStats.comparison.direction, 'down');
  assert.equal(negStats.comparison.sentiment, 'positive');
  assert.equal(negStats.comparison.formattedText, '▼ −4 cốc so với tháng trước');
});

test('Case 8: Average group averages multiple logs per day & computes weight period change cleanly', () => {
  const weightHabit = makeHabit({ type: 'weight', target: 65, unit: 'kg', createdAt: '2026-11-01T00:00:00.000Z' });
  const entries = [
    makeEntry({ kind: 'measure', dateKey: '2026-12-02', occurredAt: '2026-12-02T07:00:00.000Z', value: 70 }),
    makeEntry({ kind: 'measure', dateKey: '2026-12-02', occurredAt: '2026-12-02T20:00:00.000Z', value: 72 }), // day avg = 71, NOT 142
    makeEntry({ kind: 'measure', dateKey: '2026-12-08', occurredAt: '2026-12-08T08:00:00.000Z', value: 68 }),
  ];

  const stats = computeHabitPeriodStats(weightHabit, entries, {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });

  // Mean of (70, 72, 68) = 70 (not summed 210)
  assert.equal(stats.headlineValue, '70');
  assert.equal(stats.headlineNumeric, 70);
  assert.ok(stats.yAxisDomain && stats.yAxisDomain[0] > 0, 'Weight chart Y axis does not start at 0');
  const day2 = stats.chartPoints.find((p) => p.label === '2');
  assert.equal(day2?.current, 71);
  const latestKpi = stats.kpis.find((k) => k.id === 'latest');
  const hiLoKpi = stats.kpis.find((k) => k.id === 'high-low');
  const changeKpi = stats.kpis.find((k) => k.id === 'period-change');
  assert.equal(latestKpi?.value, '68 kg');
  assert.equal(hiLoKpi?.value, '72 / 68');
  assert.equal(changeKpi?.value, '−2 kg');
  assert.equal(changeKpi?.sentiment, 'neutral');
});

test('Case 9: Quit resets (fewer = positive), All history > 24 months groups by year, and Most missed weekday threshold', () => {
  const quitHabit = makeHabit({
    type: 'quit',
    target: 0,
    unit: 'ngày',
    quitStartedAt: '2026-11-25T00:00:00.000Z',
    createdAt: '2026-10-01T00:00:00.000Z',
  });
  const quitEntries = [
    makeEntry({ kind: 'reset', dateKey: '2026-11-03', previousQuitStart: '2026-10-20T00:00:00.000Z', value: 1209600 }),
    makeEntry({ kind: 'reset', dateKey: '2026-11-05', previousQuitStart: '2026-11-03T00:00:00.000Z', value: 172800 }),
    makeEntry({ kind: 'reset', dateKey: '2026-12-04', previousQuitStart: '2026-11-05T00:00:00.000Z', value: 2505600 }),
  ];
  const quitStats = computeHabitPeriodStats(quitHabit, quitEntries, {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(quitStats.headlineNumeric, 1);
  assert.equal(quitStats.comparison.delta, -1); // 1 reset vs 2 resets in Nov 1..9
  assert.equal(quitStats.comparison.sentiment, 'positive');
  assert.equal(quitStats.chartKind, 'bar');

  const subDayQuitHabit = makeHabit({
    type: 'quit',
    target: 0,
    unit: 'ngày',
    quitStartedAt: '2026-12-09T02:57:15.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
  });
  const subDayStats = computeHabitPeriodStats(subDayQuitHabit, [], {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    nowMs: new Date('2026-12-09T10:00:00.000Z').getTime(),
    lang: 'vi',
  });
  const subDayCurrentKpi = subDayStats.kpis.find((k) => k.id === 'quit-current');
  assert.equal(subDayCurrentKpi?.value, '7h 02m 45s');
  assert.equal(subDayCurrentKpi?.ariaLabel, '7 giờ 2 phút 45 giây');

  // > 24 months history groups into yearly bars for binary/cumulative
  const longHabit = makeHabit({
    type: 'journal',
    target: 1,
    unit: 'lần',
    createdAt: '2023-06-01T00:00:00.000Z',
  });
  const allStats = computeHabitPeriodStats(
    longHabit,
    [makeEntry({ habitId: 'journal-free-note', dateKey: '2024-01-10', kind: 'note', value: 0, note: 'hi' })],
    {
      period: 'all',
      anchorKey: '2026-12-09',
      todayKey: '2026-12-09',
      lang: 'vi',
    },
  );
  assert.equal(allStats.chartKind, 'bar');
  assert.ok(allStats.chartPoints.every((p) => p.label.length === 4)); // YYYY buckets
  const missedKpi = allStats.kpis.find((k) => k.id === 'most-missed');
  assert.ok(missedKpi && missedKpi.value !== '—');

  // < 14 days shows need more data
  const newBinary = makeHabit({ type: 'count', goalType: 'positive', target: 1, unit: 'lần', createdAt: '2026-12-01T00:00:00.000Z' });
  const shortStats = computeHabitPeriodStats(newBinary, [makeEntry({ dateKey: '2026-12-02', value: 1 })], {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(shortStats.kpis.find((k) => k.id === 'most-missed')?.value, '—');

  // Overview excludes archived habits
  const archived = makeHabit({ id: 'h-arch', archived: true });
  const ov = computeOverviewPeriodStats([newBinary, archived], [makeEntry({ habitId: 'h-arch', dateKey: '2026-12-05', value: 1 })], {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(ov.habitRows.length, 1);
  assert.equal(ov.habitRows[0].habit.id, 'h1');
});

test('Case 10: Legacy goalType "none" coerces safely to positive without losing entries, plus Mood/Weight Day ref & negative worsening', () => {
  assert.equal(normalizeHabitGoalType('none'), 'positive');
  const legacyHabit = makeHabit({
    type: 'count',
    goalType: 'none' as unknown as HabitGoalType,
    target: 0,
    unit: 'lần',
    createdAt: '2026-11-01T00:00:00.000Z',
  });
  const coerced = normalizeHabitRecord(legacyHabit);
  assert.equal(coerced.goalType, 'positive');
  assert.equal(coerced.target, 1);

  const legacyEntries = [
    makeEntry({ dateKey: '2026-12-01', value: 2 }),
    makeEntry({ dateKey: '2026-12-05', value: 1 }),
  ];
  const coercedStats = computeHabitPeriodStats(coerced, legacyEntries, {
    period: 'month',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(coercedStats.group, 'binary');
  assert.equal(coercedStats.headlineNumeric, 2);

  // Mood & Weight Day view hides chart and renders neutral yesterday reference (0–100 scale + legacy 1..5 normalization)
  const moodHabit = makeHabit({ type: 'mood', target: 100, unit: '' });
  const moodDay = computeHabitPeriodStats(
    moodHabit,
    [
      makeEntry({ kind: 'measure', dateKey: '2026-12-08', value: 75, valueScale: 100 }),
      makeEntry({ kind: 'measure', dateKey: '2026-12-09', value: 85, valueScale: 100 }),
    ],
    { period: 'day', anchorKey: '2026-12-09', todayKey: '2026-12-09', lang: 'vi' },
  );
  assert.equal(moodDay.chartKind, 'none');
  assert.equal(moodDay.headlineValue, '85');
  assert.equal(moodDay.dayReferenceText, 'Hôm qua: 75 / 100');

  const legacyMoodDay = computeHabitPeriodStats(
    moodHabit,
    [
      makeEntry({ kind: 'measure', dateKey: '2026-12-08', value: 4 }),
      makeEntry({ kind: 'measure', dateKey: '2026-12-09', value: 5 }),
    ],
    { period: 'day', anchorKey: '2026-12-09', todayKey: '2026-12-09', lang: 'vi' },
  );
  assert.equal(legacyMoodDay.headlineValue, '90');
  assert.equal(legacyMoodDay.dayReferenceText, 'Hôm qua: 70 / 100');

  // Negative goal worsening (2 -> 5): up arrow AND negative red sentiment; unchanged (4 -> 4): neutral
  const negHabit = makeHabit({ type: 'count', goalType: 'negative', target: 2, unit: 'cốc', createdAt: '2026-10-01T00:00:00.000Z' });
  const worsenStats = computeHabitPeriodStats(
    negHabit,
    [
      makeEntry({ dateKey: '2026-11-03', value: 2 }),
      makeEntry({ dateKey: '2026-12-03', value: 5 }),
    ],
    { period: 'month', anchorKey: '2026-12-09', todayKey: '2026-12-09', lang: 'vi' },
  );
  assert.equal(worsenStats.comparison.direction, 'up');
  assert.equal(worsenStats.comparison.sentiment, 'negative');
  assert.equal(worsenStats.comparison.formattedText, '▲ +3 cốc so với tháng trước');

  const unchangedStats = computeHabitPeriodStats(
    negHabit,
    [
      makeEntry({ dateKey: '2026-11-03', value: 4 }),
      makeEntry({ dateKey: '2026-12-03', value: 4 }),
    ],
    { period: 'month', anchorKey: '2026-12-09', todayKey: '2026-12-09', lang: 'vi' },
  );
  assert.equal(unchangedStats.comparison.direction, 'flat');
  assert.equal(unchangedStats.comparison.sentiment, 'neutral');
  assert.equal(unchangedStats.comparison.formattedText, 'Không đổi so với tháng trước');
});
