import { useId, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--pill-bg)] text-[var(--pill-fg)] border border-[var(--pill-bg)] hover:opacity-90 font-semibold shadow-xs',
  secondary:
    'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)]/70 font-medium',
  outline:
    'bg-transparent text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-2)] hover:border-[var(--border-strong)]/70 font-medium',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] font-medium',
  destructive:
    'bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-strong)]/70 hover:bg-[var(--pill-bg)] hover:text-[var(--pill-fg)] font-medium',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3.5 text-xs rounded-full',
  md: 'h-9 px-4 text-[13px] rounded-full',
  lg: 'h-10 px-5 text-sm rounded-full',
  icon: 'h-9 w-9 rounded-full',
};

/** Monochrome shadcn/ui Button primitive. */
export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-app)]',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  );
}

/** Monochrome shadcn/ui Card container. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]',
        className,
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full h-9 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:border-[var(--border-strong)] focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]/35 transition-colors',
        className,
      )}
      {...props}
    />
  );
}

export function Switch({
  checked,
  onCheckedChange,
  label,
}: {
  checked: boolean;
  onCheckedChange: (val: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-app)]',
        checked
          ? 'bg-[var(--pill-bg)] border-[var(--pill-bg)]'
          : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)]',
      )}
    >
      <span
        className={cn(
          'pointer-events-none block h-4 w-4 rounded-full transition-transform shadow-xs',
          checked
            ? 'translate-x-5.5 bg-[var(--pill-fg)]'
            : 'translate-x-1 bg-[var(--text-secondary)]',
        )}
      />
    </button>
  );
}

/** Responsive centered shadcn Dialog / mobile bottom sheet. */
export function ModalSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidthClass?: string;
}) {
  const { t } = useI18n();
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'w-full rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden',
          maxWidthClass,
        )}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] truncate">{title}</h2>
            {subtitle ? (
              <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="h-8 w-8 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5 space-y-4">{children}</div>
      </div>
    </div>
  );
}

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
