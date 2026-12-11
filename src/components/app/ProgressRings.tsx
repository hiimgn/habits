import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { ProgressRingColor, ProgressRingLayer } from '@/lib/progressRing';

export function getIntensityBarStyle(level: 0 | 1 | 2 | 3 | 4): string {
  switch (level) {
    case 4:
      return 'var(--bar-4)';
    case 3:
      return 'var(--bar-3)';
    case 2:
      return 'var(--bar-2)';
    case 1:
      return 'var(--bar-1)';
    default:
      return 'var(--bar-0)';
  }
}

interface SegmentedProgressBorderProps {
  size: number;
  radius: number;
  strokeWidth?: number;
  trackStrokeWidth?: number;
  segments: number;
  ratio?: number;
  layers?: ProgressRingLayer[];
  cycle?: number;
  trackColor?: string;
  progressColor?: string;
  trackOpacity?: number;
  hideTrackWhenComplete?: boolean;
  showHeadDot?: boolean;
  haloColor?: string;
  dotContextKey?: string;
  transitionDurationMs?: number;
  transitionTimingFunction?: string;
}

/**
 * Rounded-square / circular SVG progress border supporting either a continuous ring
 * (segments === 1) or exactly `segments` dashed intervals (1..12) with clockwise
 * multi-cycle fills (positive) and counter-clockwise depletion/overage (negative).
 */
