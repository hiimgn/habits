import type { Lang } from './i18n';

export type ElapsedUnit = 'd' | 'h' | 'm' | 's';

export interface ElapsedPart {
  value: number;
  unit: ElapsedUnit;
}

const DAY_SECONDS = 86400;
const HOUR_SECONDS = 3600;
const MINUTE_SECONDS = 60;

/**
 * Truncate raw milliseconds to whole non-negative seconds without rounding up.
 * Negative, NaN, or non-finite values default to 0.
 */
function normalizeElapsedSeconds(ms: number): number {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) {
    return 0;
  }
  return Math.floor(ms / 1000);
}

/**
 * Break elapsed milliseconds into ordered unit parts according to tier rules:
 * - >= 1d: d, h, m (drops seconds)
 * - 1h <= t < 1d: h, m, s
 * - 1m <= t < 1h: m, s
 * - < 1m (including 0, negative, NaN): s
 */
export function formatElapsedParts(ms: number): ElapsedPart[] {
  const totalSeconds = normalizeElapsedSeconds(ms);
  const days = Math.floor(totalSeconds / DAY_SECONDS);
  const hours = Math.floor((totalSeconds % DAY_SECONDS) / HOUR_SECONDS);
  const minutes = Math.floor((totalSeconds % HOUR_SECONDS) / MINUTE_SECONDS);
  const seconds = totalSeconds % MINUTE_SECONDS;

  if (days >= 1) {
    return [
      { value: days, unit: 'd' },
      { value: hours, unit: 'h' },
      { value: minutes, unit: 'm' },
    ];
  }
  if (hours >= 1) {
    return [
      { value: hours, unit: 'h' },
      { value: minutes, unit: 'm' },
      { value: seconds, unit: 's' },
    ];
  }
  if (minutes >= 1) {
    return [
      { value: minutes, unit: 'm' },
      { value: seconds, unit: 's' },
    ];
  }
  return [{ value: seconds, unit: 's' }];
}

function formatElapsedPartToken(part: ElapsedPart, index: number): string {
  const numStr = index === 0 ? String(part.value) : String(part.value).padStart(2, '0');
  return `${numStr}${part.unit}`;
}

/**
 * Format elapsed milliseconds as a compact single-line string:
 * e.g. "0s", "54s", "36m 07s", "7h 02m 45s", "3d 04h 20m".
 */
export function formatElapsedCompact(ms: number): string {
  const parts = formatElapsedParts(ms);
  return parts.map((part, idx) => formatElapsedPartToken(part, idx)).join(' ');
}

/**
 * Convenience wrapper when the stored duration is in whole seconds (e.g. reset entry.value).
 */
export function formatElapsedFromSeconds(seconds: number): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return formatElapsedCompact(0);
  }
  return formatElapsedCompact(seconds * 1000);
}

/**
 * Split elapsed milliseconds into two display lines for cards and hero boxes:
 * - >= 3 units: first 2 units on line1, 3rd unit on line2
 * - 1..2 units: all units on line1, empty string on line2
 */
export function formatElapsedTwoLines(ms: number): { line1: string; line2: string } {
  const tokens = formatElapsedParts(ms).map((part, idx) =>
    formatElapsedPartToken(part, idx),
  );
  if (tokens.length >= 3) {
    return {
      line1: tokens.slice(0, 2).join(' '),
      line2: tokens[2],
    };
  }
  return {
    line1: tokens.join(' '),
    line2: '',
  };
}

/**
 * Format elapsed milliseconds as full localized words for screen-reader aria-labels.
 */
export function formatElapsedAriaLabel(ms: number, lang: Lang = 'vi'): string {
  const parts = formatElapsedParts(ms);
  return parts
    .map((part) => {
      if (lang === 'vi') {
        const unitLabel =
          part.unit === 'd'
            ? 'ngày'
            : part.unit === 'h'
              ? 'giờ'
              : part.unit === 'm'
                ? 'phút'
                : 'giây';
        return `${part.value} ${unitLabel}`;
      }
      const singular =
        part.unit === 'd'
          ? 'day'
          : part.unit === 'h'
            ? 'hour'
            : part.unit === 'm'
              ? 'minute'
              : 'second';
      const unitLabel = part.value === 1 ? singular : `${singular}s`;
      return `${part.value} ${unitLabel}`;
    })
    .join(' ');
}
