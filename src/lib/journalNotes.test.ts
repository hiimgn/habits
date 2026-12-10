import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHabitTotalsByDateForHabit,
  calculateJournalStreaks,
  collectJournalV4Upgrades,
  countWords,
  createFreeNote,
  formatJournalDateGroupLabel,
  formatJournalHeaderSubtitle,
  getFreeNotes,
  getJournalDayTotals,
  groupFreeNotesByDate,
  isFreeNoteEntry,
  isWordUnit,
  JOURNAL_FREE_NOTE_HABIT_ID,
  matchesJournalSearch,
  MAX_FREE_NOTE_LENGTH,
  softDeleteFreeNote,
  updateFreeNote,
} from './journalNotes';
import { findExistingJournalHabit } from './habitForm';
import { getGroupProgress, isHabitCompletedInPeriod } from './grouping';
import { calculateHabitStreaks, isHabitGoalSatisfied } from './date';
import { classifyHabitStatGroup, computeHabitPeriodStats, computeOverviewPeriodStats } from './stats';
import { SUGGESTION_SECTIONS } from './suggestions';
import type { Habit, HabitEntry } from '@/types/habit';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  const id = overrides.id ?? 'h-journal';
  return {
    id,
    name: overrides.name ?? 'Viết nhật ký',
    type: overrides.type ?? 'journal',
    section: overrides.section ?? 'daily',
    target: overrides.target ?? 1,
    unit: overrides.unit ?? 'lần',
    weeklyDays: overrides.weeklyDays ?? [0, 1, 2, 3, 4, 5, 6],
    goalType: overrides.goalType ?? 'positive',
    goalPeriod: overrides.goalPeriod ?? 'day',
    quitStartedAt: overrides.quitStartedAt ?? null,
    sortOrder: overrides.sortOrder ?? 0,
    archived: overrides.archived ?? false,
    createdAt: overrides.createdAt ?? '2026-12-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-01T00:00:00.000Z',
    deletedAt: overrides.deletedAt ?? null,
    ...overrides,
  };
}

function makeEntry(overrides: Partial<HabitEntry> = {}): HabitEntry {
  const dateKey = overrides.dateKey ?? '2026-12-09';
  const occurredAt = overrides.occurredAt ?? `${dateKey}T10:00:00.000Z`;
  return {
    id: overrides.id ?? `e-${Math.random().toString(36).slice(2)}`,
    habitId: overrides.habitId ?? JOURNAL_FREE_NOTE_HABIT_ID,
    dateKey,
    kind: overrides.kind ?? 'note',
    value: overrides.value ?? 0,
    note: overrides.note ?? 'Ghi chú mẫu',
    occurredAt,
    updatedAt: overrides.updatedAt ?? occurredAt,
    deletedAt: overrides.deletedAt ?? null,
    ...overrides,
  };
}

test('countWords & isWordUnit handle empty strings, whitespace, punctuation, and Vietnamese diacritics', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t  '), 0);
  assert.equal(countWords('Một'), 1);
  assert.equal(countWords('  Hôm   nay   tôi\nđi   bộ  '), 5);
  assert.equal(countWords('Đọc sách buổi sáng, viết vài dòng!'), 7);

  assert.equal(isWordUnit('từ'), true);
  assert.equal(isWordUnit('Từ'), true);
  assert.equal(isWordUnit('tu'), true);
  assert.equal(isWordUnit('word'), true);
  assert.equal(isWordUnit('Words'), true);
  assert.equal(isWordUnit('lần'), false);
  assert.equal(isWordUnit('times'), false);
  assert.equal(isWordUnit(''), false);
  assert.equal(isWordUnit(null), false);
});

