import { useId } from 'react';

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
  segments: number;
  ratio: number;
  trackColor?: string;
  progressColor?: string;
  trackOpacity?: number;
  hideTrackWhenComplete?: boolean;
}

/**
 * Rounded-square SVG progress border supporting either a continuous ring (segments === 1)
 * or exactly `segments` dashed intervals where actual % progress fills inside the dashes
 * without bleeding across gaps.
 */
export function SegmentedProgressBorder({
  size,
  radius,
  strokeWidth = 2.5,
  segments,
  ratio,
  trackColor = 'var(--border-strong)',
  progressColor = 'var(--text-primary)',
  trackOpacity = 0.55,
  hideTrackWhenComplete = false,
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

  let mappedLen = 0;
  if (!isMulti) {
    mappedLen = clampedRatio * 1000;
  } else if (clampedRatio >= 1) {
    mappedLen = 1000;
  } else if (clampedRatio > 0) {
    const exactIdx = clampedRatio * safeSegments;
    const fullDashes = Math.floor(exactIdx);
    const partial = exactIdx - fullDashes;
    mappedLen =
      partial < 0.001
        ? fullDashes * slot
        : fullDashes * slot + gap / 2 + partial * dash;
  }

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full"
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
        strokeWidth={isMulti ? Math.max(1.8, strokeWidth - 0.3) : Math.max(1.5, strokeWidth - 0.8)}
        strokeDasharray={isMulti ? `${dash} ${gap}` : undefined}
        strokeDashoffset={isMulti ? dashOffset : undefined}
        strokeLinecap={isMulti ? 'round' : undefined}
        opacity={hideTrackWhenComplete && clampedRatio >= 1 ? 0 : trackOpacity}
      />

      {mappedLen > 0 ? (
        <path
          d={pathD}
          fill="none"
          pathLength={1000}
          stroke={progressColor}
          strokeWidth={strokeWidth}
          strokeLinecap={isMulti ? 'butt' : 'round'}
          strokeDasharray="1000 1000"
          strokeDashoffset={1000 - mappedLen}
          mask={isMulti ? `url(#${maskId})` : undefined}
          className="transition-[stroke-dashoffset,stroke] duration-300 ease-out"
        />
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
