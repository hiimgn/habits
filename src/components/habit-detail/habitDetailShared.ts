import { resolveEntryTimestampIso } from '@/lib/date';
import type { Lang } from '@/lib/i18n';
import type { HabitEntry } from '@/types/habit';

export type DetailTab = 'track' | 'stats' | 'history';

const EN_FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function formatEntryDateTime(entry: HabitEntry): string {
  const [y, m, d] = entry.dateKey.split('-');
  const datePart = y && m && d ? `${d}/${m}/${y}` : entry.dateKey;
  if (entry.hasTime === false && !entry.timestamp) return datePart;
  const iso =
    entry.kind === 'measure' || entry.timestamp
      ? resolveEntryTimestampIso(entry)
      : entry.occurredAt;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return datePart;
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${datePart} ${hh}:${mm}`;
}

export function formatModalDate(dateKey: string, lang: Lang): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  if (lang === 'vi') {
    return `${d} Tháng ${m} ${y}`;
  }
  return `${EN_FULL_MONTHS[m - 1] || 'January'} ${d}, ${y}`;
}
