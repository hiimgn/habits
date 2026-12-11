/**
 * Opt-in layout & render diagnostics gated strictly behind `?debug=layout`.
 * When the query parameter is absent, all helpers are immediate zero-allocation no-ops
 * with no timers, no observers, and no console output.
 */

let cachedEnabled: boolean | null = null;

export function isLayoutDebugEnabled(): boolean {
  if (cachedEnabled !== null) return cachedEnabled;
  if (typeof window === 'undefined') {
    cachedEnabled = false;
    return false;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    cachedEnabled = params.get('debug') === 'layout';
  } catch {
    cachedEnabled = false;
  }
  return cachedEnabled;
}

interface LayoutDebugCounters {
  renders: Record<string, number>;
  flipRuns: number;
  resizeObservers: Record<string, number>;
  layoutSetStates: Record<string, number>;
  scrollHeightChanges: number;
  clientWidthChanges: number;
  lastScrollHeight: number | null;
  lastClientWidth: number | null;
}

const counters: LayoutDebugCounters = {
  renders: {},
  flipRuns: 0,
  resizeObservers: {},
  layoutSetStates: {},
  scrollHeightChanges: 0,
  clientWidthChanges: 0,
  lastScrollHeight: null,
  lastClientWidth: null,
};

let initialized = false;

function hasAnyActivity(): boolean {
  if (counters.flipRuns > 0) return true;
  if (counters.scrollHeightChanges > 0 || counters.clientWidthChanges > 0) return true;
  for (const v of Object.values(counters.renders)) if (v > 0) return true;
  for (const v of Object.values(counters.resizeObservers)) if (v > 0) return true;
  for (const v of Object.values(counters.layoutSetStates)) if (v > 0) return true;
  return false;
}

function sampleScrollRootDimensions(): void {
  const rootEl = document.documentElement;
  if (!rootEl) return;
  const nextHeight = rootEl.scrollHeight;
  const nextWidth = rootEl.clientWidth;

  if (counters.lastScrollHeight !== null && counters.lastScrollHeight !== nextHeight) {
    counters.scrollHeightChanges += 1;
  }
  if (counters.lastClientWidth !== null && counters.lastClientWidth !== nextWidth) {
    counters.clientWidthChanges += 1;
  }
  counters.lastScrollHeight = nextHeight;
  counters.lastClientWidth = nextWidth;
}

function flushSummary(): void {
  sampleScrollRootDimensions();
  if (!hasAnyActivity()) return;

  console.info('[layout-debug 1s]', {
    renders: { ...counters.renders },
    flipRuns: counters.flipRuns,
    resizeObservers: { ...counters.resizeObservers },
    layoutSetStates: { ...counters.layoutSetStates },
    scrollRoot: {
      scrollHeightChanges: counters.scrollHeightChanges,
      clientWidthChanges: counters.clientWidthChanges,
      scrollHeight: counters.lastScrollHeight,
      clientWidth: counters.lastClientWidth,
    },
  });

  counters.renders = {};
  counters.flipRuns = 0;
  counters.resizeObservers = {};
  counters.layoutSetStates = {};
  counters.scrollHeightChanges = 0;
  counters.clientWidthChanges = 0;
}

/**
 * Starts the 1-second rate-limited reporter and scroll-root dimension tracker
 * ONLY when `?debug=layout` is active. Returns a cleanup function.
 */
export function initLayoutDebugMonitor(): () => void {
  if (!isLayoutDebugEnabled() || typeof window === 'undefined') {
    return () => {};
  }
  if (initialized) {
    return () => {};
  }
  initialized = true;
  sampleScrollRootDimensions();

  const rootEl = document.documentElement;
  let ro: ResizeObserver | null = null;
  let mo: MutationObserver | null = null;

  if (typeof ResizeObserver !== 'undefined' && rootEl) {
    ro = new ResizeObserver(sampleScrollRootDimensions);
    ro.observe(rootEl);
  }
  if (typeof MutationObserver !== 'undefined' && document.body) {
    mo = new MutationObserver(sampleScrollRootDimensions);
    mo.observe(document.body, { childList: true, subtree: true });
  }

  const intervalId = window.setInterval(flushSummary, 1000);
  console.info('[layout-debug] enabled (?debug=layout). Reporting 1s summaries.');

  return () => {
    window.clearInterval(intervalId);
    ro?.disconnect();
    mo?.disconnect();
    initialized = false;
  };
}

export function recordLayoutRender(component: string): void {
  if (!isLayoutDebugEnabled()) return;
  counters.renders[component] = (counters.renders[component] || 0) + 1;
}

export function recordFlipExecution(): void {
  if (!isLayoutDebugEnabled()) return;
  counters.flipRuns += 1;
}

export function recordResizeObserverCallback(source: string): void {
  if (!isLayoutDebugEnabled()) return;
  counters.resizeObservers[source] = (counters.resizeObservers[source] || 0) + 1;
}

export function recordLayoutEffectSetState(source: string): void {
  if (!isLayoutDebugEnabled()) return;
  counters.layoutSetStates[source] = (counters.layoutSetStates[source] || 0) + 1;
}
