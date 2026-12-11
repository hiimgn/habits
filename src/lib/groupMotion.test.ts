import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearContextSnapPending,
  completeGroupCollapseMotion,
  computeStackOffsetPx,
  createInitialGroupCollapseMotionState,
  getGroupCardDelays,
  getGroupCollapseTimings,
  GroupCollapseMotionController,
  reduceGroupCollapseMotion,
} from './groupMotion';
import {
  AUTO_COLLAPSE_DELAY_MS,
  GROUP_COLLAPSE_DURATION_MS,
  GROUP_COLLAPSE_HEIGHT_DELAY_MS,
  GROUP_COLLAPSE_STAGGER_MS,
  GROUP_EXPAND_STAGGER_MS,
  GROUP_HEIGHT_DURATION_MS,
  GROUP_STAGGER_MAX_CARDS,
  SORT_DELAY_MS,
} from './motionTiming';

test('getGroupCardDelays handles 0, 1, 2, 4, 5, 10 cards in collapse direction (bottom-to-top, capped at 4th card)', () => {
  assert.equal(GROUP_COLLAPSE_STAGGER_MS, 35);
  assert.equal(GROUP_STAGGER_MAX_CARDS, 4);

  assert.deepEqual(getGroupCardDelays(0, 'collapse'), []);
  assert.deepEqual(getGroupCardDelays(-2, 'collapse'), []);
  assert.deepEqual(getGroupCardDelays(1, 'collapse'), [0]);
  assert.deepEqual(getGroupCardDelays(2, 'collapse'), [35, 0]);
  assert.deepEqual(getGroupCardDelays(4, 'collapse'), [105, 70, 35, 0]);
  assert.deepEqual(getGroupCardDelays(5, 'collapse'), [105, 105, 70, 35, 0]);
  assert.deepEqual(getGroupCardDelays(10, 'collapse'), [
    105, 105, 105, 105, 105, 105, 105, 70, 35, 0,
  ]);
});

test('getGroupCardDelays handles 0, 1, 2, 4, 5, 10 cards in expand direction (top-to-bottom, capped at 4th card)', () => {
  assert.equal(GROUP_EXPAND_STAGGER_MS, 45);

  assert.deepEqual(getGroupCardDelays(0, 'expand'), []);
  assert.deepEqual(getGroupCardDelays(1, 'expand'), [0]);
  assert.deepEqual(getGroupCardDelays(2, 'expand'), [0, 45]);
  assert.deepEqual(getGroupCardDelays(4, 'expand'), [0, 45, 90, 135]);
  assert.deepEqual(getGroupCardDelays(5, 'expand'), [0, 45, 90, 135, 135]);
  assert.deepEqual(getGroupCardDelays(10, 'expand'), [
    0, 45, 90, 135, 135, 135, 135, 135, 135, 135,
  ]);
});

test('getGroupCollapseTimings returns centralized constants and collapses to 0ms under reduced motion', () => {
  const collapse = getGroupCollapseTimings(5, 'collapse', false);
  assert.equal(collapse.cardDurationMs, GROUP_COLLAPSE_DURATION_MS);
  assert.equal(collapse.heightDurationMs, GROUP_HEIGHT_DURATION_MS);
  assert.equal(collapse.heightDelayMs, GROUP_COLLAPSE_HEIGHT_DELAY_MS);
  assert.deepEqual(collapse.cardDelays, [105, 105, 70, 35, 0]);

  const expand = getGroupCollapseTimings(5, 'expand', false);
  assert.equal(expand.cardDurationMs, GROUP_COLLAPSE_DURATION_MS);
  assert.equal(expand.heightDurationMs, GROUP_HEIGHT_DURATION_MS);
  assert.equal(expand.heightDelayMs, 0);
  assert.deepEqual(expand.cardDelays, [0, 45, 90, 135, 135]);

  const reduced = getGroupCollapseTimings(5, 'collapse', true);
  assert.equal(reduced.cardDurationMs, 0);
  assert.equal(reduced.heightDurationMs, 0);
  assert.equal(reduced.heightDelayMs, 0);
  assert.equal(reduced.settleDurationMs, 0);
  assert.deepEqual(reduced.cardDelays, [0, 0, 0, 0, 0]);
});

test('computeStackOffsetPx shifts cards upward toward header/first card and caps long lists', () => {
  assert.equal(computeStackOffsetPx(0, 0), -12);
  assert.equal(computeStackOffsetPx(76, 1), -88);
  assert.equal(computeStackOffsetPx(500, 4), -292);
  assert.equal(computeStackOffsetPx(null, 2), -124);
});

