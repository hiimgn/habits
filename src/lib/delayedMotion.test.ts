import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCardTimeProgress, formatHoursCompact } from './date';
import {
  AUTO_COLLAPSE_DELAY_MS,
  FLIP_SLIDE_DURATION_MS,
  SHEET_CLOSE_SETTLE_MS,
  SORT_DELAY_MS,
} from './motionTiming';
import {
  DelayedCompletionController,
  GroupAutoCollapseController,
} from './useDelayedCompletionMap';

test('centralized timing constants match specification', () => {
  assert.equal(SORT_DELAY_MS, 1500);
  assert.equal(AUTO_COLLAPSE_DELAY_MS, 1500);
  assert.equal(FLIP_SLIDE_DURATION_MS, 280);
  assert.equal(SHEET_CLOSE_SETTLE_MS, 500);
});

test('DelayedCompletionController defers countdown while isPageCovered=true and starts 1500ms timer only after uncover', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const ctrl = new DelayedCompletionController(SORT_DELAY_MS);
  const ctx = '2026-12-10|2026-12-10|today';
  let commits = 0;
  const onCommit = () => {
    commits += 1;
  };

  // Initial mount (uncovered)
  const initial = new Map<string, boolean>([
    ['h1', false],
    ['h2', false],
  ]);
  ctrl.sync(initial, ctx, onCommit, false);
  assert.equal(ctrl.getSnapshot(initial, ctx).get('h1'), false);

  // Sheet opens (covered) -> habit h1 completed inside sheet
  const doneH1 = new Map<string, boolean>([
    ['h1', true],
    ['h2', false],
  ]);
  ctrl.sync(doneH1, ctx, onCommit, true);
  assert.equal(ctrl.hasPendingTimers(), false);

  // Even after 5000ms while sheet remains open / settling, card does NOT slide
  t.mock.timers.tick(5000);
  assert.equal(commits, 0);
  assert.equal(ctrl.getSnapshot(doneH1, ctx).get('h1'), false);

  // Sheet finishes closing -> isPageCovered flips false -> 1500ms timer begins
  ctrl.sync(doneH1, ctx, onCommit, false);
  assert.equal(ctrl.hasPendingTimers(), true);

  t.mock.timers.tick(1499);
  assert.equal(commits, 0);
  assert.equal(ctrl.getSnapshot(doneH1, ctx).get('h1'), false);

  t.mock.timers.tick(1);
  assert.equal(commits, 1);
  assert.equal(ctrl.getSnapshot(doneH1, ctx).get('h1'), true);

  ctrl.dispose();
});

test('DelayedCompletionController cancels active countdown when covered mid-wait and restarts full 1500ms on uncover', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const ctrl = new DelayedCompletionController(SORT_DELAY_MS);
  const ctx = '2026-12-10|2026-12-10|today';
  let commits = 0;
  const onCommit = () => {
    commits += 1;
  };

  const base = new Map<string, boolean>([
    ['h1', false],
    ['h2', false],
  ]);
  ctrl.sync(base, ctx, onCommit, false);

  // Complete uncovered -> starts 1500ms timer
  const doneH1 = new Map<string, boolean>([
    ['h1', true],
    ['h2', false],
  ]);
  ctrl.sync(doneH1, ctx, onCommit, false);
  t.mock.timers.tick(900);
  assert.equal(commits, 0);

  // User opens another sheet before 1500ms finishes -> cancels timer
  ctrl.sync(doneH1, ctx, onCommit, true);
  assert.equal(ctrl.hasPendingTimers(), false);
  t.mock.timers.tick(4000);
  assert.equal(commits, 0);
  assert.equal(ctrl.getSnapshot(doneH1, ctx).get('h1'), false);

  // Sheet closes -> full fresh 1500ms wait before commit
  ctrl.sync(doneH1, ctx, onCommit, false);
  t.mock.timers.tick(1499);
  assert.equal(commits, 0);
  t.mock.timers.tick(1);
  assert.equal(commits, 1);
  assert.equal(ctrl.getSnapshot(doneH1, ctx).get('h1'), true);

  ctrl.dispose();
});

