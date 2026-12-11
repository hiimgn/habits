export type FlipLayoutAction = 'reset' | 'animate' | 'skip';

export interface FlipLayoutDecisionInput {
  prevContext: string;
  nextContext: string;
  prevOrderSignature: string;
  nextOrderSignature: string;
  reducedMotion: boolean;
}

/**
 * Pure decision function for PeriodHabitGrid's FLIP slide effect:
 * - Returns `'reset'` on first paint or context changes (date/day/filter/viewMode) -> snap without animating.
 * - Returns `'skip'` when orderSignature has not changed -> 0 FLIP measurements/animations.
 * - Returns `'animate'` ONLY when context matches, orderSignature changed, and reducedMotion is false.
 */
export function shouldRunFlipLayout({
  prevContext,
  nextContext,
  prevOrderSignature,
  nextOrderSignature,
  reducedMotion,
}: FlipLayoutDecisionInput): FlipLayoutAction {
  const contextChanged = prevContext !== nextContext;
  const isFirstPaint = prevOrderSignature === '';
  if (contextChanged || isFirstPaint) {
    return 'reset';
  }
  if (prevOrderSignature === nextOrderSignature) {
    return 'skip';
  }
  return reducedMotion ? 'reset' : 'animate';
}

export interface MeasuredPillRect {
  left: number;
  top: number;
  width: number;
  height: number;
  visible: boolean;
}

export function hasMeasuredRectChanged(
  prev: MeasuredPillRect,
  next: MeasuredPillRect,
): boolean {
  return (
    prev.left !== next.left ||
    prev.top !== next.top ||
    prev.width !== next.width ||
    prev.height !== next.height ||
    prev.visible !== next.visible
  );
}

export interface HeatmapMetricsSnapshot {
  containerWidthCss: number;
  cellCss: number;
  gapCss: number;
}

/**
 * Equality guard for YearlyHeatmapGrid ResizeObserver metrics.
 * Ignores sub-0.5px width noise and sub-0.01px gap noise so fractional DPR
 * or rounding fluctuations never re-trigger ResizeObserver state updates.
 */
export function hasHeatmapMetricsChanged(
  prev: HeatmapMetricsSnapshot,
  next: HeatmapMetricsSnapshot,
): boolean {
  return (
    Math.abs(prev.containerWidthCss - next.containerWidthCss) >= 0.5 ||
    Math.abs(prev.gapCss - next.gapCss) >= 0.01
  );
}
