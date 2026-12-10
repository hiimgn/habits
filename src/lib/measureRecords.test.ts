import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDateKey } from './date';
import {
  buildMoodCsv,
  buildWeightCsv,
  collectUpgradedMeasureEntriesV1ToV2,
  collectUpgradedMeasureEntriesV2ToV3,
  composeLocalTimestamp,
  computeEffectiveDateKeyFromTimestamp,
  createMoodEntry,
  createWeightEntry,
  deleteAllMeasureEntriesForHabit,
  deleteWeightEntry,
  escapeCsvCell,
  formatWeightKgValue,
  formatWeightRecordDateParts,
  getActiveMoodEntries,
  getActiveWeightEntries,
  getLatestMoodEntry,
  getLatestWeightEntry,
  isTimestampInFuture,
  normalizeLegacyMeasureRecord,
  parseWeightInput,
  sanitizeMeasureNote,
  sortMeasureEntriesNewestFirst,
  updateMoodEntry,
  updateWeightEntry,
} from './measureRecords';
import type { Habit, HabitEntry } from '@/types/habit';

test('parseWeightInput accepts commas and dots, enforces 20–300 kg range, and rounds to 1 decimal', () => {
  assert.deepEqual(parseWeightInput(''), { ok: false, reason: 'empty' });
  assert.deepEqual(parseWeightInput('   '), { ok: false, reason: 'empty' });
  assert.deepEqual(parseWeightInput('abc'), { ok: false, reason: 'invalid' });
  assert.deepEqual(parseWeightInput('65.4 kg'), { ok: false, reason: 'invalid' });
  assert.deepEqual(parseWeightInput('19.9'), { ok: false, reason: 'out_of_range' });
  assert.deepEqual(parseWeightInput('300.1'), { ok: false, reason: 'out_of_range' });

  assert.deepEqual(parseWeightInput('20'), { ok: true, value: 20 });
  assert.deepEqual(parseWeightInput('300'), { ok: true, value: 300 });
  assert.deepEqual(parseWeightInput('64,5'), { ok: true, value: 64.5 });
  assert.deepEqual(parseWeightInput('64.56'), { ok: true, value: 64.6 });
  assert.deepEqual(parseWeightInput(' 68,04 '), { ok: true, value: 68 });

  assert.equal(formatWeightKgValue(68), '68');
  assert.equal(formatWeightKgValue(68.5), '68.5');
});

test('createWeightEntry and updateWeightEntry compute and recompute dateKey respecting dayRolloverHour', () => {
  // 2026-12-09 01:30 local -> with dayRolloverHour=3 -> effective dateKey is 2026-12-08
  const lateNightTs = composeLocalTimestamp('2026-12-09', 1, 30);
  const created = createWeightEntry({
    id: 'w-1',
    habitId: 'h-weight',
    value: 65.44,
    timestamp: lateNightTs,
    dayRolloverHour: 3,
    note: '  Sau giờ làm đêm  ',
    nowIso: '2026-12-09T01:30:00.000Z',
  });

  assert.equal(created.dateKey, '2026-12-08');
  assert.equal(created.value, 65.4);
  assert.equal(created.timestamp, lateNightTs);
  assert.equal(created.occurredAt, lateNightTs);
  assert.equal(created.note, 'Sau giờ làm đêm');
  assert.equal(created.deletedAt, null);

  // Move timestamp to 2026-12-09 08:00 local -> effective dateKey recomputed to 2026-12-09
  const morningTs = composeLocalTimestamp('2026-12-09', 8, 0);
  const updated = updateWeightEntry(created, {
    value: 64.9,
    timestamp: morningTs,
    dayRolloverHour: 3,
    note: 'Buổi sáng',
    nowIso: '2026-12-09T08:05:00.000Z',
  });

  assert.equal(updated.dateKey, '2026-12-09');
  assert.equal(updated.value, 64.9);
  assert.equal(updated.timestamp, morningTs);
  assert.equal(updated.note, 'Buổi sáng');
  assert.equal(computeEffectiveDateKeyFromTimestamp(morningTs, 3), '2026-12-09');
});

