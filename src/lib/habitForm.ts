import type { Lang } from '@/lib/i18n';

export function clampCustomPeriodDays(value: number | string): number {
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return 2;
  return Math.max(2, Math.min(365, Math.round(num)));
}

/** Concise mode-only summary shown on the Timer row pill in HabitFormBody. */
export function getTimerModeSummary(
  mode: 'stopwatch' | 'countdown',
  lang: Lang,
): string {
  if (mode === 'countdown') {
    return lang === 'vi' ? 'Đếm ngược' : 'Countdown';
  }
  return lang === 'vi' ? 'Bấm giờ' : 'Stopwatch';
}
