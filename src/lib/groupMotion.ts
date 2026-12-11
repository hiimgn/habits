import {
  GROUP_COLLAPSE_DURATION_MS,
  GROUP_COLLAPSE_HEIGHT_DELAY_MS,
  GROUP_COLLAPSE_STAGGER_MS,
  GROUP_EXPAND_STAGGER_MS,
  GROUP_HEIGHT_DURATION_MS,
  GROUP_MOTION_EASING,
  GROUP_STAGGER_MAX_CARDS,
} from '@/lib/motionTiming';

export type GroupMotionDirection = 'collapse' | 'expand';

/**
 * Pure delay calculator (ms) for cards in a collapsing or expanding group.
 * - `collapse`: bottom card starts first (`0ms`), moving upward; only the bottom
 *   `GROUP_STAGGER_MAX_CARDS` (4) cards get distinct staggered delays, while all cards above
 *   share the 4th-from-bottom delay (`(4 - 1) * 35 = 105ms`).
 * - `expand`: top card starts first (`0ms`), moving downward; only the top
 *   `GROUP_STAGGER_MAX_CARDS` (4) cards get distinct staggered delays, while cards from index 4
 *   onward share the 4th card's delay (`(4 - 1) * 45 = 135ms`).
 */
export function getGroupCardDelays(
  cardCount: number,
  direction: GroupMotionDirection,
): number[] {
  if (!Number.isFinite(cardCount) || cardCount <= 0) {
    return [];
  }
  const count = Math.floor(cardCount);
  const maxTier = Math.max(0, GROUP_STAGGER_MAX_CARDS - 1);
  const delays = new Array<number>(count);

  if (direction === 'collapse') {
    for (let i = 0; i < count; i++) {
      const distanceFromBottom = count - 1 - i;
      const tier = Math.min(maxTier, distanceFromBottom);
      delays[i] = tier * GROUP_COLLAPSE_STAGGER_MS;
    }
  } else {
    for (let i = 0; i < count; i++) {
      const tier = Math.min(maxTier, i);
      delays[i] = tier * GROUP_EXPAND_STAGGER_MS;
    }
  }

  return delays;
}

export interface GroupCollapseTimings {
  cardDurationMs: number;
  heightDurationMs: number;
  heightDelayMs: number;
  settleDurationMs: number;
  cardDelays: number[];
  easing: string;
}

export function getGroupCollapseTimings(
  cardCount: number,
  direction: GroupMotionDirection,
  reducedMotion: boolean,
): GroupCollapseTimings {
  const count = Math.max(0, Math.floor(cardCount));
  if (reducedMotion) {
    return {
      cardDurationMs: 0,
      heightDurationMs: 0,
      heightDelayMs: 0,
      settleDurationMs: 0,
      cardDelays: new Array<number>(count).fill(0),
      easing: GROUP_MOTION_EASING,
    };
  }

  const cardDelays = getGroupCardDelays(count, direction);
  const maxCardDelay = cardDelays.reduce((max, d) => (d > max ? d : max), 0);
  const heightDelayMs = direction === 'collapse' ? GROUP_COLLAPSE_HEIGHT_DELAY_MS : 0;
  const settleDurationMs = Math.max(
    GROUP_HEIGHT_DURATION_MS + heightDelayMs,
    maxCardDelay + GROUP_COLLAPSE_DURATION_MS,
  );

  return {
    cardDurationMs: GROUP_COLLAPSE_DURATION_MS,
    heightDurationMs: GROUP_HEIGHT_DURATION_MS,
    heightDelayMs,
    settleDurationMs,
    cardDelays,
    easing: GROUP_MOTION_EASING,
  };
}

/**
 * Computes upward Y offset (negative px) so cards tuck behind the header / top card like a deck.
 * Capped at `-292px` so tall Monthly/Yearly cards slide smoothly into the top stack.
 */
export function computeStackOffsetPx(offsetTop: number | null, index: number): number {
  const baseOffset =
    offsetTop !== null && Number.isFinite(offsetTop) && offsetTop >= 0
      ? offsetTop
      : index * 56;
  return -(Math.min(baseOffset, 280) + 12);
}

export interface GroupCollapseMotionState {
  contextKey: string;
  isCollapsed: boolean;
  contextSnapPending: boolean;
  shouldAnimate: boolean;
  isAnimating: boolean;
  direction: GroupMotionDirection | null;
  settledHidden: boolean;
}

export function createInitialGroupCollapseMotionState(
  contextKey: string,
  isCollapsed: boolean,
): GroupCollapseMotionState {
  return {
    contextKey,
    isCollapsed,
    contextSnapPending: false,
    shouldAnimate: false,
    isAnimating: false,
    direction: null,
    settledHidden: isCollapsed,
  };
}