export function SegmentedProgressBorder({
  size,
  radius,
  strokeWidth = 2.5,
  trackStrokeWidth,
  segments,
  ratio = 0,
  layers,
  cycle,
  trackColor = 'var(--border-strong)',
  progressColor = 'var(--text-primary)',
  trackOpacity = 0.55,
  hideTrackWhenComplete = false,
  showHeadDot = false,
  haloColor = 'var(--bg-surface)',
  dotContextKey,
  transitionDurationMs = 300,
  transitionTimingFunction = 'cubic-bezier(0.4, 0, 0.2, 1)',
}: SegmentedProgressBorderProps) {
  const maskId = useId();
  const safeSegments = Math.max(1, Math.round(segments));
  const clampedRatio = Math.min(1, Math.max(0, ratio));

  const inset = Math.max(1.5, strokeWidth / 2 + 0.3);
  const minPos = inset;
  const maxPos = size - inset;
  const r = Math.min(radius, (maxPos - minPos) / 2);
  const cx = size / 2;

  const pathD = `M ${cx} ${minPos} H ${maxPos - r} A ${r} ${r} 0 0 1 ${maxPos} ${minPos + r} V ${maxPos - r} A ${r} ${r} 0 0 1 ${maxPos - r} ${maxPos} H ${minPos + r} A ${r} ${r} 0 0 1 ${minPos} ${maxPos - r} V ${minPos + r} A ${r} ${r} 0 0 1 ${minPos + r} ${minPos} Z`;

  const isMulti = safeSegments > 1;
  const slot = 1000 / safeSegments;
  const gapRatio = safeSegments >= 8 ? 0.32 : 0.26;
  const dash = slot * (1 - gapRatio);
  const gap = slot * gapRatio;
  const dashOffset = -gap / 2;

  const computeMappedLength = (ratioLen: number): number => {
    const safeLen = Math.min(1, Math.max(0, ratioLen));
    if (!isMulti) {
      return safeLen * 1000;
    }
    if (safeLen >= 1 - 1e-6) {
      return 1000;
    }
    if (safeLen <= 1e-6) {
      return 0;
    }
    const exactIdx = safeLen * safeSegments;
    const fullDashes = Math.floor(exactIdx + 1e-6);
    const partial = Math.max(0, exactIdx - fullDashes);
    return partial < 0.001
      ? fullDashes * slot
      : fullDashes * slot + gap / 2 + partial * dash;
  };

  const computeHeadTipDistance = (layer: ProgressRingLayer): number => {
    const safeLen = Math.min(1, Math.max(0, layer.to - layer.from));
    if (safeLen <= 1e-6) return 0;

    if (!isMulti) {
      return safeLen * 1000;
    }

    const exactIdx = safeLen * safeSegments;
    const fullDashes = Math.floor(exactIdx + 1e-6);
    const partial = Math.max(0, exactIdx - fullDashes);
    return safeLen >= 1 - 1e-6
      ? 1000 - gap / 2
      : partial < 0.001
        ? Math.max(gap / 2, fullDashes * slot - gap / 2)
        : fullDashes * slot + gap / 2 + partial * dash;
  };

  const resolveLayerColor = (color: ProgressRingColor): string => {
    switch (color) {
      case 'over':
        return 'var(--progress-over)';
      case 'warning':
        return 'var(--warning)';
      case 'destructive':
        return 'var(--destructive)';
      default:
        return progressColor;
    }
  };

  const activeLayers: ProgressRingLayer[] =
    layers !== undefined
      ? layers
      : clampedRatio > 1e-6
        ? [{ from: 0, to: clampedRatio, color: 'primary', direction: 'cw' }]
        : [];

  const isCompleteRing = activeLayers.some((l) => l.from <= 1e-6 && l.to >= 1 - 1e-6);

  const cwActive = activeLayers.filter((l) => l.direction === 'cw');
  const ccwActive = activeLayers.find((l) => l.direction === 'ccw') ?? null;

  // Keep cw slots (at least 2) and ccw slot permanently mounted so 0->1, 1->2,
  // and 3/3->4/3 overage transitions animate smoothly without offset cross-jumps.
  const cwSlotCount = Math.max(2, cwActive.length);
  const cwSlots = Array.from({ length: cwSlotCount }, (_, idx) => {
    const layer = cwActive[idx];
    if (layer) return { layer, active: true };
    return {
      layer: {
        from: 0,
        to: 0,
        color: (idx === 0 ? 'primary' : 'over') as ProgressRingColor,
        direction: 'cw' as const,
      },
      active: false,
    };
  });

  const topLayer = activeLayers.length > 0 ? activeLayers[activeLayers.length - 1] : null;
  const effectiveCycle =
    cycle !== undefined
      ? cycle
      : activeLayers.length >= 2
        ? activeLayers[1].color === 'warning'
          ? 3
          : 2
        : activeLayers.length === 1
          ? 1
          : 0;

  const topLen = topLayer ? Math.min(1, Math.max(0, topLayer.to - topLayer.from)) : 0;
  const isEmpty = topLen <= 1e-6;
  const isFull = topLen >= 1 - 1e-6;
  const isPartial = !isEmpty && !isFull;
  const headKey = `${effectiveCycle}:${topLayer?.direction ?? 'cw'}:${topLen.toFixed(4)}`;

  const topColor = topLayer?.color ?? null;
  const [dotTrailing, setDotTrailing] = useState(false);
  const [trailingColor, setTrailingColor] = useState<ProgressRingColor>('primary');
  const prevDotRef = useRef<{
    contextKey: string;
    headKey: string;
    lastColor: ProgressRingColor;
  } | null>(null);

  useLayoutEffect(() => {
    if (!showHeadDot) {
      setDotTrailing(false);
      prevDotRef.current = null;
      return;
    }

    const ctx = dotContextKey ?? '__default__';
    const currentColor = topColor ?? 'primary';
    const prev = prevDotRef.current;
    prevDotRef.current = {
      contextKey: ctx,
      headKey,
      lastColor: topColor ?? prev?.lastColor ?? 'primary',
    };

    if (!prev || prev.contextKey !== ctx) {
      setDotTrailing(false);
      return;
    }

    if (prev.headKey !== headKey && (isFull || isEmpty)) {
      if (isEmpty) {
        setTrailingColor(prev.lastColor);
      } else {
        setTrailingColor(currentColor);
      }
      setDotTrailing(true);
      const fadeDelay = Math.max(120, transitionDurationMs - 40);
      const timer = window.setTimeout(() => {
        setDotTrailing(false);
      }, fadeDelay);
      return () => window.clearTimeout(timer);
    }

    if (isPartial) {
      setDotTrailing(false);
    }
  }, [showHeadDot, dotContextKey, headKey, topColor, isFull, isEmpty, isPartial, transitionDurationMs]);

  let headOffset = 0.1;
  let headColor: ProgressRingColor = isEmpty ? trailingColor : topLayer?.color ?? 'primary';

  if (showHeadDot && topLayer) {
    const tipDist = computeHeadTipDistance(topLayer);
    if (tipDist > 1e-6) {
      headColor = topLayer.color;
      if (topLayer.direction === 'ccw') {
        headOffset = Math.min(999.9, tipDist + 0.1);
      } else {
        const cycleBase = Math.max(0, effectiveCycle - 1) * 1000;
        headOffset = -(cycleBase + tipDist - 0.1);
      }
    }
  }

  const headVisible = showHeadDot && (isPartial || dotTrailing);
  const dotStrokeWidth = Math.max(6, strokeWidth + 3.4);
  const haloStrokeWidth = dotStrokeWidth + 3.5;

  const ccwMappedLen = ccwActive ? computeMappedLength(ccwActive.to - ccwActive.from) : 0;
  const ccwVisible = ccwMappedLen > 1e-6;
  const ccwOffset = ccwMappedLen - 1000;
  const strokeTransitionStyle = {
    transitionDuration: `${transitionDurationMs}ms`,
    transitionTimingFunction,
  };

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className={
        showHeadDot
          ? 'pointer-events-none absolute inset-0 w-full h-full overflow-visible'
          : 'pointer-events-none absolute inset-0 w-full h-full'
      }
    >
      {isMulti ? (
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={size} height={size}>
            <path
              d={pathD}
              fill="none"
              pathLength={1000}
              stroke="white"
              strokeWidth={strokeWidth + 0.6}
              strokeDasharray={`${dash} ${gap}`}
              strokeDashoffset={dashOffset}
              strokeLinecap="round"
            />
          </mask>
        </defs>
      ) : null}

      <path
        d={pathD}
        fill="none"
        pathLength={1000}
        stroke={trackColor}
        strokeWidth={
          trackStrokeWidth ??
          (isMulti ? Math.max(1.8, strokeWidth - 0.3) : Math.max(1.5, strokeWidth - 0.8))
        }
        strokeDasharray={isMulti ? `${dash} ${gap}` : undefined}
        strokeDashoffset={isMulti ? dashOffset : undefined}
        strokeLinecap={isMulti ? 'round' : undefined}
        opacity={hideTrackWhenComplete && isCompleteRing ? 0 : trackOpacity}
        style={{ transitionDuration: `${transitionDurationMs}ms` }}
        className="transition-opacity ease-out motion-reduce:transition-none"
      />

      {cwSlots.map(({ layer, active }, idx) => {
        const mappedLen = active ? computeMappedLength(layer.to - layer.from) : 0;
        const isVisible = mappedLen > 1e-6;
        const offset = 1000 - mappedLen;
        return (
          <path
            key={`layer-cw-${idx}`}
            d={pathD}
            fill="none"
            pathLength={1000}
            stroke={resolveLayerColor(layer.color)}
            strokeWidth={strokeWidth}
            strokeLinecap={isMulti ? 'butt' : 'round'}
            strokeDasharray="1000 1000"
            style={{
              strokeDashoffset: offset,
              opacity: isVisible ? 1 : 0,
              ...strokeTransitionStyle,
            }}
            mask={isMulti ? `url(#${maskId})` : undefined}
            className="transition-[stroke-dashoffset,stroke,opacity] motion-reduce:transition-none"
          />
        );
      })}

      <path
        key="layer-ccw"
        d={pathD}
        fill="none"
        pathLength={1000}
        stroke={resolveLayerColor(ccwActive?.color ?? 'destructive')}
        strokeWidth={strokeWidth}
        strokeLinecap={isMulti ? 'butt' : 'round'}
        strokeDasharray="1000 1000"
        style={{
          strokeDashoffset: ccwOffset,
          opacity: ccwVisible ? 1 : 0,
          ...strokeTransitionStyle,
        }}
        mask={isMulti ? `url(#${maskId})` : undefined}
        className="transition-[stroke-dashoffset,stroke,opacity] motion-reduce:transition-none"
      />

      {showHeadDot ? (
        <g
          key="head-dot"
          style={{ opacity: headVisible ? 1 : 0 }}
          className="transition-opacity duration-200 ease-out motion-reduce:transition-none"
        >
          <path
            d={pathD}
            fill="none"
            pathLength={1000}
            stroke={haloColor}
            strokeWidth={haloStrokeWidth}
            strokeLinecap="round"
            strokeDasharray="0.2 999.8"
            style={{ strokeDashoffset: headOffset, ...strokeTransitionStyle }}
            className="transition-[stroke-dashoffset] motion-reduce:transition-none"
          />
          <path
            d={pathD}
            fill="none"
            pathLength={1000}
            stroke={resolveLayerColor(headColor)}
            strokeWidth={dotStrokeWidth}
            strokeLinecap="round"
            strokeDasharray="0.2 999.8"
            style={{ strokeDashoffset: headOffset, ...strokeTransitionStyle }}
            className="transition-[stroke-dashoffset,stroke] motion-reduce:transition-none"
          />
        </g>
      ) : null}
    </svg>
  );
}

