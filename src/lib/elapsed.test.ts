import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatElapsedAriaLabel,
  formatElapsedCompact,
  formatElapsedFromSeconds,
  formatElapsedParts,
  formatElapsedTwoLines,
} from './elapsed';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

test('formatElapsedParts & formatElapsedCompact handle invalid, negative, and boundary inputs', () => {
  assert.deepEqual(formatElapsedParts(0), [{ value: 0, unit: 's' }]);
  assert.equal(formatElapsedCompact(0), '0s');
  assert.equal(formatElapsedCompact(-5000), '0s');
  assert.equal(formatElapsedCompact(Number.NaN), '0s');
  assert.equal(formatElapsedCompact(Number.POSITIVE_INFINITY), '0s');
  assert.equal(formatElapsedCompact(null as unknown as number), '0s');
  assert.equal(formatElapsedCompact(undefined as unknown as number), '0s');

  // Truncation (never round up)
  assert.equal(formatElapsedCompact(54 * SEC), '54s');
  assert.equal(formatElapsedCompact(59 * SEC), '59s');
  assert.equal(formatElapsedCompact(59 * SEC + 999), '59s');

  // 1 minute boundary
  assert.deepEqual(formatElapsedParts(60 * SEC), [
    { value: 1, unit: 'm' },
    { value: 0, unit: 's' },
  ]);
  assert.equal(formatElapsedCompact(60 * SEC), '1m 00s');
  assert.equal(formatElapsedCompact(36 * MIN + 7 * SEC), '36m 07s');
  assert.equal(formatElapsedCompact(3599 * SEC), '59m 59s');

  // 1 hour boundary
  assert.deepEqual(formatElapsedParts(3600 * SEC), [
    { value: 1, unit: 'h' },
    { value: 0, unit: 'm' },
    { value: 0, unit: 's' },
  ]);
  assert.equal(formatElapsedCompact(3600 * SEC), '1h 00m 00s');
  assert.equal(formatElapsedCompact(1 * HOUR + 5 * SEC), '1h 00m 05s');
  assert.equal(formatElapsedCompact(7 * HOUR + 2 * MIN + 45 * SEC), '7h 02m 45s');
  assert.equal(formatElapsedCompact(86399 * SEC), '23h 59m 59s');

  // 1 day boundary (drops seconds)
  assert.deepEqual(formatElapsedParts(86400 * SEC), [
    { value: 1, unit: 'd' },
    { value: 0, unit: 'h' },
    { value: 0, unit: 'm' },
  ]);
  assert.equal(formatElapsedCompact(86400 * SEC), '1d 00h 00m');
  assert.equal(formatElapsedCompact(3 * DAY + 4 * HOUR + 20 * MIN + 59 * SEC), '3d 04h 20m');
});

test('formatElapsedFromSeconds safely wraps stored seconds', () => {
  assert.equal(formatElapsedFromSeconds(0), '0s');
  assert.equal(formatElapsedFromSeconds(-12), '0s');
  assert.equal(formatElapsedFromSeconds(Number.NaN), '0s');
  assert.equal(formatElapsedFromSeconds(3 * 86400 + 4 * 3600 + 20 * 60), '3d 04h 20m');
});

test('formatElapsedTwoLines preserves single line for 1-2 units and splits 3rd unit onto line2', () => {
  assert.deepEqual(formatElapsedTwoLines(54 * SEC), { line1: '54s', line2: '' });
  assert.deepEqual(formatElapsedTwoLines(36 * MIN + 7 * SEC), { line1: '36m 07s', line2: '' });
  assert.deepEqual(formatElapsedTwoLines(7 * HOUR + 2 * MIN + 45 * SEC), {
    line1: '7h 02m',
    line2: '45s',
  });
  assert.deepEqual(formatElapsedTwoLines(3 * DAY + 4 * HOUR + 20 * MIN), {
    line1: '3d 04h',
    line2: '20m',
  });
});

test('formatElapsedAriaLabel outputs localized readable words', () => {
  assert.equal(formatElapsedAriaLabel(0, 'vi'), '0 giây');
  assert.equal(formatElapsedAriaLabel(0, 'en'), '0 seconds');
  assert.equal(formatElapsedAriaLabel(54 * SEC, 'vi'), '54 giây');
  assert.equal(formatElapsedAriaLabel(1 * SEC, 'en'), '1 second');
  assert.equal(
    formatElapsedAriaLabel(7 * HOUR + 2 * MIN + 45 * SEC, 'vi'),
    '7 giờ 2 phút 45 giây',
  );
  assert.equal(
    formatElapsedAriaLabel(7 * HOUR + 2 * MIN + 45 * SEC, 'en'),
    '7 hours 2 minutes 45 seconds',
  );
  assert.equal(
    formatElapsedAriaLabel(3 * DAY + 4 * HOUR + 20 * MIN, 'vi'),
    '3 ngày 4 giờ 20 phút',
  );
  assert.equal(
    formatElapsedAriaLabel(1 * DAY + 1 * HOUR + 1 * MIN, 'en'),
    '1 day 1 hour 1 minute',
  );
});
