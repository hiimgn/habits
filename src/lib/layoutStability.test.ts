import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLayoutDebugEnabled,
  recordFlipExecution,
  recordLayoutEffectSetState,
  recordLayoutRender,
  recordResizeObserverCallback,
} from './layoutDebug';
import {
  hasHeatmapMetricsChanged,
  hasMeasuredRectChanged,
  shouldRunFlipLayout,
} from './layoutStability';

test('shouldRunFlipLayout resets on initial paint or context change and skips when order is unchanged', () => {
  const ctx = '2026-12-10|2026-12-10|today|weekly';

  // Initial mount -> reset (0 animations)
  assert.equal(
    shouldRunFlipLayout({
      prevContext: ctx,
      nextContext: ctx,
      prevOrderSignature: '',
      nextOrderSignature: 'h1,h2,h3',
      reducedMotion: false,
    }),
    'reset',
  );

  // Subsequent re-renders with identical order -> skip (0 measurements / 0 animations)
  assert.equal(
    shouldRunFlipLayout({
      prevContext: ctx,
      nextContext: ctx,
      prevOrderSignature: 'h1,h2,h3',
      nextOrderSignature: 'h1,h2,h3',
      reducedMotion: false,
    }),
    'skip',
  );

  // Context switch (date/day/filter/viewMode) -> reset (0 animations even if order differs)
  assert.equal(
    shouldRunFlipLayout({
      prevContext: ctx,
      nextContext: '2026-12-11|2026-12-10|today|weekly',
      prevOrderSignature: 'h1,h2,h3',
      nextOrderSignature: 'h2,h1,h3',
      reducedMotion: false,
    }),
    'reset',
  );
});

test('shouldRunFlipLayout triggers animate once when order changes within same context, then skips', () => {
  const ctx = '2026-12-10|2026-12-10|today|weekly';
  const orderHistory = ['h1,h2,h3', 'h2,h3,h1', 'h2,h3,h1', 'h2,h3,h1'];

  let prevOrder = '';
  let flipExecutions = 0;

  for (const nextOrder of orderHistory) {
    const action = shouldRunFlipLayout({
      prevContext: ctx,
      nextContext: ctx,
      prevOrderSignature: prevOrder,
      nextOrderSignature: nextOrder,
      reducedMotion: false,
    });
    if (action === 'animate') {
      flipExecutions += 1;
    }
    if (action !== 'skip') {
      prevOrder = nextOrder;
    }
  }

  assert.equal(flipExecutions, 1);

  // With reduced motion enabled, order change resets without animating
  assert.equal(
    shouldRunFlipLayout({
      prevContext: ctx,
      nextContext: ctx,
      prevOrderSignature: 'h1,h2,h3',
      nextOrderSignature: 'h2,h3,h1',
      reducedMotion: true,
    }),
    'reset',
  );
});

test('hasMeasuredRectChanged returns false for unchanged measurements and true only on change', () => {
  const base = { left: 12, top: 8, width: 64, height: 32, visible: true };
  assert.equal(hasMeasuredRectChanged(base, { ...base }), false);
  assert.equal(hasMeasuredRectChanged(base, { ...base, left: 13 }), true);
  assert.equal(hasMeasuredRectChanged(base, { ...base, top: 9 }), true);
  assert.equal(hasMeasuredRectChanged(base, { ...base, width: 65 }), true);
  assert.equal(hasMeasuredRectChanged(base, { ...base, height: 33 }), true);
  assert.equal(hasMeasuredRectChanged(base, { ...base, visible: false }), true);
});

test('hasHeatmapMetricsChanged ignores sub-pixel noise and triggers on meaningful resize', () => {
  const base = { containerWidthCss: 340, cellCss: 5.5, gapCss: 1 };
  assert.equal(
    hasHeatmapMetricsChanged(base, { containerWidthCss: 340.4, cellCss: 5.51, gapCss: 1.005 }),
    false,
  );
  assert.equal(
    hasHeatmapMetricsChanged(base, { containerWidthCss: 334, cellCss: 5.4, gapCss: 1 }),
    true,
  );
  assert.equal(
    hasHeatmapMetricsChanged(base, { containerWidthCss: 340, cellCss: 5.5, gapCss: 1.5 }),
    true,
  );
});

test('layoutDebug helpers stay inactive and no-op safely without ?debug=layout', () => {
  assert.equal(isLayoutDebugEnabled(), false);
  assert.doesNotThrow(() => {
    recordLayoutRender('App');
    recordFlipExecution();
    recordResizeObserverCallback('SlidingPillTrack');
    recordLayoutEffectSetState('YearlyHeatmapGrid:metrics');
  });
});
