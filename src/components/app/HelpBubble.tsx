import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Info } from 'lucide-react';
import {
  Popover,
  PopoverArrow,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { dispatchBackPress, useBackStack } from '@/lib/backStack';
import { cn } from '@/lib/utils';

interface HelpBubbleContextValue {
  activeId: string | null;
  openBubble: (id: string) => void;
  closeBubble: (id: string) => void;
}

const HelpBubbleContext = createContext<HelpBubbleContextValue | null>(null);

/**
 * Shared coordinator so only a single HelpBubble popover stays open at any time.
 */
export function HelpBubbleProvider({ children }: { children: ReactNode }) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const openBubble = useCallback((id: string) => {
    setActiveId(id);
  }, []);

  const closeBubble = useCallback((id: string) => {
    setActiveId((prev) => (prev === id ? null : prev));
  }, []);

  const value = useMemo(
    () => ({ activeId, openBubble, closeBubble }),
    [activeId, openBubble, closeBubble],
  );

  return (
    <HelpBubbleContext.Provider value={value}>{children}</HelpBubbleContext.Provider>
  );
}

/**
 * Floating help popover triggered by tapping the circled `i` (`Info`) icon.
 * Built on Radix Popover (no manual coordinates) so placement, collision flipping,
 * and arrow alignment stay locked to the trigger icon inside scrolling views and vaul sheets.
 */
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
  const [localOpen, setLocalOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tooltipId = useId();
  const ctx = useContext(HelpBubbleContext);

  const open = ctx ? ctx.activeId === tooltipId : localOpen;

  const setOpen = useCallback(
    (next: boolean) => {
      if (ctx) {
        if (next) {
          ctx.openBubble(tooltipId);
        } else {
          ctx.closeBubble(tooltipId);
        }
      } else {
        setLocalOpen(next);
      }
    },
    [ctx, tooltipId],
  );

  useBackStack({
    enabled: open,
    kind: 'popover',
    onBack: () => setOpen(false),
  });

  const handleStopPropagation = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {renderTrigger ? (
          renderTrigger({
            ref: triggerRef,
            open,
            onClick: handleStopPropagation,
            ariaDescribedBy: open ? tooltipId : undefined,
          })
        ) : (
          <button
            ref={triggerRef}
            type="button"
            onClick={handleStopPropagation}
            aria-label={ariaLabel}
            aria-describedby={open ? tooltipId : undefined}
            className={cn(
              'relative inline-flex items-center justify-center rounded-full cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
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
      </PopoverTrigger>

      <PopoverContent
        id={tooltipId}
        side="top"
        align="center"
        sideOffset={8}
        collisionPadding={12}
        avoidCollisions
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          dispatchBackPress();
        }}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(false);
        }}
        className="w-max max-w-[min(280px,calc(100vw-24px))] rounded-xl border border-[var(--border-subtle)] bg-[var(--card)] text-[var(--card-foreground)] px-3 py-2 text-sm font-normal leading-snug shadow-md"
      >
        <span className="block">{helpText}</span>
        <PopoverArrow width={12} height={7} />
      </PopoverContent>
    </Popover>
  );
}
