import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SWIPE_MAX_THRESHOLD_PX,
  resolveSwipeOutcome,
} from './useMonthSwipe';
import { getMonthCalendarGrid } from './date';

test('resolveSwipeOutcome switches to prev or next when drag meets threshold', () => {
  // Narrow screen (width 300 -> threshold = 300 * 0.16 = 48px)
  assert.equal(resolveSwipeOutcome(48, 300), 'prev');
  assert.equal(resolveSwipeOutcome(90, 300), 'prev');
  assert.equal(resolveSwipeOutcome(-48, 300), 'next');
  assert.equal(resolveSwipeOutcome(-90, 300), 'next');

  // Wide screen (width 600 -> threshold capped at SWIPE_MAX_THRESHOLD_PX = 54px)
  assert.equal(resolveSwipeOutcome(SWIPE_MAX_THRESHOLD_PX, 600), 'prev');
  assert.equal(resolveSwipeOutcome(-SWIPE_MAX_THRESHOLD_PX, 600), 'next');
});

test('resolveSwipeOutcome resets when drag is strictly below threshold', () => {
  // Narrow screen (width 300 -> threshold = 48px)
  assert.equal(resolveSwipeOutcome(47.9, 300), 'reset');
  assert.equal(resolveSwipeOutcome(-47.9, 300), 'reset');

  // Wide screen (width 600 -> threshold = 54px)
  assert.equal(resolveSwipeOutcome(53.5, 600), 'reset');
  assert.equal(resolveSwipeOutcome(-53.5, 600), 'reset');
});

test('resolveSwipeOutcome resets cleanly when dx = 0 or non-finite', () => {
  assert.equal(resolveSwipeOutcome(0, 320), 'reset');
  assert.equal(resolveSwipeOutcome(-0, 320), 'reset');
  assert.equal(resolveSwipeOutcome(Number.NaN, 320), 'reset');
  assert.equal(resolveSwipeOutcome(Number.POSITIVE_INFINITY, 320), 'reset');
  // Falls back to default width 320 (threshold 51.2px) when width <= 0
  assert.equal(resolveSwipeOutcome(51, 0), 'reset');
  assert.equal(resolveSwipeOutcome(52, 0), 'prev');
  assert.equal(resolveSwipeOutcome(-52, -100), 'next');
});

test('getMonthCalendarGrid yields 4, 5, or 6 Monday-first rows depending on the month', () => {
  // Feb 2027: Feb 1 is Monday, 28 days -> exact 4 rows (28 cells)
  const feb2027 = getMonthCalendarGrid(2027, 1);
  assert.equal(feb2027.length, 28);
  assert.equal(feb2027[0]?.dateKey, '2027-02-01');
  assert.equal(feb2027[27]?.dateKey, '2027-02-28');
  assert.equal(feb2027.every((cell) => cell.inMonth), true);

  // Dec 2026: Dec 1 is Tuesday, 31 days -> 5 rows (35 cells)
  const dec2026 = getMonthCalendarGrid(2026, 11);
  assert.equal(dec2026.length, 35);
  assert.equal(dec2026[0]?.dateKey, '2026-11-30');
  assert.equal(dec2026[0]?.inMonth, false);
  assert.equal(dec2026[1]?.dateKey, '2026-12-01');
  assert.equal(dec2026[1]?.inMonth, true);

  // Aug 2026: Aug 1 is Saturday, 31 days -> 6 rows (42 cells)
  const aug2026 = getMonthCalendarGrid(2026, 7);
  assert.equal(aug2026.length, 42);
  assert.equal(aug2026[0]?.dateKey, '2026-07-27');
  assert.equal(aug2026[5]?.dateKey, '2026-08-01');
  assert.equal(aug2026[41]?.dateKey, '2026-09-06');
});