/**
 * Pure state reducer for reversible group collapse/expand animations.
 * Enforces all 5 no-animation rules:
 * 1) Initial mount (`createInitialGroupCollapseMotionState`) -> no animation
 * 2) Context/date/filter switch (`prev.contextKey !== nextContextKey` or `prev.contextSnapPending`) -> snap immediately
 * 3) Tab return (component remounts with initial state) -> no animation
 * 4) Restrict-only groups defaulted collapsed on open -> no animation
 * 5) `reducedMotion === true` -> snap immediately
 *
 * Within the same settled context (`!contextSnapPending && !reducedMotion`), toggling `isCollapsed`
 * triggers `shouldAnimate: true`, `isAnimating: true`, and reverses smoothly mid-flight if toggled again.
 */
export function reduceGroupCollapseMotion(
  prev: GroupCollapseMotionState,
  input: {
    contextKey: string;
    isCollapsed: boolean;
    reducedMotion: boolean;
  },
): GroupCollapseMotionState {
  if (input.reducedMotion) {
    if (
      prev.contextKey === input.contextKey &&
      prev.isCollapsed === input.isCollapsed &&
      !prev.contextSnapPending &&
      !prev.shouldAnimate &&
      !prev.isAnimating &&
      prev.direction === null &&
      prev.settledHidden === input.isCollapsed
    ) {
      return prev;
    }
    return {
      contextKey: input.contextKey,
      isCollapsed: input.isCollapsed,
      contextSnapPending: false,
      shouldAnimate: false,
      isAnimating: false,
      direction: null,
      settledHidden: input.isCollapsed,
    };
  }

  if (prev.contextKey !== input.contextKey) {
    return {
      contextKey: input.contextKey,
      isCollapsed: input.isCollapsed,
      contextSnapPending: true,
      shouldAnimate: false,
      isAnimating: false,
      direction: null,
      settledHidden: input.isCollapsed,
    };
  }

  if (prev.contextSnapPending) {
    if (
      prev.isCollapsed === input.isCollapsed &&
      !prev.shouldAnimate &&
      !prev.isAnimating &&
      prev.settledHidden === input.isCollapsed
    ) {
      return prev;
    }
    return {
      ...prev,
      isCollapsed: input.isCollapsed,
      shouldAnimate: false,
      isAnimating: false,
      direction: null,
      settledHidden: input.isCollapsed,
    };
  }

  if (prev.isCollapsed === input.isCollapsed) {
    return prev;
  }

  return {
    contextKey: input.contextKey,
    isCollapsed: input.isCollapsed,
    contextSnapPending: false,
    shouldAnimate: true,
    isAnimating: true,
    direction: input.isCollapsed ? 'collapse' : 'expand',
    settledHidden: false,
  };
}

export function completeGroupCollapseMotion(
  prev: GroupCollapseMotionState,
): GroupCollapseMotionState {
  if (!prev.isAnimating && !prev.shouldAnimate && prev.settledHidden === prev.isCollapsed) {
    return prev;
  }
  return {
    ...prev,
    shouldAnimate: false,
    isAnimating: false,
    settledHidden: prev.isCollapsed,
  };
}

export function clearContextSnapPending(
  prev: GroupCollapseMotionState,
): GroupCollapseMotionState {
  if (!prev.contextSnapPending) return prev;
  return {
    ...prev,
    contextSnapPending: false,
  };
}

/**
 * Pure framework-agnostic controller encapsulating group collapse/expand motion state & settle timers.
 * Mirrors `DelayedCompletionController` for deterministic Node unit testing of mid-flight reversals
 * and timer cancellation.
 */
export class GroupCollapseMotionController {
  private state: GroupCollapseMotionState;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(initialContextKey: string, initialCollapsed: boolean) {
    this.state = createInitialGroupCollapseMotionState(initialContextKey, initialCollapsed);
  }

  getState(): GroupCollapseMotionState {
    return this.state;
  }

  hasPendingTimer(): boolean {
    return this.settleTimer !== null;
  }

  sync(
    input: {
      contextKey: string;
      isCollapsed: boolean;
      cardCount: number;
      reducedMotion: boolean;
    },
    onSettle?: () => void,
  ): GroupCollapseMotionState {
    if (this.disposed) return this.state;

    const prev = this.state;
    const next = reduceGroupCollapseMotion(prev, {
      contextKey: input.contextKey,
      isCollapsed: input.isCollapsed,
      reducedMotion: input.reducedMotion,
    });
    this.state = next;

    if (next.contextSnapPending || input.reducedMotion) {
      this.clearSettleTimer();
      return this.state;
    }

    if (next !== prev && next.isAnimating && next.direction) {
      this.clearSettleTimer();
      const timings = getGroupCollapseTimings(
        input.cardCount,
        next.direction,
        input.reducedMotion,
      );
      this.settleTimer = setTimeout(() => {
        this.settleTimer = null;
        if (this.disposed) return;
        this.state = completeGroupCollapseMotion(this.state);
        onSettle?.();
      }, timings.settleDurationMs + 24);
    }

    return this.state;
  }

  flushPostPaint(): void {
    this.state = clearContextSnapPending(this.state);
  }

  clearSettleTimer(): void {
    if (this.settleTimer !== null) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.clearSettleTimer();
  }
}
