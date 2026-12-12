import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HABITS_LOGO_SPEC,
  buildAndroidAdaptiveForegroundXml,
  buildBrandLogoSvg,
  computeBrandLogoMetrics,
} from './brandLogo';

test('brand logo uses #0a0a0a dark background and crisp monochrome white mark', () => {
  assert.equal(HABITS_LOGO_SPEC.backgroundColor, '#0a0a0a');
  assert.equal(HABITS_LOGO_SPEC.foregroundColor, '#fafafa');
});

test('brand logo is optically centered on both axes within 3px on 512px artboard', () => {
  const m = computeBrandLogoMetrics(HABITS_LOGO_SPEC);
  const leftMargin = m.bounds.left;
  const rightMargin = HABITS_LOGO_SPEC.viewBoxSize - m.bounds.right;
  const topMargin = m.bounds.top;
  const bottomMargin = HABITS_LOGO_SPEC.viewBoxSize - m.bounds.bottom;

  assert.ok(Math.abs(leftMargin - rightMargin) <= 3, `horizontal balance off: ${leftMargin} vs ${rightMargin}`);
  assert.ok(Math.abs(topMargin - bottomMargin) <= 1, `vertical balance off: ${topMargin} vs ${bottomMargin}`);
});

test('brand logo gap stays generous and legible even at 16px favicon scale', () => {
  const m = computeBrandLogoMetrics(HABITS_LOGO_SPEC);
  assert.ok(m.sweepAngleDeg >= 285 && m.sweepAngleDeg <= 305, `unexpected sweep: ${m.sweepAngleDeg}`);
  assert.ok(
    m.clearGapPx >= HABITS_LOGO_SPEC.strokeWidth * 1.5,
    `gap too tight: ${m.clearGapPx} vs stroke ${HABITS_LOGO_SPEC.strokeWidth}`,
  );
  // At 16px favicon size, gap must remain > 2px so it never merges
  const gapAt16 = (m.clearGapPx / HABITS_LOGO_SPEC.viewBoxSize) * 16;
  assert.ok(gapAt16 > 2.0, `gap at 16px too narrow: ${gapAt16}`);
});

test('brand logo fits cleanly inside Android Adaptive Icon 66dp safe circle', () => {
  const m = computeBrandLogoMetrics(HABITS_LOGO_SPEC);
  // Master 512 maps into 72dp visible mask inside 108dp adaptive canvas.
  const maxRadiusDp = (m.maxRadiusFromCanvasCenter / HABITS_LOGO_SPEC.viewBoxSize) * 72;
  assert.ok(maxRadiusDp <= 28, `exceeds comfortable safe zone inside 33dp radius: ${maxRadiusDp}dp`);
});

test('SVG and Android VectorDrawable generators produce valid monochrome markup', () => {
  const svg = buildBrandLogoSvg();
  assert.match(svg, /viewBox="0 0 512 512"/);
  assert.match(svg, /fill="#0a0a0a"/);
  assert.match(svg, /stroke="#fafafa"/);
  assert.match(svg, /stroke-linecap="round"/);

  const xml = buildAndroidAdaptiveForegroundXml();
  assert.match(xml, /android:viewportWidth="108"/);
  assert.match(xml, /android:strokeColor="#FAFAFA"/);
  assert.match(xml, /android:fillColor="#FAFAFA"/);
  assert.doesNotMatch(xml, /\/>',/);
});
