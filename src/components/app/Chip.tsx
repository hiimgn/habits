import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type ChipVariant = 'default' | 'selected' | 'muted' | 'locked' | 'accent';
export type ChipSize = 'xs' | 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<ChipVariant, string> = {
  default:
    'bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]',
  selected:
    'bg-[var(--pill-bg)] border border-[var(--pill-bg)] text-[var(--pill-fg)] font-semibold',
  muted:
    'bg-[var(--bg-surface-2)]/70 border border-[var(--border-subtle)] text-[var(--text-muted)]',
  locked:
    'bg-[var(--bg-surface-2)]/75 border border-[var(--border-subtle)] text-[var(--text-muted)] opacity-75',
  accent:
    'border border-transparent text-[var(--chip-fg)] font-medium hover:opacity-90',
};

const SIZE_CLASSES: Record<ChipSize, string> = {
  xs: 'h-6 px-2.5 text-[11px] rounded-full',
  sm: 'h-7 px-3 text-xs rounded-full',
  md: 'h-8 px-3.5 text-xs rounded-full',
  lg: 'h-10 px-4 text-[13.5px] rounded-full',
};

function getAccentStyle(variant: ChipVariant, tone: 1 | 2 | 3) {
  if (variant !== 'accent') return undefined;
  return {
    backgroundColor:
      tone === 1 ? 'var(--chip-1)' : tone === 2 ? 'var(--chip-2)' : 'var(--chip-3)',
  };
}

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ChipVariant;
  tone?: 1 | 2 | 3;
  size?: ChipSize;
}

/** Interactive pill chip for filters, suggestions, time slots, and weekday toggles. */
export function Chip({
  variant = 'default',
  tone = 1,
  size = 'md',
  className,
  style,
  type = 'button',
  ...props
}: ChipProps) {
  return (
    <button
      type={type}
      style={{ ...getAccentStyle(variant, tone), ...style }}
      className={cn(
        'relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 font-medium transition-[background-color,border-color,color,opacity,transform] active:scale-[0.97] disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  );
}

export interface ChipBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: Exclude<ChipVariant, 'accent'>;
  size?: ChipSize;
  children: ReactNode;
}

/** Non-interactive pill label sharing identical Chip tokens and scale. */
export function ChipBadge({
  variant = 'default',
  size = 'xs',
  className,
  children,
  ...props
}: ChipBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 font-semibold leading-none',
        VARIANT_CLASSES[variant].replace(/hover:[^\s]+/g, ''),
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