test('createFreeNote sets JOURNAL_FREE_NOTE_HABIT_ID, clamps to MAX_FREE_NOTE_LENGTH, and handles today vs backfill time', () => {
  const now = new Date(2026, 11, 9, 21, 15, 0); // local 2026-12-09 21:15
  const todayNote = createFreeNote({
    id: 'fn-today',
    note: '  Hôm nay rất ổn  ',
    dateKey: '2026-12-09',
    dayRolloverHour: 0,
    now,
  });

  assert.equal(todayNote.id, 'fn-today');
  assert.equal(todayNote.habitId, JOURNAL_FREE_NOTE_HABIT_ID);
  assert.equal(todayNote.kind, 'note');
  assert.equal(todayNote.value, 0);
  assert.equal(todayNote.note, 'Hôm nay rất ổn');
  assert.equal(todayNote.hasTime, true);
  assert.equal(todayNote.occurredAt, now.toISOString());
  assert.equal(todayNote.deletedAt, null);

  const pastNote = createFreeNote({
    id: 'fn-past',
    note: 'Ghi bù hôm qua',
    dateKey: '2026-12-08',
    dayRolloverHour: 0,
    now,
  });
  assert.equal(pastNote.hasTime, false);
  assert.equal(pastNote.dateKey, '2026-12-08');

  const overlong = 'a'.repeat(MAX_FREE_NOTE_LENGTH + 250);
  const clamped = createFreeNote({
    note: overlong,
    dateKey: '2026-12-09',
    now,
  });
  assert.equal(clamped.note.length, MAX_FREE_NOTE_LENGTH);
});

test('getFreeNotes and getJournalDayTotals enforce strict isolation ("Viết ở đâu thì thuộc về đó")', () => {
  const entries: HabitEntry[] = [
    createFreeNote({
      id: 'free-1',
      note: 'Một hai ba bốn năm', // 5 words
      dateKey: '2026-12-09',
      now: new Date(2026, 11, 9, 8, 0, 0),
    }),
    createFreeNote({
      id: 'free-2',
      note: 'Sáu bảy tám', // 3 words
      dateKey: '2026-12-09',
      now: new Date(2026, 11, 9, 20, 0, 0),
    }),
    // Notes inside other habits MUST NEVER appear in getFreeNotes or count toward journal
    makeEntry({
      id: 'count-note',
      habitId: 'h-count',
      kind: 'note',
      dateKey: '2026-12-09',
      note: 'Ghi chú trong thói quen Số lượng',
    }),
    makeEntry({
      id: 'timer-note',
      habitId: 'h-timer',
      kind: 'note',
      dateKey: '2026-12-09',
      note: 'Ghi chú trong thói quen Bấm giờ',
    }),
    makeEntry({
      id: 'quit-reset-note',
      habitId: 'h-quit',
      kind: 'reset',
      dateKey: '2026-12-09',
      note: 'Lý do đặt lại Từ bỏ',
    }),
    makeEntry({
      id: 'weight-note',
      habitId: 'h-weight',
      kind: 'measure',
      dateKey: '2026-12-09',
      value: 64.5,
      note: 'Sau bữa sáng',
    }),
    makeEntry({
      id: 'mood-note',
      habitId: 'h-mood',
      kind: 'measure',
      dateKey: '2026-12-09',
      value: 80,
      note: 'Ngủ ngon',
    }),
    // Soft-deleted or blank free note must be ignored
    makeEntry({
      id: 'free-deleted',
      habitId: JOURNAL_FREE_NOTE_HABIT_ID,
      kind: 'note',
      dateKey: '2026-12-09',
      note: 'Đã xóa',
      deletedAt: '2026-12-09T12:00:00.000Z',
    }),
    makeEntry({
      id: 'free-blank',
      habitId: JOURNAL_FREE_NOTE_HABIT_ID,
      kind: 'note',
      dateKey: '2026-12-09',
      note: '   ',
    }),
    // Even if a stray progress record exists on a journal habit, it must NOT be summed
    makeEntry({
      id: 'stray-journal-progress',
      habitId: 'h-journal',
      kind: 'progress',
      dateKey: '2026-12-09',
      value: 99,
      note: '',
    }),
  ];

  const freeList = getFreeNotes(entries);
  assert.deepEqual(
    freeList.map((e) => e.id),
    ['free-2', 'free-1'],
  );
  assert.equal(isFreeNoteEntry(freeList[0]), true);
  assert.equal(isFreeNoteEntry(entries[2]), false);

  const countTotals = getJournalDayTotals(entries, { unit: 'lần' });
  assert.equal(countTotals.get('2026-12-09'), 2);

  const wordTotals = getJournalDayTotals(entries, { unit: 'từ' });
  assert.equal(wordTotals.get('2026-12-09'), 8);

  // Non-journal habit keeps its own progress isolation and excludes free notes
  const otherHabitTotals = buildHabitTotalsByDateForHabit(
    { id: 'h-count', type: 'count', unit: 'lần' },
    entries,
  );
  assert.equal(otherHabitTotals.get('2026-12-09'), undefined);
});

