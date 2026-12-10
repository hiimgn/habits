import type { ReactNode } from 'react';
import { SlidingPillTrack } from '@/components/app/SlidingPillTrack';
import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label?: ReactNode;
  icon?: ReactNode;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onValueChange: (next: T) => void;
  resetKey?: string | number;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
  itemClassName?: string;
}

/**
 * Unified shadcn segmented control built on SlidingPillTrack.
 * Use for every adjacent single-choice selector across the app.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  resetKey,
  size = 'md',
  fullWidth = true,
  className,
  itemClassName,
}: SegmentedControlProps<T>) {
  return (
    <SlidingPillTrack
      activeKey={value}
      resetKey={resetKey}
      pillClassName="rounded-full bg-foreground/10"
      style={{
        gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))`,
      }}
      className={cn(
        fullWidth ? 'grid w-full' : 'inline-grid',
        'items-center gap-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] p-[3px]',
        className,
      )}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={opt.disabled}
            data-pill-active={active ? 'true' : undefined}
            aria-label={opt.ariaLabel}
            aria-pressed={active}
            title={opt.title}
            onClick={() => onValueChange(opt.value)}
            className={cn(
              'relative z-10 rounded-full transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 min-w-0 disabled:opacity-45 disabled:pointer-events-none after:content-[""] after:absolute after:inset-x-0 after:top-1/2 after:-translate-y-1/2 after:min-h-[44px]',
              size === 'sm'
                ? 'h-7 px-2.5 text-xs'
                : 'h-[30px] px-3 text-[13px]',
              active
                ? 'text-foreground font-semibold'
                : 'text-muted-foreground hover:text-foreground/80 font-medium',
              itemClassName,
            )}
          >
            {opt.icon}
            {opt.label ? <span className="truncate">{opt.label}</span> : null}
          </button>
        );
      })}
    </SlidingPillTrack>
  );
}