test('multiple weight records on the same day are preserved and ordered newest-first', () => {
  const tsMorning = composeLocalTimestamp('2026-12-09', 7, 15);
  const tsEvening = composeLocalTimestamp('2026-12-09', 21, 45);
  const tsYesterday = composeLocalTimestamp('2026-12-08', 22, 0);

  const eMorning = createWeightEntry({
    id: 'w-m',
    habitId: 'h-w',
    value: 64.2,
    timestamp: tsMorning,
    dayRolloverHour: 0,
    note: 'Sáng',
  });
  const eEvening = createWeightEntry({
    id: 'w-e',
    habitId: 'h-w',
    value: 65.1,
    timestamp: tsEvening,
    dayRolloverHour: 0,
    note: 'Tối',
  });
  const eYesterday = createWeightEntry({
    id: 'w-y',
    habitId: 'h-w',
    value: 64.8,
    timestamp: tsYesterday,
    dayRolloverHour: 0,
  });

  const active = getActiveWeightEntries([eMorning, eYesterday, eEvening], 'h-w');
  assert.deepEqual(
    active.map((e) => e.id),
    ['w-e', 'w-m', 'w-y'],
  );

  const latestToday = getLatestWeightEntry([eMorning, eYesterday, eEvening], 'h-w', '2026-12-09');
  assert.equal(latestToday?.id, 'w-e');
  assert.equal(latestToday?.value, 65.1);

  const latestYesterday = getLatestWeightEntry(
    [eMorning, eYesterday, eEvening],
    'h-w',
    '2026-12-08',
  );
  assert.equal(latestYesterday?.id, 'w-y');
});

test('legacy v1 measure records normalize and upgrade cleanly without losing data', () => {
  const legacyDateOnly: HabitEntry = {
    id: 'legacy-1',
    habitId: 'h-w',
    dateKey: '2026-11-15',
    kind: 'measure',
    value: 67.3,
    note: undefined as unknown as string,
    hasTime: false,
    occurredAt: '2026-11-15T12:00:00.000Z',
    updatedAt: '2026-11-15T12:00:00.000Z',
    deletedAt: null,
  };
  const legacyWithOccurredAt: HabitEntry = {
    id: 'legacy-2',
    habitId: 'h-w',
    dateKey: '2026-11-20',
    kind: 'measure',
    value: 66.8,
    note: 'Cũ có giờ',
    occurredAt: '2026-11-20T06:30:00.000Z',
    updatedAt: '2026-11-20T06:30:00.000Z',
    deletedAt: null,
  };
  const progressUntouched: HabitEntry = {
    id: 'prog-1',
    habitId: 'h-c',
    dateKey: '2026-11-20',
    kind: 'progress',
    value: 1,
    note: '',
    occurredAt: '2026-11-20T07:00:00.000Z',
    updatedAt: '2026-11-20T07:00:00.000Z',
    deletedAt: null,
  };

  const norm1 = normalizeLegacyMeasureRecord(legacyDateOnly);
  const parts1 = formatWeightRecordDateParts(norm1);
  assert.equal(parts1.dateTimeDMY, '15/11/2026 12:00');
  assert.equal(norm1.note, '');
  assert.equal(norm1.value, 67.3);

  const norm2 = normalizeLegacyMeasureRecord(legacyWithOccurredAt);
  assert.equal(norm2.timestamp, '2026-11-20T06:30:00.000Z');
  assert.equal(norm2.note, 'Cũ có giờ');

  const upgraded = collectUpgradedMeasureEntriesV1ToV2([
    legacyDateOnly,
    legacyWithOccurredAt,
    progressUntouched,
    norm1,
  ]);
  assert.deepEqual(
    upgraded.map((u) => u.id),
    ['legacy-1', 'legacy-2'],
  );
});