test('getJournalDayTotals respects dayRolloverHour for timed today notes and preserves backfilled dateKey', () => {
  // 01:30 AM on 2026-12-10 with dayRolloverHour = 3 -> effective dateKey is 2026-12-09
  const lateNight = new Date(2026, 11, 10, 1, 30, 0);
  const lateNote = createFreeNote({
    id: 'late-night',
    note: 'Viết muộn ban đêm bốn từ', // 6 words
    dateKey: '2026-12-09',
    dayRolloverHour: 3,
    now: lateNight,
  });
  const backfilled = createFreeNote({
    id: 'backfilled-dec07',
    note: 'Ghi bù ngày trước', // 4 words
    dateKey: '2026-12-07',
    dayRolloverHour: 3,
    now: lateNight,
  });

  const totalsAtRollover3 = getJournalDayTotals([lateNote, backfilled], 'từ', 3);
  assert.equal(totalsAtRollover3.get('2026-12-09'), 6);
  assert.equal(totalsAtRollover3.get('2026-12-07'), 4);

  const totalsAtRollover0 = getJournalDayTotals([lateNote, backfilled], 'từ', 0);
  assert.equal(totalsAtRollover0.get('2026-12-10'), 6);
  assert.equal(totalsAtRollover0.get('2026-12-07'), 4);
});

test('updateFreeNote & softDeleteFreeNote recalculate totals dynamically and soft-delete blank edits', () => {
  const initial = createFreeNote({
    id: 'fn-edit',
    note: 'Một hai ba', // 3 words
    dateKey: '2026-12-09',
    now: new Date(2026, 11, 9, 9, 0, 0),
  });
  assert.equal(getJournalDayTotals([initial], 'từ').get('2026-12-09'), 3);

  const edited = updateFreeNote(initial, 'Một hai ba bốn năm sáu bảy', new Date(2026, 11, 9, 9, 5, 0));
  assert.equal(edited.deletedAt, null);
  assert.equal(getJournalDayTotals([edited], 'từ').get('2026-12-09'), 7);

  const blankEdited = updateFreeNote(edited, '   \n  ', new Date(2026, 11, 9, 9, 10, 0));
  assert.ok(blankEdited.deletedAt);
  assert.equal(getJournalDayTotals([blankEdited], 'từ').get('2026-12-09'), undefined);

  const softDeleted = softDeleteFreeNote(edited, new Date(2026, 11, 9, 9, 12, 0));
  assert.ok(softDeleted.deletedAt);
  assert.equal(getFreeNotes([softDeleted]).length, 0);
  assert.equal(getJournalDayTotals([softDeleted], 'lần').get('2026-12-09'), undefined);
});