test('DelayedCompletionController runs zero timers and does not slide if completed and undone while covered', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const ctrl = new DelayedCompletionController(SORT_DELAY_MS);
  const ctx = '2026-12-10|2026-12-10|today';
  let commits = 0;
  const onCommit = () => {
    commits += 1;
  };

  const incomplete = new Map<string, boolean>([['h1', false]]);
  ctrl.sync(incomplete, ctx, onCommit, false);

  // Open sheet -> +60 (complete) -> undo before closing sheet
  ctrl.sync(new Map([['h1', true]]), ctx, onCommit, true);
  ctrl.sync(incomplete, ctx, onCommit, true);

  // Close sheet -> latest real matches displayed delayed state -> zero timers
  ctrl.sync(incomplete, ctx, onCommit, false);
  assert.equal(ctrl.hasPendingTimers(), false);

  t.mock.timers.tick(5000);
  assert.equal(commits, 0);
  assert.equal(ctrl.getSnapshot(incomplete, ctx).get('h1'), false);

  ctrl.dispose();
});

test('DelayedCompletionController preserves pre-leave state across Journal/Calendar tab switch and waits SORT_DELAY_MS on return', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const ctrl = new DelayedCompletionController(SORT_DELAY_MS);
  const ctx = '2026-12-10|2026-12-10|today';
  let commits = 0;
  const onCommit = () => {
    commits += 1;
  };

  const beforeTabSwitch = new Map<string, boolean>([
    ['journal', false],
    ['other', false],
  ]);
  ctrl.sync(beforeTabSwitch, ctx, onCommit, false);

  // Switch to Journal tab (isPageCovered = true), write note -> journal habit completes
  const afterNote = new Map<string, boolean>([
    ['journal', true],
    ['other', false],
  ]);
  ctrl.sync(afterNote, ctx, onCommit, true);
  t.mock.timers.tick(3000);
  assert.equal(ctrl.getSnapshot(afterNote, ctx).get('journal'), false);
  assert.equal(commits, 0);

  // Switch back to Habits tab -> renders at old position first, waits 1500ms, then commits
  ctrl.sync(afterNote, ctx, onCommit, false);
  assert.equal(ctrl.getSnapshot(afterNote, ctx).get('journal'), false);

  t.mock.timers.tick(1499);
  assert.equal(commits, 0);
  t.mock.timers.tick(1);
  assert.equal(commits, 1);
  assert.equal(ctrl.getSnapshot(afterNote, ctx).get('journal'), true);

  // Date switch on strip commits immediately (0ms)
  const prevDay = new Map<string, boolean>([
    ['journal', false],
    ['other', true],
  ]);
  ctrl.sync(prevDay, '2026-12-09|2026-12-10|today', onCommit, false);
  assert.equal(ctrl.hasPendingTimers(), false);
  assert.equal(ctrl.getSnapshot(prevDay, '2026-12-09|2026-12-10|today').get('other'), true);

  ctrl.dispose();
});