test('no-animation rules: initial mount, restrict-only default collapsed, tab return, date change, and prefers-reduced-motion', () => {
  // 1) Initial mount (open) and 4) restrict-only default collapsed start without animation
  const initialOpen = createInitialGroupCollapseMotionState('2026-12-10|2026-12-10|today', false);
  assert.equal(initialOpen.shouldAnimate, false);
  assert.equal(initialOpen.isAnimating, false);
  assert.equal(initialOpen.settledHidden, false);

  const initialRestrictCollapsed = createInitialGroupCollapseMotionState(
    '2026-12-10|2026-12-10|today',
    true,
  );
  assert.equal(initialRestrictCollapsed.shouldAnimate, false);
  assert.equal(initialRestrictCollapsed.isAnimating, false);
  assert.equal(initialRestrictCollapsed.settledHidden, true);

  // 2) Date strip / context switch suppresses animation across both pass A and pre-paint pass B
  const passA = reduceGroupCollapseMotion(initialRestrictCollapsed, {
    contextKey: '2026-12-09|2026-12-10|today',
    isCollapsed: true,
    reducedMotion: false,
  });
  assert.equal(passA.shouldAnimate, false);
  assert.equal(passA.contextSnapPending, true);

  // Simulated pre-paint useLayoutEffect update changing collapsed state on the new date
  const passB = reduceGroupCollapseMotion(passA, {
    contextKey: '2026-12-09|2026-12-10|today',
    isCollapsed: false,
    reducedMotion: false,
  });
  assert.equal(passB.shouldAnimate, false);
  assert.equal(passB.isAnimating, false);
  assert.equal(passB.isCollapsed, false);
  assert.equal(passB.settledHidden, false);

  // 3) Tab return creates fresh initial state -> snaps immediately
  const tabReturn = createInitialGroupCollapseMotionState('2026-12-10|2026-12-10|today', true);
  assert.equal(tabReturn.shouldAnimate, false);
  assert.equal(tabReturn.settledHidden, true);

  // 5) prefers-reduced-motion disables animations even on manual toggle
  const settled = clearContextSnapPending(passB);
  const reducedToggle = reduceGroupCollapseMotion(settled, {
    contextKey: settled.contextKey,
    isCollapsed: true,
    reducedMotion: true,
  });
  assert.equal(reducedToggle.shouldAnimate, false);
  assert.equal(reducedToggle.isAnimating, false);
  assert.equal(reducedToggle.settledHidden, true);
});

test('GroupCollapseMotionController handles mid-flight collapse -> expand and expand -> collapse reversal cleanly', async () => {
  const ctx = '2026-12-10|2026-12-10|today';
  const ctrl = new GroupCollapseMotionController(ctx, false);

  assert.equal(ctrl.getState().shouldAnimate, false);
  assert.equal(ctrl.hasPendingTimer(), false);

  // Start collapse
  let settleCount = 0;
  const s1 = ctrl.sync(
    { contextKey: ctx, isCollapsed: true, cardCount: 4, reducedMotion: false },
    () => {
      settleCount++;
    },
  );
  assert.equal(s1.shouldAnimate, true);
  assert.equal(s1.isAnimating, true);
  assert.equal(s1.direction, 'collapse');
  assert.equal(s1.settledHidden, false);
  assert.equal(ctrl.hasPendingTimer(), true);

  // Wait ~40% through collapse (~120ms), then reverse to expand
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(settleCount, 0);

  const s2 = ctrl.sync(
    { contextKey: ctx, isCollapsed: false, cardCount: 4, reducedMotion: false },
    () => {
      settleCount++;
    },
  );
  assert.equal(s2.shouldAnimate, true);
  assert.equal(s2.isAnimating, true);
  assert.equal(s2.direction, 'expand');
  assert.equal(s2.settledHidden, false);
  assert.equal(ctrl.hasPendingTimer(), true);

  // Reverse again mid-expand (~80ms later) back to collapse
  await new Promise((r) => setTimeout(r, 80));
  const s3 = ctrl.sync(
    { contextKey: ctx, isCollapsed: true, cardCount: 4, reducedMotion: false },
    () => {
      settleCount++;
    },
  );
  assert.equal(s3.shouldAnimate, true);
  assert.equal(s3.isAnimating, true);
  assert.equal(s3.direction, 'collapse');
  assert.equal(s3.settledHidden, false);

  // Wait for final settle timer to complete (~450ms)
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(settleCount, 1);
  const settled = ctrl.getState();
  assert.equal(settled.isAnimating, false);
  assert.equal(settled.shouldAnimate, false);
  assert.equal(settled.isCollapsed, true);
  assert.equal(settled.settledHidden, true);
  assert.equal(ctrl.hasPendingTimer(), false);

  ctrl.dispose();
});

test('existing 1500ms motionTiming constants remain untouched', () => {
  assert.equal(SORT_DELAY_MS, 1500);
  assert.equal(AUTO_COLLAPSE_DELAY_MS, 1500);
});

test('completeGroupCollapseMotion sets settledHidden to final isCollapsed state', () => {
  const expandedAnimating = {
    contextKey: 'k',
    isCollapsed: false,
    contextSnapPending: false,
    shouldAnimate: true,
    isAnimating: true,
    direction: 'expand' as const,
    settledHidden: false,
  };
  const doneOpen = completeGroupCollapseMotion(expandedAnimating);
  assert.equal(doneOpen.isAnimating, false);
  assert.equal(doneOpen.shouldAnimate, false);
  assert.equal(doneOpen.settledHidden, false);
});