test('deleteWeightEntry and deleteAllMeasureEntriesForHabit soft-delete only target measure entries', () => {
  const ts = composeLocalTimestamp('2026-12-09', 9, 0);
  const w1 = createWeightEntry({ id: 'w-1', habitId: 'h-w', value: 65, timestamp: ts, dayRolloverHour: 0 });
  const w2 = createWeightEntry({ id: 'w-2', habitId: 'h-w', value: 64.5, timestamp: ts, dayRolloverHour: 0 });
  const noteEntry: HabitEntry = {
    id: 'n-1',
    habitId: 'h-w',
    dateKey: '2026-12-09',
    kind: 'note',
    value: 0,
    note: 'Nhật ký',
    occurredAt: ts,
    updatedAt: ts,
    deletedAt: null,
  };
  const otherWeight = createWeightEntry({
    id: 'w-other',
    habitId: 'h-w-2',
    value: 70,
    timestamp: ts,
    dayRolloverHour: 0,
  });

  const singleDeleted = deleteWeightEntry(w1, '2026-12-09T10:00:00.000Z');
  assert.equal(singleDeleted.deletedAt, '2026-12-09T10:00:00.000Z');

  const bulkDeleted = deleteAllMeasureEntriesForHabit(
    [w1, w2, noteEntry, otherWeight],
    'h-w',
    '2026-12-09T11:00:00.000Z',
  );
  assert.deepEqual(
    bulkDeleted.map((u) => u.id),
    ['w-1', 'w-2'],
  );
  assert.ok(bulkDeleted.every((u) => u.deletedAt === '2026-12-09T11:00:00.000Z'));
});

test('isTimestampInFuture and sanitizeMeasureNote enforce constraints', () => {
  const now = new Date(2026, 11, 9, 14, 0, 0, 0).getTime();
  assert.equal(isTimestampInFuture(new Date(2026, 11, 9, 14, 1, 0, 0).toISOString(), now), true);
  assert.equal(isTimestampInFuture(new Date(2026, 11, 9, 14, 0, 0, 0).toISOString(), now), false);
  assert.equal(isTimestampInFuture(new Date(2026, 11, 8, 14, 0, 0, 0).toISOString(), now), false);

  const longNote = 'a'.repeat(350);
  assert.equal(sanitizeMeasureNote(longNote).length, 280);
});

test('buildWeightCsv outputs UTF-8 BOM, dot decimals, newest-first rows, and RFC-4180 escaped notes', () => {
  const tsOlder = composeLocalTimestamp('2026-12-08', 7, 5);
  const tsNewer = composeLocalTimestamp('2026-12-09', 18, 30);

  const e1 = createWeightEntry({
    id: 'csv-1',
    habitId: 'h-w',
    value: 64.5,
    timestamp: tsOlder,
    dayRolloverHour: 0,
    note: 'Sáng, "đo đói"\nSau chạy bộ',
  });
  const e2 = createWeightEntry({
    id: 'csv-2',
    habitId: 'h-w',
    value: 65,
    timestamp: tsNewer,
    dayRolloverHour: 0,
    note: 'Bình thường',
  });

  const csvVi = buildWeightCsv([e1, e2], { unit: 'kg', lang: 'vi' });
  assert.ok(csvVi.startsWith('\uFEFFNgày,Giờ,Cân nặng,Đơn vị,Ghi chú\r\n'));
  const bodyLines = csvVi.slice(1).split('\r\n');
  assert.equal(bodyLines[1], '09/12/2026,18:30,65,kg,Bình thường');
  assert.equal(
    bodyLines.slice(2).join('\r\n'),
    '08/12/2026,07:05,64.5,kg,"Sáng, ""đo đói""\nSau chạy bộ"',
  );

  const csvEn = buildWeightCsv([e2], { unit: 'kg', lang: 'en' });
  assert.ok(csvEn.startsWith('\uFEFFDate,Time,Weight,Unit,Note\r\n'));
  assert.equal(escapeCsvCell('a,b'), '"a,b"');
  assert.equal(escapeCsvCell('a"b'), '"a""b"');
  assert.equal(escapeCsvCell('a\nb'), '"a\nb"');
  assert.equal(sortMeasureEntriesNewestFirst([e1, e2]).map((e) => e.id).join(','), 'csv-2,csv-1');
  assert.equal(formatDateKey(new Date(tsNewer)), '2026-12-09');

  const deletedEntry = deleteWeightEntry(e2, '2026-12-09T19:00:00.000Z');
  const csvWithDeleted = buildWeightCsv([e1, deletedEntry], { unit: 'kg', lang: 'vi' });
  assert.ok(!csvWithDeleted.includes('Bình thường'));
  assert.ok(csvWithDeleted.includes('08/12/2026,07:05,64.5,kg'));
});