test('GroupAutoCollapseController chains AUTO_COLLAPSE_DELAY_MS strictly after card slide completes and defers when covered', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const groupCtrl = new GroupAutoCollapseController(
    AUTO_COLLAPSE_DELAY_MS,
    FLIP_SLIDE_DURATION_MS,
  );
  let commits = 0;
  const onCommit = () => {
    commits += 1;
  };
  const ctx = '2026-12-10|2026-12-10|today';

  // Initial mount: h2 (incomplete) before h1 (done)
  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: false,
      reducedMotion: false,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: false,
          realGroupDone: false,
          orderSignature: 'h2,h1',
        },
      ],
    },
    onCommit,
  );

  // Card h2 commits and slides from 'h2,h1' -> 'h1,h2'
  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: false,
      reducedMotion: false,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: true,
          realGroupDone: true,
          orderSignature: 'h1,h2',
        },
      ],
    },
    onCommit,
  );

  // Must wait FLIP_SLIDE_DURATION_MS (280) + AUTO_COLLAPSE_DELAY_MS (1500) = 1780ms
  t.mock.timers.tick(FLIP_SLIDE_DURATION_MS + AUTO_COLLAPSE_DELAY_MS - 1);
  assert.equal(Boolean(groupCtrl.getRecordsSnapshot().day?.collapsed), false);

  t.mock.timers.tick(1);
  assert.equal(groupCtrl.getRecordsSnapshot().day?.collapsed, true);
  assert.equal(groupCtrl.getRecordsSnapshot().day?.source, 'auto');
  assert.equal(commits, 1);

  // Undo reopens auto-collapsed group cleanly
  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: false,
      reducedMotion: false,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: false,
          realGroupDone: false,
          orderSignature: 'h2,h1',
        },
      ],
    },
    onCommit,
  );
  assert.equal(groupCtrl.getRecordsSnapshot().day?.collapsed, false);

  // Re-complete with cover interrupting during AUTO_COLLAPSE_DELAY_MS
  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: false,
      reducedMotion: false,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: true,
          realGroupDone: true,
          orderSignature: 'h1,h2',
        },
      ],
    },
    onCommit,
  );

  t.mock.timers.tick(500);
  // Sheet opens while waiting to collapse
  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: true,
      reducedMotion: false,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: true,
          realGroupDone: true,
          orderSignature: 'h1,h2',
        },
      ],
    },
    onCommit,
  );
  t.mock.timers.tick(5000);
  assert.equal(Boolean(groupCtrl.getRecordsSnapshot().day?.collapsed), false);

  // Uncover -> restarts full AUTO_COLLAPSE_DELAY_MS (1500ms)
  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: false,
      reducedMotion: false,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: true,
          realGroupDone: true,
          orderSignature: 'h1,h2',
        },
      ],
    },
    onCommit,
  );
  t.mock.timers.tick(AUTO_COLLAPSE_DELAY_MS - 1);
  assert.equal(Boolean(groupCtrl.getRecordsSnapshot().day?.collapsed), false);
  t.mock.timers.tick(1);
  assert.equal(groupCtrl.getRecordsSnapshot().day?.collapsed, true);

  groupCtrl.dispose();
});

test('GroupAutoCollapseController skips slide wait on reducedMotion and cancels auto-collapse if undone while covered', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const groupCtrl = new GroupAutoCollapseController(
    AUTO_COLLAPSE_DELAY_MS,
    FLIP_SLIDE_DURATION_MS,
  );
  const ctx = '2026-12-10|2026-12-10|today';
  const noop = () => {};

  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: false,
      reducedMotion: true,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: false,
          realGroupDone: false,
          orderSignature: 'h2,h1',
        },
      ],
    },
    noop,
  );

  // Completed with reducedMotion -> waits exactly 1500ms (0ms slide)
  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: false,
      reducedMotion: true,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: true,
          realGroupDone: true,
          orderSignature: 'h1,h2',
        },
      ],
    },
    noop,
  );

  t.mock.timers.tick(600);
  // Cover opens, then habit undone inside cover
  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: true,
      reducedMotion: true,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: true,
          realGroupDone: false,
          orderSignature: 'h1,h2',
        },
      ],
    },
    noop,
  );
  // Uncover with realGroupDone still false -> must NEVER collapse
  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: false,
      reducedMotion: true,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: false,
          realGroupDone: false,
          orderSignature: 'h2,h1',
        },
      ],
    },
    noop,
  );
  t.mock.timers.tick(5000);
  assert.equal(Boolean(groupCtrl.getRecordsSnapshot().day?.collapsed), false);

  // Re-complete cleanly with reducedMotion -> collapses at exact 1500ms
  groupCtrl.sync(
    {
      dayKey: '2026-12-10',
      contextKey: ctx,
      isPageCovered: false,
      reducedMotion: true,
      groups: [
        {
          key: 'day',
          hasNormalHabits: true,
          delayedGroupDone: true,
          realGroupDone: true,
          orderSignature: 'h1,h2',
        },
      ],
    },
    noop,
  );
  t.mock.timers.tick(1499);
  assert.equal(Boolean(groupCtrl.getRecordsSnapshot().day?.collapsed), false);
  t.mock.timers.tick(1);
  assert.equal(groupCtrl.getRecordsSnapshot().day?.collapsed, true);

  groupCtrl.dispose();
});