test('journal goal completion, group progress, streaks, and stats compute purely from free notes (no false completion under word goal)', () => {
  const wordJournal = makeHabit({
    id: 'j-words',
    type: 'journal',
    target: 25,
    unit: 'từ',
    goalPeriod: 'day',
    createdAt: '2026-12-01T00:00:00.000Z',
  });
  const timesJournal = makeHabit({
    id: 'j-times',
    type: 'journal',
    target: 1,
    unit: 'lần',
    goalPeriod: 'day',
    createdAt: '2026-12-01T00:00:00.000Z',
  });

  // 10 words on Dec 08 (NOT satisfied for 25 từ!), 25 words on Dec 09 (satisfied!)
  const tenWords = Array.from({ length: 10 }, (_, i) => `t${i + 1}`).join(' ');
  const fifteenMoreWords = Array.from({ length: 15 }, (_, i) => `w${i + 1}`).join(' ');
  const eDec08 = createFreeNote({
    id: 'fn-dec08',
    note: tenWords,
    dateKey: '2026-12-08',
    now: new Date(2026, 11, 8, 21, 0, 0),
  });
  const eDec09a = createFreeNote({
    id: 'fn-dec09a',
    note: tenWords,
    dateKey: '2026-12-09',
    now: new Date(2026, 11, 9, 10, 0, 0),
  });
  const eDec09b = createFreeNote({
    id: 'fn-dec09b',
    note: fifteenMoreWords,
    dateKey: '2026-12-09',
    now: new Date(2026, 11, 9, 20, 0, 0),
  });
  const entries = [eDec08, eDec09a, eDec09b];

  assert.equal(classifyHabitStatGroup(wordJournal), 'cumulative');
  assert.equal(classifyHabitStatGroup(timesJournal), 'binary');

  // 10/25 words on Dec 08 must be incomplete
  assert.equal(isHabitGoalSatisfied(wordJournal, 10), false);
  assert.equal(isHabitCompletedInPeriod(wordJournal, entries, '2026-12-08'), false);
  assert.equal(isHabitCompletedInPeriod(wordJournal, entries, '2026-12-09'), true);
  assert.equal(getGroupProgress([wordJournal], entries, '2026-12-08').completed, 0);
  assert.equal(getGroupProgress([wordJournal], entries, '2026-12-09').completed, 1);

  // Overview stats must also NOT mark Dec 08 as completed for 25-word journal
  const overviewDec08 = computeOverviewPeriodStats([wordJournal], entries, {
    period: 'day',
    anchorKey: '2026-12-08',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(overviewDec08.headlinePct, 0);

  // Streak for wordJournal is 1 (Dec 09 only), while timesJournal is 2 (Dec 08 + Dec 09)
  const wordTotalsMap = getJournalDayTotals(entries, wordJournal);
  const timesTotalsMap = getJournalDayTotals(entries, timesJournal);
  const nowMs = new Date(2026, 11, 9, 23, 0, 0).getTime();
  assert.equal(
    calculateHabitStreaks(wordJournal, wordTotalsMap, '2026-12-09', nowMs).currentStreak,
    1,
  );
  assert.equal(
    calculateHabitStreaks(timesJournal, timesTotalsMap, '2026-12-09', nowMs).currentStreak,
    2,
  );

  // Deleting one Dec 09 note drops total from 25 -> 10 and immediately marks Dec 09 incomplete
  const afterDelete = [eDec08, eDec09a, softDeleteFreeNote(eDec09b)];
  assert.equal(isHabitCompletedInPeriod(wordJournal, afterDelete, '2026-12-09'), false);

  // Period stats compute headline total, peak hour, and comparison from free notes
  const stats = computeHabitPeriodStats(wordJournal, entries, {
    period: 'week',
    anchorKey: '2026-12-09',
    todayKey: '2026-12-09',
    lang: 'vi',
  });
  assert.equal(stats.headlineNumeric, 35); // 10 + 10 + 15 words in week
});

test('collectJournalV4Upgrades converts legacy journal notes, soft-deletes journal progress, ignores non-journal notes, and is idempotent', () => {
  const habits: Habit[] = [
    makeHabit({ id: 'h-journal', type: 'journal' }),
    makeHabit({ id: 'h-count', type: 'count' }),
    makeHabit({ id: 'h-quit', type: 'quit', section: 'other', quitStartedAt: '2026-12-01T00:00:00.000Z' }),
  ];

  const entries: HabitEntry[] = [
    makeEntry({
      id: 'legacy-j-note',
      habitId: 'h-journal',
      kind: 'note',
      value: 1,
      note: '  Nhật ký cũ trước v4  ',
      dateKey: '2026-12-05',
    }),
    makeEntry({
      id: 'legacy-j-blank-note',
      habitId: 'h-journal',
      kind: 'note',
      value: 0,
      note: '   ',
      dateKey: '2026-12-05',
    }),
    makeEntry({
      id: 'legacy-j-progress',
      habitId: 'h-journal',
      kind: 'progress',
      value: 1,
      note: '',
      dateKey: '2026-12-05',
    }),
    makeEntry({
      id: 'count-note',
      habitId: 'h-count',
      kind: 'note',
      value: 0,
      note: 'Ghi chú ở thói quen đếm',
      dateKey: '2026-12-05',
    }),
    makeEntry({
      id: 'quit-reset',
      habitId: 'h-quit',
      kind: 'reset',
      value: 3600,
      note: 'Lý do đặt lại Từ bỏ',
      dateKey: '2026-12-05',
    }),
  ];

  const nowIso = '2026-12-10T10:00:00.000Z';
  const upgrades = collectJournalV4Upgrades(habits, entries, nowIso);
  assert.equal(upgrades.length, 3);

  const upgradedNote = upgrades.find((u) => u.id === 'legacy-j-note');
  assert.ok(upgradedNote);
  assert.equal(upgradedNote.habitId, JOURNAL_FREE_NOTE_HABIT_ID);
  assert.equal(upgradedNote.note, 'Nhật ký cũ trước v4');
  assert.equal(upgradedNote.value, 0);
  assert.equal(upgradedNote.deletedAt, null);

  const upgradedBlank = upgrades.find((u) => u.id === 'legacy-j-blank-note');
  assert.ok(upgradedBlank?.deletedAt);

  const upgradedProgress = upgrades.find((u) => u.id === 'legacy-j-progress');
  assert.ok(upgradedProgress?.deletedAt);

  // Non-journal entries must NOT appear in upgrades
  assert.equal(upgrades.some((u) => u.id === 'count-note' || u.id === 'quit-reset'), false);

  // Idempotent: applying upgrades to state and re-running produces 0 new upgrades
  const upgradedMap = new Map(upgrades.map((u) => [u.id, u]));
  const merged = entries.map((e) => upgradedMap.get(e.id) ?? e);
  const secondPass = collectJournalV4Upgrades(habits, merged, '2026-12-10T10:05:00.000Z');
  assert.equal(secondPass.length, 0);

  // Even if the journal habit is later archived or deleted, free notes remain intact
  assert.equal(getFreeNotes(merged).length, 1);
  assert.equal(getFreeNotes(merged)[0].id, 'legacy-j-note');
});

test('findExistingJournalHabit enforces max 1 journal habit across active & archived and SUGGESTION_SECTIONS has 1 preset', () => {
  const activeJournal = makeHabit({ id: 'j-1', name: 'Nhật ký cá nhân', type: 'journal', archived: false });
  const archivedJournal = makeHabit({ id: 'j-2', name: 'Sổ tay cũ', type: 'journal', archived: true });
  const deletedJournal = makeHabit({
    id: 'j-3',
    name: 'Đã xóa',
    type: 'journal',
    deletedAt: '2026-12-05T00:00:00.000Z',
  });
  const countHabit = makeHabit({ id: 'c-1', type: 'count' });

  // Deleted journal does NOT block
  assert.equal(findExistingJournalHabit([countHabit, deletedJournal]), undefined);

  // Archived journal still blocks creating a 2nd journal habit
  assert.equal(findExistingJournalHabit([countHabit, archivedJournal])?.id, 'j-2');

  // Active journal preferred if both exist; excludeId allows editing the existing journal
  assert.equal(findExistingJournalHabit([archivedJournal, activeJournal])?.id, 'j-1');
  assert.equal(findExistingJournalHabit([activeJournal], 'j-1'), undefined);

  // Only 1 preset remains in suggestions for journal
  const journalSection = SUGGESTION_SECTIONS.find((s) => s.id === 'journal');
  assert.ok(journalSection);
  assert.equal(journalSection.rows.length, 1);
  assert.equal(journalSection.rows[0].items.length, 1);
  assert.equal(journalSection.rows[0].items[0].label.vi, 'Viết nhật ký');
  assert.equal(journalSection.rows[0].items[0].label.en, 'Journal');
});

test('MAX_FREE_NOTE_LENGTH is 20000 and matchesJournalSearch is NFC, case-insensitive, diacritic-sensitive, and single-substring', () => {
  assert.equal(MAX_FREE_NOTE_LENGTH, 20000);

  // Diacritic-sensitive: "tuan" must NOT match "tuần"
  assert.equal(matchesJournalSearch('Kế hoạch tuần mới', 'tuan'), false);
  assert.equal(matchesJournalSearch('Kế hoạch tuần mới', 'tuần'), true);

  // Case-insensitive + Vietnamese đ/Đ + diacritic distinction with đ/d
  assert.equal(matchesJournalSearch('Đọc sách đêm khuya', 'đọc sách'), true);
  assert.equal(matchesJournalSearch('ĐỌC SÁCH ĐÊM KHUYA', 'đọc'), true);
  assert.equal(matchesJournalSearch('HỌC BÀI TỐI', 'học bài'), true);
  assert.equal(matchesJournalSearch('Đặt mục tiêu', 'dat'), false);
  assert.equal(matchesJournalSearch('Đặt mục tiêu', 'đặt'), true);

  // NFC vs NFD normalization
  const nfdText = 'Học bài cuối tuần'.normalize('NFD');
  const nfcQuery = '  CUỐI TUẦN  '.normalize('NFC');
  assert.equal(matchesJournalSearch(nfdText, nfcQuery), true);

  // Empty / whitespace-only query returns true; multi-word non-contiguous words do NOT match
  assert.equal(matchesJournalSearch('Bất kỳ ghi chú nào', '   '), true);
  assert.equal(matchesJournalSearch('Hôm nay tôi đi bộ', 'hôm bộ'), false);
});

test('formatJournalDateGroupLabel and groupFreeNotesByDate group by rollover effective date, newest day & note first', () => {
  assert.equal(formatJournalDateGroupLabel('2026-12-10', '2026-12-10', 'vi'), 'Hôm nay');
  assert.equal(formatJournalDateGroupLabel('2026-12-10', '2026-12-10', 'en'), 'Today');
  assert.equal(formatJournalDateGroupLabel('2026-12-09', '2026-12-10', 'vi'), 'Hôm qua');
  assert.equal(formatJournalDateGroupLabel('2026-12-09', '2026-12-10', 'en'), 'Yesterday');
  assert.equal(formatJournalDateGroupLabel('2026-12-07', '2026-12-10', 'vi'), 'T2, 7 Thg 12');
  assert.equal(formatJournalDateGroupLabel('2026-12-07', '2026-12-10', 'en'), 'Mon, Dec 7');
  assert.equal(formatJournalDateGroupLabel('2025-12-07', '2026-12-10', 'vi'), 'CN, 7 Thg 12, 2025');
  assert.equal(formatJournalDateGroupLabel('2025-12-07', '2026-12-10', 'en'), 'Sun, Dec 7, 2025');

  const nMorning = createFreeNote({
    id: 'n-morning',
    note: 'Sáng sớm',
    dateKey: '2026-12-10',
    occurredAt: new Date(2026, 11, 10, 8, 0, 0).toISOString(),
    hasTime: true,
    now: new Date(2026, 11, 10, 8, 0, 0),
  });
  const nEvening = createFreeNote({
    id: 'n-evening',
    note: 'Buổi tối',
    dateKey: '2026-12-10',
    occurredAt: new Date(2026, 11, 10, 21, 30, 0).toISOString(),
    hasTime: true,
    now: new Date(2026, 11, 10, 21, 30, 0),
  });
  // Late-night 01:15 on 2026-12-10 falls into 2026-12-09 when dayRolloverHour = 3
  const nLate = createFreeNote({
    id: 'n-late',
    note: 'Đêm muộn',
    dateKey: '2026-12-09',
    dayRolloverHour: 3,
    now: new Date(2026, 11, 10, 1, 15, 0),
  });
  const otherHabitNote = makeEntry({
    id: 'other-note',
    habitId: 'h-count',
    kind: 'note',
    dateKey: '2026-12-10',
    note: 'Không được lẫn vào Nhật ký',
  });

  const groups = groupFreeNotesByDate([nMorning, nLate, otherHabitNote, nEvening], {
    todayKey: '2026-12-10',
    dayRolloverHour: 3,
    lang: 'vi',
  });

  assert.equal(groups.length, 2);
  assert.equal(groups[0].label, 'Hôm nay');
  assert.deepEqual(
    groups[0].entries.map((e) => e.id),
    ['n-evening', 'n-morning'],
  );
  assert.equal(groups[1].label, 'Hôm qua');
  assert.deepEqual(
    groups[1].entries.map((e) => e.id),
    ['n-late'],
  );
});

test('calculateJournalStreaks and formatJournalHeaderSubtitle handle day/week habits, zero words, zero streak, and archived/missing habit', () => {
  const habit = makeHabit({
    id: 'h-journal',
    type: 'journal',
    target: 2,
    unit: 'từ',
    goalPeriod: 'day',
    createdAt: '2026-12-01T00:00:00.000Z',
  });

  const entries: HabitEntry[] = [
    createFreeNote({
      id: 'd8',
      note: 'Một hai ba',
      dateKey: '2026-12-08',
      now: new Date(2026, 11, 8, 12, 0, 0),
    }),
    createFreeNote({
      id: 'd9',
      note: 'Bốn năm',
      dateKey: '2026-12-09',
      now: new Date(2026, 11, 9, 12, 0, 0),
    }),
    createFreeNote({
      id: 'd10',
      note: 'Sáu bảy tám chín',
      dateKey: '2026-12-10',
      now: new Date(2026, 11, 10, 14, 0, 0),
    }),
  ];
  const nowMs = new Date(2026, 11, 10, 15, 0, 0).getTime();

  // Both streak > 0 and today words > 0
  assert.equal(
    formatJournalHeaderSubtitle({ habit, entries, todayKey: '2026-12-10', lang: 'vi', nowMs }),
    '3 ngày liên tiếp · 4 từ hôm nay',
  );
  assert.equal(
    formatJournalHeaderSubtitle({ habit, entries, todayKey: '2026-12-10', lang: 'en', nowMs }),
    '3 days in a row · 4 words today',
  );

  // Streak > 0 from Dec 08-09, 0 words today on Dec 10
  const noToday = entries.slice(0, 2);
  assert.equal(
    formatJournalHeaderSubtitle({ habit, entries: noToday, todayKey: '2026-12-10', lang: 'vi', nowMs }),
    '2 ngày liên tiếp · Hôm nay chưa viết',
  );
  assert.equal(
    formatJournalHeaderSubtitle({ habit, entries: noToday, todayKey: '2026-12-10', lang: 'en', nowMs }),
    '2 days in a row · Nothing written today',
  );

  // Streak = 0 (4 words < target 10, no prior streak), words > 0 today -> omits streak prefix
  assert.equal(
    formatJournalHeaderSubtitle({
      habit: { ...habit, target: 10 },
      entries: [entries[2]],
      todayKey: '2026-12-10',
      lang: 'vi',
      nowMs,
    }),
    '4 từ hôm nay',
  );
  assert.equal(
    formatJournalHeaderSubtitle({
      habit: { ...habit, target: 10 },
      entries: [entries[2]],
      todayKey: '2026-12-10',
      lang: 'en',
      nowMs,
    }),
    '4 words today',
  );
  // When today's own target IS met (4 >= 2), streak becomes 1
  assert.equal(
    formatJournalHeaderSubtitle({ habit, entries: [entries[2]], todayKey: '2026-12-10', lang: 'vi', nowMs }),
    '1 ngày liên tiếp · 4 từ hôm nay',
  );

  // Streak = 0 and 0 words today
  assert.equal(
    formatJournalHeaderSubtitle({ habit, entries: [], todayKey: '2026-12-10', lang: 'vi', nowMs }),
    'Hôm nay chưa viết',
  );

  // Weekly goalPeriod streak + subtitle
  const weekHabit = makeHabit({
    id: 'h-journal-week',
    type: 'journal',
    target: 1,
    unit: 'lần',
    goalPeriod: 'week',
    createdAt: '2026-11-25T00:00:00.000Z',
  });
  const weekEntries: HabitEntry[] = [
    createFreeNote({
      id: 'w1',
      note: 'Tuần trước',
      dateKey: '2026-12-03',
      now: new Date(2026, 11, 3, 12, 0, 0),
    }),
    createFreeNote({
      id: 'w2',
      note: 'Tuần này một hai',
      dateKey: '2026-12-10',
      now: new Date(2026, 11, 10, 12, 0, 0),
    }),
  ];
  const weekStreaks = calculateJournalStreaks(weekHabit, weekEntries, '2026-12-10', 0, nowMs);
  assert.equal(weekStreaks.currentStreak, 2);
  assert.equal(
    formatJournalHeaderSubtitle({ habit: weekHabit, entries: weekEntries, todayKey: '2026-12-10', lang: 'vi', nowMs }),
    '2 tuần liên tiếp · 4 từ hôm nay',
  );

  // Monthly & yearly goalPeriod subtitle units
  const monthHabit = makeHabit({
    id: 'h-journal-month',
    type: 'journal',
    target: 1,
    unit: 'lần',
    goalPeriod: 'month',
    createdAt: '2026-11-01T00:00:00.000Z',
  });
  assert.equal(
    formatJournalHeaderSubtitle({ habit: monthHabit, entries: weekEntries, todayKey: '2026-12-10', lang: 'vi', nowMs }),
    '1 tháng liên tiếp · 4 từ hôm nay',
  );
  const yearHabit = makeHabit({
    id: 'h-journal-year',
    type: 'journal',
    target: 1,
    unit: 'lần',
    goalPeriod: 'year',
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(
    formatJournalHeaderSubtitle({ habit: yearHabit, entries: weekEntries, todayKey: '2026-12-10', lang: 'vi', nowMs }),
    '1 năm liên tiếp · 4 từ hôm nay',
  );

  // Archived / deleted / null habit returns null
  assert.equal(
    formatJournalHeaderSubtitle({
      habit: { ...habit, archived: true },
      entries,
      todayKey: '2026-12-10',
    }),
    null,
  );
  assert.equal(
    formatJournalHeaderSubtitle({
      habit: null,
      entries,
      todayKey: '2026-12-10',
    }),
    null,
  );
});

