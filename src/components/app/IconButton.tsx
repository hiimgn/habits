import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type IconButtonVariant = 'surface' | 'surface-elevated' | 'primary' | 'ghost' | 'outline' | 'contrast';
export type IconButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'fab';
export type IconButtonShape = 'circle' | 'square';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  shape?: IconButtonShape;
  active?: boolean;
  badgeDot?: boolean;
}

const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  surface:
    'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]',
  'surface-elevated':
    'bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]',
  primary:
    'bg-[var(--pill-bg)] border border-[var(--pill-bg)] text-[var(--pill-fg)] hover:opacity-90 shadow-xs',
  ghost:
    'bg-transparent border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] active:bg-[var(--bg-surface-elevated)]',
  outline:
    'bg-transparent border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]',
  contrast:
    'bg-[var(--contrast-pill-bg)] border border-transparent text-[var(--contrast-pill-fg)] hover:bg-[var(--contrast-pill-bg-hover)]',
};

const SIZE_CLASSES: Record<IconButtonSize, string> = {
  xs: 'h-7 w-7',
  sm: 'h-8 w-8',
  md: 'h-10 w-10 lg:h-9 lg:w-9',
  lg: 'h-12 w-12',
  fab: 'w-[52px] h-[52px] shadow-[0_8px_24px_rgba(0,0,0,0.28)]',
};

const SHAPE_CLASSES: Record<IconButtonShape, string> = {
  circle: 'rounded-full after:rounded-full',
  square: 'rounded-lg after:rounded-lg',
};

/** Standardized icon button (circle or rounded square) with >= 44px accessible touch target. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      variant = 'surface',
      size = 'md',
      shape = 'circle',
      active = false,
      badgeDot = false,
      className,
      type = 'button',
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'relative inline-flex items-center justify-center shrink-0 transition-[background-color,border-color,color,opacity,transform] active:scale-95 disabled:opacity-35 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]',
          'after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]',
          SHAPE_CLASSES[shape],
          VARIANT_CLASSES[variant],
          active &&
            variant !== 'primary' &&
            'bg-[var(--pill-bg)] text-[var(--pill-fg)] border-[var(--pill-bg)] hover:opacity-90',
          SIZE_CLASSES[size],
          className,
        )}
        {...props}
      >
        {children}
        {badgeDot ? (
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 w-2 h-2 rounded-full bg-foreground ring-2 ring-[var(--bg-surface-2)]"
          />
        ) : null}
      </button>
    );
  },
);
IconButton.displayName = 'IconButton';
