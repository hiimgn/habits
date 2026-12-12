export interface BrandLogoSpec {
  readonly viewBoxSize: number;
  readonly backgroundColor: string;
  readonly foregroundColor: string;
  /** Optically centered arc center (shifted slightly left to balance the right-side dot). */
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly strokeWidth: number;
  readonly dotRadius: number;
  /** Start angle of the open loop tail in degrees (0° = 3 o'clock, clockwise positive). */
  readonly startAngleDeg: number;
  /** End angle where the solid dot sits in degrees (0° = 3 o'clock, clockwise positive). */
  readonly endAngleDeg: number;
  /** Corner radius for standalone rounded-square icons (e.g. favicon). */
  readonly cornerRadius: number;
}

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface BrandLogoMetrics {
  readonly startPoint: Point2D;
  readonly endPoint: Point2D;
  readonly sweepAngleDeg: number;
  readonly gapAngleDeg: number;
  /** Shortest clear distance between the dot edge and the rounded tail cap edge. */
  readonly clearGapPx: number;
  readonly bounds: {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
    readonly width: number;
    readonly height: number;
  };
  readonly maxRadiusFromCanvasCenter: number;
}

/**
 * Habits Mono master logo specification (512×512 coordinate space):
 * - Pure Neutral Dark background (#0a0a0a) matching --bg-app
 * - Crisp Neutral White foreground (#fafafa) matching --text-primary
 * - Bold shadcn-inspired stroke weight with rounded tail cap and prominent leading dot
 * - Reference orientation: ~298° clockwise loop from ~4:45 to ~2:40 with dot at upper-right
 */
export const HABITS_LOGO_SPEC: BrandLogoSpec = {
  viewBoxSize: 512,
  backgroundColor: '#0a0a0a',
  foregroundColor: '#fafafa',
  cx: 249,
  cy: 256,
  radius: 136,
  strokeWidth: 44,
  dotRadius: 40,
  startAngleDeg: 52,
  endAngleDeg: 350,
  cornerRadius: 112,
};

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeBrandLogoMetrics(spec: BrandLogoSpec = HABITS_LOGO_SPEC): BrandLogoMetrics {
  const startRad = degToRad(spec.startAngleDeg);
  const endRad = degToRad(spec.endAngleDeg);

  const startPoint: Point2D = {
    x: roundCoord(spec.cx + spec.radius * Math.cos(startRad)),
    y: roundCoord(spec.cy + spec.radius * Math.sin(startRad)),
  };
  const endPoint: Point2D = {
    x: roundCoord(spec.cx + spec.radius * Math.cos(endRad)),
    y: roundCoord(spec.cy + spec.radius * Math.sin(endRad)),
  };

  const sweepAngleDeg = ((spec.endAngleDeg - spec.startAngleDeg) % 360 + 360) % 360;
  const gapAngleDeg = 360 - sweepAngleDeg;
  const chordDist = Math.hypot(endPoint.x - startPoint.x, endPoint.y - startPoint.y);
  const clearGapPx = roundCoord(chordDist - spec.dotRadius - spec.strokeWidth / 2);

  const halfStroke = spec.strokeWidth / 2;
  const left = roundCoord(spec.cx - spec.radius - halfStroke);
  const right = roundCoord(
    Math.max(spec.cx + spec.radius + halfStroke, endPoint.x + spec.dotRadius),
  );
  const top = roundCoord(Math.min(spec.cy - spec.radius - halfStroke, endPoint.y - spec.dotRadius));
  const bottom = roundCoord(
    Math.max(spec.cy + spec.radius + halfStroke, endPoint.y + spec.dotRadius),
  );

  const halfCanvas = spec.viewBoxSize / 2;
  const ringMaxReach =
    Math.hypot(spec.cx - halfCanvas, spec.cy - halfCanvas) + spec.radius + halfStroke;
  const dotMaxReach = Math.hypot(endPoint.x - halfCanvas, endPoint.y - halfCanvas) + spec.dotRadius;

  return {
    startPoint,
    endPoint,
    sweepAngleDeg,
    gapAngleDeg,
    clearGapPx,
    bounds: {
      left,
      right,
      top,
      bottom,
      width: roundCoord(right - left),
      height: roundCoord(bottom - top),
    },
    maxRadiusFromCanvasCenter: roundCoord(Math.max(ringMaxReach, dotMaxReach)),
  };
}