test('getEntryTimestampIso prefers timestamp over diverged occurredAt', () => {
  const diverged: HabitEntry = {
    id: 'w-div',
    habitId: 'h-w',
    dateKey: '2026-12-08',
    kind: 'measure',
    value: 63.2,
    note: '',
    hasTime: true,
    timestamp: composeLocalTimestamp('2026-12-08', 6, 45),
    occurredAt: composeLocalTimestamp('2026-12-09', 23, 15),
    updatedAt: '2026-12-09T23:15:00.000Z',
    deletedAt: null,
  };
  const parts = formatWeightRecordDateParts(diverged);
  assert.equal(parts.dateTimeDMY, '08/12/2026 06:45');
});

test('createMoodEntry and updateMoodEntry enforce 0–100 integer clamping, factorIds dedupe, synced timestamps, and rollover', () => {
  const lateTs = composeLocalTimestamp('2026-12-09', 1, 15);
  const created = createMoodEntry({
    id: 'm-1',
    habitId: 'h-mood',
    value: 74.6,
    factorIds: ['sleep', 'work', 'sleep', ''],
    timestamp: lateTs,
    dayRolloverHour: 3,
    note: '  Hơi mệt nhưng ổn  ',
    nowIso: '2026-12-09T01:20:00.000Z',
  });

  assert.equal(created.dateKey, '2026-12-08');
  assert.equal(created.value, 75);
  assert.equal(created.valueScale, 100);
  assert.deepEqual(created.factorIds, ['sleep', 'work']);
  assert.equal(created.timestamp, lateTs);
  assert.equal(created.occurredAt, lateTs);
  assert.equal(created.note, 'Hơi mệt nhưng ổn');

  const morningTs = composeLocalTimestamp('2026-12-09', 9, 30);
  const updated = updateMoodEntry(created, {
    value: 120,
    factorIds: ['hobby'],
    timestamp: morningTs,
    dayRolloverHour: 3,
    note: 'Sảng khoái',
    nowIso: '2026-12-09T09:35:00.000Z',
  });

  assert.equal(updated.value, 100);
  assert.equal(updated.valueScale, 100);
  assert.deepEqual(updated.factorIds, ['hobby']);
  assert.equal(updated.dateKey, '2026-12-09');
  assert.equal(updated.timestamp, morningTs);
  assert.equal(updated.occurredAt, morningTs);

  const list = getActiveMoodEntries([created, updated], 'h-mood');
  assert.equal(list.length, 2);
  assert.equal(getLatestMoodEntry([created, updated], 'h-mood')?.id, 'm-1');
});

test('Mood two-layer legacy 1..5 -> 0..100 conversion is idempotent and preserves modern low scores', () => {
  const sampleHabits: Array<Pick<Habit, 'id' | 'type'>> = [
    { id: 'h-mood', type: 'mood' },
    { id: 'h-weight', type: 'weight' },
  ];

  // Legacy 1..5 entries without valueScale
  const legacyMoodEntries: HabitEntry[] = [1, 2, 3, 4, 5].map((score, idx) => ({
    id: `legacy-m-${score}`,
    habitId: 'h-mood',
    dateKey: `2026-11-0${idx + 1}`,
    kind: 'measure',
    value: score,
    note: `Mức ${score}`,
    occurredAt: `2026-11-0${idx + 1}T12:00:00.000Z`,
    updatedAt: `2026-11-0${idx + 1}T12:00:00.000Z`,
    deletedAt: null,
  }));

  // Modern 0..100 Mood entry whose real score happens to be 4 (Terrible band!)
  const modernLowMood: HabitEntry = {
    id: 'modern-low-4',
    habitId: 'h-mood',
    dateKey: '2026-12-01',
    kind: 'measure',
    value: 4,
    valueScale: 100,
    factorIds: ['health'],
    note: 'Rất tệ thực sự',
    timestamp: '2026-12-01T10:00:00.000Z',
    occurredAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    deletedAt: null,
    hasTime: true,
  };

  // Weight entry should remain untouched
  const weightEntry: HabitEntry = {
    id: 'w-keep',
    habitId: 'h-weight',
    dateKey: '2026-12-01',
    kind: 'measure',
    value: 64.5,
    note: '',
    timestamp: '2026-12-01T07:00:00.000Z',
    occurredAt: '2026-12-01T07:00:00.000Z',
    updatedAt: '2026-12-01T07:00:00.000Z',
    deletedAt: null,
    hasTime: true,
  };

  // Layer 1: Dexie v2 -> v3 upgrade collector
  const upgraded = collectUpgradedMeasureEntriesV2ToV3(
    [...legacyMoodEntries, modernLowMood, weightEntry],
    sampleHabits,
  );
  assert.deepEqual(
    upgraded.map((e) => e.value),
    [10, 30, 50, 70, 90],
  );
  assert.ok(upgraded.every((e) => e.valueScale === 100 && Array.isArray(e.factorIds) && e.factorIds.length === 0));

  // Running collector again produces 0 updates (idempotent DB upgrade)
  const upgradedSecondRun = collectUpgradedMeasureEntriesV2ToV3(
    [...upgraded, modernLowMood, weightEntry],
    sampleHabits,
  );
  assert.equal(upgradedSecondRun.length, 0);

  // Layer 2: Read/import/sync normalizer is strictly idempotent and preserves modern score 4
  for (const [idx, expected] of [10, 30, 50, 70, 90].entries()) {
    const once = normalizeLegacyMeasureRecord(legacyMoodEntries[idx], 'mood');
    const twice = normalizeLegacyMeasureRecord(once, 'mood');
    assert.equal(once.value, expected);
    assert.equal(once.valueScale, 100);
    assert.deepEqual(twice, once);
  }
  const normModernLow = normalizeLegacyMeasureRecord(modernLowMood, 'mood');
  assert.equal(normModernLow.value, 4);
  assert.equal(normModernLow.valueScale, 100);
  const normWeight = normalizeLegacyMeasureRecord(weightEntry, 'weight');
  assert.equal(normWeight.value, 64.5);
});

