import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MOOD_CUSTOM_FACTORS_MAX,
  addCustomMoodFactor,
  formatMoodScoreDisplay,
  getMoodBand,
  getMoodBandLabel,
} from './mood';
import { composeLocalTimestamp, createMoodEntry, deleteWeightEntry } from './measureRecords';
import { computeMoodMiniSparkline, computeMoodStats, formatMoodRelativeTime } from './moodStats';
import type { Habit, HabitEntry } from '@/types/habit';

function makeMoodHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: overrides.id ?? 'h-mood',
    name: overrides.name ?? 'Tâm trạng',
    type: 'mood',
    section: 'other',
    target: 100,
    unit: '',
    weeklyDays: [0, 1, 2, 3, 4, 5, 6],
    goalPeriod: 'day',
    moodFactors: overrides.moodFactors ?? [],
    quitStartedAt: null,
    sortOrder: 0,
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

test('getMoodBand maps exact 0–100 boundary scores to the 5 bands in VI & EN', () => {
  const cases: Array<[number, string, string]> = [
    [0, 'Rất tệ', 'Terrible'],
    [20, 'Rất tệ', 'Terrible'],
    [21, 'Tệ', 'Bad'],
    [40, 'Tệ', 'Bad'],
    [41, 'Ổn', 'Okay'],
    [60, 'Ổn', 'Okay'],
    [61, 'Tốt', 'Good'],
    [80, 'Tốt', 'Good'],
    [81, 'Tuyệt vời', 'Great'],
    [100, 'Tuyệt vời', 'Great'],
  ];
  for (const [score, viLabel, enLabel] of cases) {
    assert.equal(getMoodBand(score).label.vi, viLabel);
    assert.equal(getMoodBandLabel(score, 'vi'), viLabel);
    assert.equal(getMoodBandLabel(score, 'en'), enLabel);
  }
  assert.equal(formatMoodScoreDisplay(70, 'vi'), '70 · Tốt');
  assert.equal(formatMoodScoreDisplay(90, 'en'), '90 · Great');
  assert.equal(formatMoodScoreDisplay(undefined, 'vi'), 'Chưa ghi');
});

test('addCustomMoodFactor enforces empty, 20-char max, duplicate vs VI/EN defaults & custom, and 30-item cap', () => {
  assert.deepEqual(addCustomMoodFactor([], '   '), { ok: false, reason: 'empty' });
  assert.deepEqual(addCustomMoodFactor([], 'a'.repeat(21)), { ok: false, reason: 'too_long' });

  // Duplicate against VI default (ignoring accents/case/spaces) and EN default
  assert.deepEqual(addCustomMoodFactor([], '  giấc   ngủ '), { ok: false, reason: 'duplicate' });
  assert.deepEqual(addCustomMoodFactor([], 'giac ngu'), { ok: false, reason: 'duplicate' });
  assert.deepEqual(addCustomMoodFactor([], 'WORK'), { ok: false, reason: 'duplicate' });

  // Valid custom addition
  const res1 = addCustomMoodFactor([], '  Đọc   sách ');
  assert.equal(res1.ok, true);
  if (res1.ok) {
    assert.equal(res1.factor.label, 'Đọc sách');
    assert.ok(res1.factor.id.startsWith('cf_'));
    assert.equal(res1.nextMoodFactors.length, 1);

    // Duplicate against existing custom factor (ignoring accents/case)
    assert.deepEqual(addCustomMoodFactor(res1.nextMoodFactors, 'doc sach'), {
      ok: false,
      reason: 'duplicate',
    });
  }

  // Max 30 custom factors cap
  const fullCustom = Array.from({ length: MOOD_CUSTOM_FACTORS_MAX }, (_, idx) => ({
    id: `cf_${idx}`,
    label: `Yếu tố ${idx + 1}`,
  }));
  assert.deepEqual(addCustomMoodFactor(fullCustom, 'Mới thêm'), {
    ok: false,
    reason: 'limit_reached',
  });
});