test('formatCardTimeProgress handles hours decimals, minutes, locale separators, rounding, large numbers, and non-time units', () => {
  // Hours target (VI vs EN)
  assert.equal(formatCardTimeProgress(1.5, 2, 'giờ', 'vi'), '1,5 / 2h');
  assert.equal(formatCardTimeProgress(1.5, 2, 'hours', 'en'), '1.5 / 2h');

  // Zero progress with hours target
  assert.equal(formatCardTimeProgress(0, 2, 'giờ', 'vi'), '0 / 2h');
  assert.equal(formatCardTimeProgress(0, 2, 'hours', 'en'), '0 / 2h');

  // 80 minutes logged on a 2h habit (stored as 80/60 hours) -> 1,33 / 2h
  assert.equal(formatCardTimeProgress(80 / 60, 2, 'giờ', 'vi'), '1,33 / 2h');
  assert.equal(formatCardTimeProgress(80 / 60, 2, 'hours', 'en'), '1.33 / 2h');

  // Minutes target: unit shown once at end
  assert.equal(formatCardTimeProgress(15, 90, 'phút', 'vi'), '15 / 90m');
  assert.equal(formatCardTimeProgress(15, 90, 'min', 'en'), '15 / 90m');

  // Exceeding minutes target
  assert.equal(formatCardTimeProgress(150, 90, 'phút', 'vi'), '150 / 90m');
  assert.equal(formatCardTimeProgress(150, 90, 'min', 'en'), '150 / 90m');

  // Fractional target 1.5h with 0.75h progress
  assert.equal(formatCardTimeProgress(0.75, 1.5, 'giờ', 'vi'), '0,75 / 1,5h');
  assert.equal(formatCardTimeProgress(0.75, 1.5, 'hours', 'en'), '0.75 / 1.5h');

  // Tiny value rounding to 0
  assert.equal(formatCardTimeProgress(0.004, 2, 'giờ', 'vi'), '0 / 2h');
  assert.equal(formatCardTimeProgress(0.004, 2, 'hours', 'en'), '0 / 2h');

  // Large numbers
  assert.equal(formatCardTimeProgress(12345.678, 20000, 'giờ', 'vi'), '12345,68 / 20000h');
  assert.equal(formatCardTimeProgress(12500, 10000, 'min', 'en'), '12500 / 10000m');

  // Non-time units remain untouched
  assert.equal(formatCardTimeProgress(0, 1, 'lần', 'vi', 'lần'), '0 / 1 lần');
  assert.equal(formatCardTimeProgress(12, 25, 'từ', 'vi', 'từ'), '12 / 25 từ');
  assert.equal(formatCardTimeProgress(3, 8, 'cups', 'en', 'cups'), '3 / 8 cups');

  // Compact hours formatting unified to 'm' in both VI and EN
  assert.equal(formatHoursCompact(1.5, 'vi'), '1h 30m');
  assert.equal(formatHoursCompact(1.5, 'en'), '1h 30m');
  assert.equal(formatHoursCompact(0, 'vi', 0.5), '0m');
  assert.equal(formatHoursCompact(0, 'en', 0.5), '0m');
  assert.equal(formatHoursCompact(0, 'vi', 2), '0h');
});
