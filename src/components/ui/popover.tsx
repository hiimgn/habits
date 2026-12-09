import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ElementRef,
} from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { useAppSheetContainer } from '@/components/app/AppSheet';
import { dispatchBackPress } from '@/lib/backStack';
import { cn } from '@/lib/utils';

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;
export const PopoverClose = PopoverPrimitive.Close;

export const PopoverContent = forwardRef<
  ElementRef<typeof PopoverPrimitive.Content>,
  ComponentPropsWithoutRef<typeof PopoverPrimitive.Content> & {
    /** Override portal mount target. Defaults to active AppSheet container (or document.body). */
    container?: HTMLElement | null;
  }
>(
  (
    {
      className,
      align = 'center',
      sideOffset = 8,
      collisionPadding = 12,
      avoidCollisions = true,
      container,
      onEscapeKeyDown,
      ...props
    },
    ref,
  ) => {
    const sheetContainer = useAppSheetContainer();
    const portalContainer = container !== undefined ? container : (sheetContainer ?? undefined);

    return (
      <PopoverPrimitive.Portal container={portalContainer}>
        <PopoverPrimitive.Content
          ref={ref}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={collisionPadding}
          avoidCollisions={avoidCollisions}
          onEscapeKeyDown={(e) => {
            if (onEscapeKeyDown) {
              onEscapeKeyDown(e);
              return;
            }
            // Route Escape through centralized BackStack so parent sheets never double-close
            e.preventDefault();
            if (!dispatchBackPress()) {
              // Fallback: if this popover is not registered in BackStack, allow Radix to close it
            }
          }}
          className={cn(
            'z-[90] rounded-2xl border border-[var(--border-subtle)] bg-[var(--card)] text-[var(--card-foreground)] shadow-[0_12px_32px_rgba(0,0,0,0.28)] outline-none',
            className,
          )}
          {...props}
        />
      </PopoverPrimitive.Portal>
    );
  },
);
PopoverContent.displayName = PopoverPrimitive.Content.displayName;

export const PopoverArrow = forwardRef<
  ElementRef<typeof PopoverPrimitive.Arrow>,
  ComponentPropsWithoutRef<typeof PopoverPrimitive.Arrow>
>(({ className, width = 12, height = 7, ...props }, ref) => (
  <PopoverPrimitive.Arrow ref={ref} asChild width={width} height={height} {...props}>
    <svg
      width={width}
      height={height}
      viewBox="0 0 12 7"
      aria-hidden="true"
      className={cn('-mt-px block overflow-visible', className)}
    >
      <path d="M0 0 L6 6 L12 0 Z" className="fill-[var(--card)]" />
      <path
        d="M0.5 0.5 L6 6 L11.5 0.5"
        fill="none"
        stroke="var(--border-subtle)"
        strokeWidth="1"
      />
    </svg>
  </PopoverPrimitive.Arrow>
));
PopoverArrow.displayName = PopoverPrimitive.Arrow.displayName;