test('computeMoodStats computes period averages (rounded integer), delta vs immediately preceding period, and chart buckets', () => {
  const habit = makeMoodHabit({
    moodFactors: [{ id: 'cf_tea', label: 'Trà chiều' }],
  });

  // Week of Dec 7..13 (Mon..Sun); Prev week Nov 30..Dec 6
  const entries: HabitEntry[] = [
    // Previous week: [40, 60] => avg 50
    createMoodEntry({
      id: 'pw-1',
      habitId: habit.id,
      value: 40,
      factorIds: ['work'],
      timestamp: composeLocalTimestamp('2026-12-01', 10, 0),
      dayRolloverHour: 0,
    }),
    createMoodEntry({
      id: 'pw-2',
      habitId: habit.id,
      value: 60,
      factorIds: ['sleep'],
      timestamp: composeLocalTimestamp('2026-12-05', 18, 0),
      dayRolloverHour: 0,
    }),
    // Current week: Dec 8 has two logs [60, 80] => day avg 70; Dec 9 has [90] => period avg (60+80+90)/3 = 77
    createMoodEntry({
      id: 'cw-1',
      habitId: habit.id,
      value: 60,
      factorIds: ['sleep', 'work'],
      timestamp: composeLocalTimestamp('2026-12-08', 9, 0),
      dayRolloverHour: 0,
    }),
    createMoodEntry({
      id: 'cw-2',
      habitId: habit.id,
      value: 80,
      factorIds: ['sleep', 'cf_tea'],
      timestamp: composeLocalTimestamp('2026-12-08', 21, 0),
      dayRolloverHour: 0,
    }),
    createMoodEntry({
      id: 'cw-3',
      habitId: habit.id,
      value: 90,
      factorIds: ['family', 'hobby'],
      timestamp: composeLocalTimestamp('2026-12-09', 19, 30),
      dayRolloverHour: 0,
    }),
    // Soft-deleted entry ignored
    deleteWeightEntry(
      createMoodEntry({
        id: 'cw-del',
        habitId: habit.id,
        value: 10,
        timestamp: composeLocalTimestamp('2026-12-09', 20, 0),
        dayRolloverHour: 0,
      }),
      '2026-12-09T20:05:00.000Z',
    ),
  ];

  const weekStats = computeMoodStats({
    entries,
    habit,
    period: 'week',
    anchorDateKey: '2026-12-09',
    todayKey: '2026-12-09',
    nowMs: new Date(composeLocalTimestamp('2026-12-09', 20, 30)).getTime(),
    lang: 'vi',
  });

  assert.equal(weekStats.hasAnyRecords, true);
  assert.equal(weekStats.hasPeriodData, true);
  assert.equal(weekStats.current?.score, 90);
  assert.equal(weekStats.current?.formattedScore, '90 · Tuyệt vời');
  assert.equal(weekStats.current?.relativeTimeLabel, '1 giờ trước');
  assert.equal(weekStats.avg, 77);
  assert.equal(weekStats.formattedAvg, '77 · Tốt');
  assert.equal(weekStats.delta, 27); // 77 - 50
  assert.equal(weekStats.deltaSentiment, 'good');
  assert.equal(weekStats.deltaText, '↑ +27 điểm');

  // Week chart has 7 Mon..Sun points; Tue Dec 8 averages 60 & 80 -> 70; Mon Dec 7 is null
  assert.equal(weekStats.chartPoints.length, 7);
  assert.equal(weekStats.chartPoints.find((p) => p.key === '2026-12-07')?.value, null);
  assert.equal(weekStats.chartPoints.find((p) => p.key === '2026-12-08')?.value, 70);
  assert.equal(weekStats.chartPoints.find((p) => p.key === '2026-12-09')?.value, 90);

  // Day period plots intra-day points directly
  const dayStats = computeMoodStats({
    entries,
    habit,
    period: 'day',
    anchorDateKey: '2026-12-08',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(dayStats.chartPoints.length, 2);
  assert.deepEqual(
    dayStats.chartPoints.map((p) => p.value),
    [60, 80],
  );
  assert.equal(dayStats.avg, 70);

  // Month, Year, and All views + empty period handling
  const monthStats = computeMoodStats({
    entries,
    habit,
    period: 'month',
    anchorDateKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'en',
  });
  assert.equal(monthStats.chartPoints.length, 31);
  assert.equal(monthStats.chartPoints.find((p) => p.key === '2026-12-08')?.value, 70);
  assert.equal(monthStats.delta, null); // no November entries

  const yearStats = computeMoodStats({
    entries,
    habit,
    period: 'year',
    anchorDateKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(yearStats.chartPoints.length, 12);
  // Dec average across all 5 active entries: (40+60+60+80+90)/5 = 66
  assert.equal(yearStats.chartPoints.find((p) => p.key === '2026-12')?.value, 66);

  const allStats = computeMoodStats({
    entries,
    habit,
    period: 'all',
    anchorDateKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(allStats.chartPoints.length, 1);
  assert.equal(allStats.chartPoints[0].key, '2026');
  assert.equal(allStats.chartPoints[0].value, 66);
  assert.equal(allStats.delta, null);

  // Empty month keeps current latest overall while setting period stats to empty "—"
  const emptyJanStats = computeMoodStats({
    entries,
    habit,
    period: 'month',
    anchorDateKey: '2026-01-15',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(emptyJanStats.hasAnyRecords, true);
  assert.equal(emptyJanStats.hasPeriodData, false);
  assert.equal(emptyJanStats.current?.score, 90);
  assert.equal(emptyJanStats.formattedAvg, '—');
  assert.equal(emptyJanStats.deltaText, '—');
});

test('computeMoodStats computes 5-band distribution, hides bands without factors, and sorts top 5 factors', () => {
  const habit = makeMoodHabit();
  const entries: HabitEntry[] = [
    // Two 'good' entries (61..80): both have sleep, 1 has health, 1 has work
    createMoodEntry({
      id: 'g-1',
      habitId: habit.id,
      value: 70,
      factorIds: ['sleep', 'health'],
      timestamp: composeLocalTimestamp('2026-12-08', 9, 0),
      dayRolloverHour: 0,
    }),
    createMoodEntry({
      id: 'g-2',
      habitId: habit.id,
      value: 75,
      factorIds: ['sleep', 'work'],
      timestamp: composeLocalTimestamp('2026-12-09', 9, 0),
      dayRolloverHour: 0,
    }),
    // One 'bad' entry with 6 factors -> truncated to top 5
    createMoodEntry({
      id: 'b-1',
      habitId: habit.id,
      value: 30,
      factorIds: ['work', 'money', 'news', 'weather', 'health', 'sleep'],
      timestamp: composeLocalTimestamp('2026-12-09', 12, 0),
      dayRolloverHour: 0,
    }),
    // One 'great' entry with 0 factors -> bandDistribution shows 25%, factorsByBand omits 'great'
    createMoodEntry({
      id: 'gr-1',
      habitId: habit.id,
      value: 92,
      factorIds: [],
      timestamp: composeLocalTimestamp('2026-12-09', 20, 0),
      dayRolloverHour: 0,
    }),
  ];

  const stats = computeMoodStats({
    entries,
    habit,
    period: 'week',
    anchorDateKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });

  // All 5 bands appear in distribution (top to bottom: Tuyệt vời -> Rất tệ)
  assert.deepEqual(
    stats.bandDistribution.map((d) => [d.band.id, d.count, d.pct]),
    [
      ['great', 1, 25],
      ['good', 2, 50],
      ['okay', 0, 0],
      ['bad', 1, 25],
      ['terrible', 0, 0],
    ],
  );

  // Only 'good' and 'bad' appear in factorsByBand ('great' had no factors; 'okay'/'terrible' had 0 logs)
  assert.deepEqual(
    stats.factorsByBand.map((g) => g.band.id),
    ['good', 'bad'],
  );
  assert.equal(stats.factorsByBand[0].items[0].id, 'sleep');
  assert.equal(stats.factorsByBand[0].items[0].count, 2);
  assert.equal(stats.factorsByBand[0].items[0].pct, 100);
  assert.equal(stats.factorsByBand[1].items.length, 5);
});

test('computeMoodMiniSparkline uses 30-day window and daily average when multiple logs exist on the same day', () => {
  const habit = makeMoodHabit();
  const entries: HabitEntry[] = [
    createMoodEntry({
      id: 'sp-1',
      habitId: habit.id,
      value: 50,
      timestamp: composeLocalTimestamp('2026-12-07', 8, 0),
      dayRolloverHour: 0,
    }),
    createMoodEntry({
      id: 'sp-2',
      habitId: habit.id,
      value: 80,
      timestamp: composeLocalTimestamp('2026-12-07', 21, 0),
      dayRolloverHour: 0,
    }),
    // Outside 30-day window (2026-11-09 or earlier for endDate 2026-12-09)
    createMoodEntry({
      id: 'sp-old',
      habitId: habit.id,
      value: 20,
      timestamp: composeLocalTimestamp('2026-11-01', 12, 0),
      dayRolloverHour: 0,
    }),
  ];

  const spark = computeMoodMiniSparkline(entries, habit.id, '2026-12-09', 30, 0);
  assert.equal(spark.points.length, 30);
  assert.equal(spark.nonNullPoints.length, 1);
  assert.equal(spark.nonNullPoints[0].dateKey, '2026-12-07');
  assert.equal(spark.nonNullPoints[0].value, 65);
});

test('formatMoodRelativeTime respects dayRolloverHour awareness and VI/EN labels', () => {
  const now = new Date(2026, 11, 9, 12, 0, 0, 0).getTime();
  assert.equal(formatMoodRelativeTime(new Date(now - 20_000).toISOString(), now, 'vi'), 'vừa xong');
  assert.equal(formatMoodRelativeTime(new Date(now - 10 * 60_000).toISOString(), now, 'vi'), '10 phút trước');
  assert.equal(formatMoodRelativeTime(new Date(now - 3 * 3_600_000).toISOString(), now, 'en'), '3h ago');
  assert.equal(formatMoodRelativeTime(new Date(now - 2 * 86_400_000).toISOString(), now, 'vi'), '2 ngày trước');
});
