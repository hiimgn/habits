import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { useAppSheetContainer } from '@/components/app/AppSheet';
import { useBackStack } from '@/lib/backStack';
import { cn } from '@/lib/utils';

/** Floating help popover triggered by circled `i` (`Info`) with 44px touch hit target. */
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
  const sheetContainer = useAppSheetContainer();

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

  useBackStack({
    enabled: open,
    kind: 'popover',
    onBack: () => setOpen(false),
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
    window.addEventListener('resize', handleClose);
    window.addEventListener('scroll', handleClose, true);
    return () => {
      window.removeEventListener('resize', handleClose);
      window.removeEventListener('scroll', handleClose, true);
    };
  }, [open]);

  const handleToggle = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setOpen((v) => !v);
  };

  const portalTarget = sheetContainer ?? (typeof document !== 'undefined' ? document.body : null);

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
            'relative inline-flex items-center justify-center rounded-full cursor-pointer transition-colors shrink-0',
            'after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px] after:rounded-full',
            variant === 'pill'
              ? 'w-5 h-5 bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              : 'w-4 h-4 text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            open && 'text-[var(--text-primary)]',
            className,
          )}
        >
          <Info className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      )}

      {open && portalTarget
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
            portalTarget,
          )
        : null}
    </>
  );
}
