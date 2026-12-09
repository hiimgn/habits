import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';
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
  centered = false,
  hideCloseButton = false,
  hideHeaderDivider = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidthClass?: string;
  centered?: boolean;
  hideCloseButton?: boolean;
  hideHeaderDivider?: boolean;
}) {
  const { t } = useI18n();
  if (!open) return null;
  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex justify-center bg-black/75 backdrop-blur-xs',
        centered ? 'items-center p-4' : 'items-end sm:items-center p-0 sm:p-4',
      )}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'w-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden',
          centered ? 'rounded-2xl' : 'rounded-t-3xl sm:rounded-2xl',
          maxWidthClass,
        )}
      >
        <div
          className={cn(
            'relative flex flex-col gap-1.5 px-5 sm:px-6 text-left shrink-0',
            hideHeaderDivider
              ? 'pt-5 sm:pt-6 pb-2'
              : 'py-4 border-b border-[var(--border-subtle)]',
          )}
        >
          <h2
            className={cn(
              'text-[17px] sm:text-lg font-semibold leading-snug tracking-[-0.015em] text-[var(--text-primary)]',
              !hideCloseButton && 'pr-8',
            )}
          >
            {title}
          </h2>
          {subtitle ? (
            <p className="text-[13px] text-[var(--text-secondary)] leading-snug">
              {subtitle}
            </p>
          ) : null}
          {!hideCloseButton ? (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('close')}
              className="absolute right-4 top-4 rounded-md p-1.5 text-[var(--text-secondary)] opacity-70 transition-all hover:opacity-100 hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>
        <div
          className={cn(
            'overflow-y-auto px-5 sm:px-6 pb-5 sm:pb-6 space-y-4',
            hideHeaderDivider ? 'pt-2' : 'pt-5',
          )}
        >
          {children}
        </div>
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

/** Floating speech-bubble help popover triggered by `?` and dismissed on outside tap. */
export function HelpBubble({
  helpText,
  ariaLabel,
  variant = 'ghost',
  className,
  renderTrigger,
}: {
  helpText: string;
  ariaLabel: string;
  variant?: 'ghost' | 'pill';
  className?: string;
  renderTrigger?: (props: {
    ref: RefObject<HTMLButtonElement | null>;
    open: boolean;
    onClick: (e: MouseEvent<HTMLButtonElement>) => void;
    ariaDescribedBy: string | undefined;
  }) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const tooltipId = useId();

  const [pos, setPos] = useState<{
    top: number;
    left: number;
    arrowLeft: number;
    placement: 'top' | 'bottom';
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    arrowLeft: 20,
    placement: 'top',
    ready: false,
  });

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const bubble = bubbleRef.current;
    if (!trigger || !bubble) return;

    const triggerRect = trigger.getBoundingClientRect();
    const bubbleRect = bubble.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 10;

    const bubbleW = bubbleRect.width;
    const bubbleH = bubbleRect.height;
    const anchorX = triggerRect.left + triggerRect.width / 2;

    const left = Math.max(margin, Math.min(vw - bubbleW - margin, anchorX - bubbleW / 2));
    const canPlaceTop = triggerRect.top - bubbleH - gap >= margin;
    const placement: 'top' | 'bottom' = canPlaceTop ? 'top' : 'bottom';
    const rawTop = canPlaceTop ? triggerRect.top - bubbleH - gap : triggerRect.bottom + gap;
    const top = Math.max(margin, Math.min(vh - bubbleH - margin, rawTop));
    const arrowLeft = Math.max(14, Math.min(bubbleW - 14, anchorX - left));

    setPos({ top, left, arrowLeft, placement, ready: true });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPos((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    updatePosition();
  }, [open, helpText, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handleClose = () => setOpen(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('resize', handleClose);
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('resize', handleClose);
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleToggle = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setOpen((v) => !v);
  };

  return (
    <>
      {renderTrigger ? (
        renderTrigger({
          ref: triggerRef,
          open,
          onClick: handleToggle,
          ariaDescribedBy: open ? tooltipId : undefined,
        })
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={handleToggle}
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-describedby={open ? tooltipId : undefined}
          className={cn(
            'inline-flex items-center justify-center rounded-full cursor-pointer transition-colors shrink-0',
            variant === 'pill'
              ? 'w-5 h-5 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              : 'w-4 h-4 text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            open && 'text-[var(--text-primary)]',
            className,
          )}
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      )}

      {open && typeof document !== 'undefined'
        ? createPortal(
            <>
              <div
                aria-hidden="true"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                }}
                className="fixed inset-0 z-[89]"
              />
              <div
                ref={bubbleRef}
                id={tooltipId}
                role="tooltip"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                }}
                style={{
                  top: pos.top,
                  left: pos.left,
                  visibility: pos.ready ? 'visible' : 'hidden',
                }}
                className="fixed z-[90] w-max max-w-[min(280px,calc(100vw-24px))] rounded-2xl border border-[var(--border-strong)]/65 bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] px-3.5 py-2.5 text-xs font-normal leading-relaxed shadow-[0_12px_32px_rgba(0,0,0,0.42)]"
              >
                <span
                  aria-hidden="true"
                  style={{ left: pos.arrowLeft - 5 }}
                  className={cn(
                    'absolute w-2.5 h-2.5 rotate-45 bg-[var(--bg-surface-elevated)]',
                    pos.placement === 'top'
                      ? '-bottom-[5px] border-r border-b border-[var(--border-strong)]/65'
                      : '-top-[5px] border-l border-t border-[var(--border-strong)]/65',
                  )}
                />
                <span className="relative z-10 block">{helpText}</span>
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  );
}