interface QuitOrbitBorderProps {
  size: number;
  radius: number;
  inset?: number;
  strokeWidth?: number;
  trackColor?: string;
  trackOpacity?: number;
  dotColor?: string;
  haloColor?: string;
  showDot: boolean;
  running: boolean;
  cycleKey: string;
  phaseSeconds: number;
}

/**
 * Rounded-square SVG border track with a monochrome dot that completes
 * one full clockwise lap every 60 seconds, freezing in place when paused.
 */
export function QuitOrbitBorder({
  size,
  radius,
  inset = 4,
  strokeWidth = 2.2,
  trackColor = 'var(--border-strong)',
  trackOpacity = 0.42,
  dotColor = 'var(--text-primary)',
  haloColor = 'var(--bg-surface)',
  showDot,
  running,
  cycleKey,
  phaseSeconds,
}: QuitOrbitBorderProps) {
  const minPos = inset;
  const maxPos = size - inset;
  const r = Math.min(radius, (maxPos - minPos) / 2);
  const cx = size / 2;

  const pathD = `M ${cx} ${minPos} H ${maxPos - r} A ${r} ${r} 0 0 1 ${maxPos} ${minPos + r} V ${maxPos - r} A ${r} ${r} 0 0 1 ${maxPos - r} ${maxPos} H ${minPos + r} A ${r} ${r} 0 0 1 ${minPos} ${maxPos - r} V ${minPos + r} A ${r} ${r} 0 0 1 ${minPos + r} ${minPos} Z`;

  const clampedPhase = ((phaseSeconds % 60) + 60) % 60;
  const staticOffset = -((clampedPhase / 60) * 1000);
  const dotAnimStyle = running
    ? {
        animation: 'quit-border-orbit 60s linear infinite',
        animationDelay: `-${clampedPhase.toFixed(3)}s`,
      }
    : undefined;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
    >
      <path
        d={pathD}
        fill="none"
        stroke={trackColor}
        strokeWidth={strokeWidth}
        opacity={trackOpacity}
      />
      {showDot ? (
        <g key={cycleKey}>
          <path
            d={pathD}
            fill="none"
            pathLength={1000}
            stroke={haloColor}
            strokeWidth={9.5}
            strokeLinecap="round"
            strokeDasharray="0.1 1000"
            strokeDashoffset={running ? undefined : staticOffset}
            style={dotAnimStyle}
          />
          <path
            d={pathD}
            fill="none"
            pathLength={1000}
            stroke={dotColor}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray="0.1 1000"
            strokeDashoffset={running ? undefined : staticOffset}
            style={dotAnimStyle}
          />
        </g>
      ) : null}
    </svg>
  );
}
