import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ElementRef,
} from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { useAppSheetContainer } from '@/components/app/AppSheet';
import { cn } from '@/lib/utils';

export const Select = SelectPrimitive.Root;
export const SelectGroup = SelectPrimitive.Group;
export const SelectValue = SelectPrimitive.Value;

export const SelectTrigger = forwardRef<
  ElementRef<typeof SelectPrimitive.Trigger>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger> & {
    centered?: boolean;
  }
>(({ className, children, centered = false, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      'relative flex min-h-[44px] h-11 w-full items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] focus:outline-none focus-visible:border-[var(--border-strong)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]/35 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer [&>span]:truncate [&>span]:min-w-0',
      centered
        ? 'justify-center px-7 [&>span]:w-full [&>span]:text-center'
        : 'justify-between gap-2 px-4 [&>span]:flex-1 [&>span]:text-left',
      'after:content-[""] after:absolute after:inset-x-0 after:top-1/2 after:-translate-y-1/2 after:min-h-[44px] after:rounded-full',
      className,
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown
        className={cn(
          'h-4 w-4 shrink-0 text-[var(--text-muted)] pointer-events-none',
          centered && 'absolute right-3 top-1/2 -translate-y-1/2',
        )}
        strokeWidth={1.75}
      />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
));
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;

export const SelectScrollUpButton = forwardRef<
  ElementRef<typeof SelectPrimitive.ScrollUpButton>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={cn(
      'flex cursor-default items-center justify-center py-1 text-[var(--text-muted)]',
      className,
    )}
    {...props}
  >
    <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
  </SelectPrimitive.ScrollUpButton>
));
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName;

export const SelectScrollDownButton = forwardRef<
  ElementRef<typeof SelectPrimitive.ScrollDownButton>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={cn(
      'flex cursor-default items-center justify-center py-1 text-[var(--text-muted)]',
      className,
    )}
    {...props}
  >
    <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
  </SelectPrimitive.ScrollDownButton>
));
SelectScrollDownButton.displayName = SelectPrimitive.ScrollDownButton.displayName;

export const SelectContent = forwardRef<
  ElementRef<typeof SelectPrimitive.Content>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = 'item-aligned', ...props }, ref) => {
  const sheetContainer = useAppSheetContainer();

  return (
    <SelectPrimitive.Portal container={sheetContainer ?? undefined}>
      <SelectPrimitive.Content
        ref={ref}
        position={position}
        sideOffset={position === 'popper' ? 6 : undefined}
        className={cn(
          'select-content-animated relative z-[80] max-h-72 max-w-[calc(100vw-24px)] overflow-hidden rounded-[24px] border border-[var(--border-subtle)] bg-[var(--card)] text-[var(--text-primary)] shadow-[0_14px_38px_rgba(0,0,0,0.45)]',
          position === 'popper'
            ? 'w-fit min-w-[var(--radix-select-trigger-width)]'
            : 'min-w-[8rem]',
          className,
        )}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={cn(
            'p-1.5 space-y-0.5',
            position === 'popper' && 'w-full min-w-[var(--radix-select-trigger-width)]',
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
});
SelectContent.displayName = SelectPrimitive.Content.displayName;

export const SelectItem = forwardRef<
  ElementRef<typeof SelectPrimitive.Item>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      'relative flex min-h-[40px] h-10 w-full cursor-pointer select-none items-center justify-between gap-2 whitespace-nowrap rounded-full pl-3.5 pr-9 text-sm text-[var(--text-primary)] outline-none transition-colors duration-100 data-[highlighted]:bg-[var(--seg-active-bg)] active:bg-[var(--seg-active-bg)] data-[state=checked]:font-medium data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
      className,
    )}
    {...props}
  >
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    <span className="absolute right-3 flex h-4 w-4 items-center justify-center pointer-events-none">
      <SelectPrimitive.ItemIndicator>
        <Check className="h-4 w-4 text-[var(--text-primary)]" strokeWidth={1.75} />
      </SelectPrimitive.ItemIndicator>
    </span>
  </SelectPrimitive.Item>
));
SelectItem.displayName = SelectPrimitive.Item.displayName;