export function buildArcPathData(spec: BrandLogoSpec = HABITS_LOGO_SPEC): string {
  const { startPoint, endPoint, sweepAngleDeg } = computeBrandLogoMetrics(spec);
  const largeArcFlag = sweepAngleDeg > 180 ? 1 : 0;
  return `M ${startPoint.x} ${startPoint.y} A ${spec.radius} ${spec.radius} 0 ${largeArcFlag} 1 ${endPoint.x} ${endPoint.y}`;
}

export function buildCirclePathData(cx: number, cy: number, r: number): string {
  const leftX = roundCoord(cx - r);
  const cyR = roundCoord(cy);
  const d = roundCoord(r * 2);
  const rR = roundCoord(r);
  return `M ${leftX},${cyR} a ${rR},${rR} 0 1,0 ${d},0 a ${rR},${rR} 0 1,0 -${d},0 Z`;
}

export interface LogoSvgOptions {
  /** Include background rect (default true). Set false for foreground-only / monochrome exports. */
  includeBackground?: boolean;
  /** Use rounded corners on the background rect (default true for favicon, false for full-bleed square). */
  rounded?: boolean;
  /** Optional custom foreground color override. */
  foregroundColor?: string;
}

export function buildBrandLogoSvg(
  spec: BrandLogoSpec = HABITS_LOGO_SPEC,
  options: LogoSvgOptions = {},
): string {
  const {
    includeBackground = true,
    rounded = true,
    foregroundColor = spec.foregroundColor,
  } = options;
  const { endPoint } = computeBrandLogoMetrics(spec);
  const arcPath = buildArcPathData(spec);
  const rxAttr = rounded ? ` rx="${spec.cornerRadius}"` : '';
  const bgLine = includeBackground
    ? `  <rect width="${spec.viewBoxSize}" height="${spec.viewBoxSize}"${rxAttr} fill="${spec.backgroundColor}" />\n`
    : '';

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${spec.viewBoxSize} ${spec.viewBoxSize}" fill="none">`,
    bgLine.trimEnd(),
    `  <path d="${arcPath}" stroke="${foregroundColor}" stroke-width="${spec.strokeWidth}" stroke-linecap="round" />`,
    `  <circle cx="${endPoint.x}" cy="${endPoint.y}" r="${spec.dotRadius}" fill="${foregroundColor}" />`,
    '</svg>',
    '',
  ]
    .filter((line, idx) => idx !== 1 || line.length > 0)
    .join('\n');
}

/**
 * Generates an Android Adaptive Icon VectorDrawable (108dp × 108dp).
 * Maps the 512×512 master artboard into the center 72dp × 72dp visible mask area
 * (offset 18dp, scale 72 / 512 = 0.140625), keeping the entire glyph well within
 * the guaranteed 66dp circular safe zone across all Android launchers (including One UI).
 */
export function buildAndroidAdaptiveForegroundXml(
  spec: BrandLogoSpec = HABITS_LOGO_SPEC,
  colorHex = '#FAFAFA',
): string {
  const adaptiveSize = 108;
  const visibleMaskSize = 72;
  const scale = visibleMaskSize / spec.viewBoxSize;
  const offset = (adaptiveSize - visibleMaskSize) / 2;

  const scaledSpec: BrandLogoSpec = {
    ...spec,
    viewBoxSize: adaptiveSize,
    cx: roundCoord(offset + spec.cx * scale),
    cy: roundCoord(offset + spec.cy * scale),
    radius: roundCoord(spec.radius * scale),
    strokeWidth: roundCoord(spec.strokeWidth * scale),
    dotRadius: roundCoord(spec.dotRadius * scale),
    cornerRadius: 0,
  };

  const metrics = computeBrandLogoMetrics(scaledSpec);
  const arcPath = buildArcPathData(scaledSpec);
  const dotPath = buildCirclePathData(
    metrics.endPoint.x,
    metrics.endPoint.y,
    scaledSpec.dotRadius,
  );

  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<vector xmlns:android="http://schemas.android.com/apk/res/android"',
    '    android:width="108dp"',
    '    android:height="108dp"',
    '    android:viewportWidth="108"',
    '    android:viewportHeight="108">',
    '    <path',
    '        android:fillColor="#00000000"',
    `        android:pathData="${arcPath}"`,
    `        android:strokeColor="${colorHex}"`,
    `        android:strokeWidth="${scaledSpec.strokeWidth}"`,
    '        android:strokeLineCap="round" />',
    '    <path',
    `        android:fillColor="${colorHex}"`,
    `        android:pathData="${dotPath}" />`,
    '</vector>',
    '',
  ].join('\n');
}