test('buildMoodCsv outputs UTF-8 BOM, Vietnamese/English headers, band labels, ; factors, newest-first order, and excludes deleted rows', () => {
  const tsOlder = composeLocalTimestamp('2026-12-08', 8, 10);
  const tsNewer = composeLocalTimestamp('2026-12-09', 20, 45);
  const habit: Pick<Habit, 'moodFactors'> = {
    moodFactors: [{ id: 'cf_tea', label: 'Trà chiều' }],
  };

  const mOlder = createMoodEntry({
    id: 'm-csv-1',
    habitId: 'h-mood',
    value: 35,
    factorIds: ['sleep', 'cf_tea'],
    timestamp: tsOlder,
    dayRolloverHour: 0,
    note: 'Khó ngủ, "hơi căng"',
  });
  const mNewer = createMoodEntry({
    id: 'm-csv-2',
    habitId: 'h-mood',
    value: 85,
    factorIds: ['family', 'hobby'],
    timestamp: tsNewer,
    dayRolloverHour: 0,
    note: 'Vui vẻ',
  });
  const mDeleted = deleteWeightEntry(
    createMoodEntry({
      id: 'm-csv-del',
      habitId: 'h-mood',
      value: 15,
      factorIds: ['work'],
      timestamp: composeLocalTimestamp('2026-12-09', 21, 0),
      dayRolloverHour: 0,
      note: 'Không xuất hiện',
    }),
    '2026-12-09T21:05:00.000Z',
  );

  const csvVi = buildMoodCsv([mOlder, mNewer, mDeleted], habit, { lang: 'vi' });
  assert.ok(csvVi.startsWith('\uFEFFNgày,Giờ,Điểm,Mức,Yếu tố,Ghi chú\r\n'));
  const lines = csvVi.slice(1).split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[1], '09/12/2026,20:45,85,Tuyệt vời,Gia đình; Sở thích,Vui vẻ');
  assert.equal(
    lines[2],
    '08/12/2026,08:10,35,Tệ,Giấc ngủ; Trà chiều,"Khó ngủ, ""hơi căng"""',
  );
  assert.ok(!csvVi.includes('Không xuất hiện'));

  const csvEn = buildMoodCsv([mNewer], habit, { lang: 'en' });
  assert.ok(csvEn.startsWith('\uFEFFDate,Time,Score,Band,Factors,Note\r\n'));
  assert.ok(csvEn.includes('09/12/2026,20:45,85,Great,Family; Hobby,Vui vẻ'));
});


