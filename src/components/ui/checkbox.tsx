import type { MouseEvent } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CheckboxProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  'aria-label'?: string;
  size?: 'sm' | 'md';
  className?: string;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
}

const SIZE_CLASSES: Record<NonNullable<CheckboxProps['size']>, { box: string; icon: string }> = {
  sm: { box: 'w-5 h-5', icon: 'w-3.5 h-3.5' },
  md: { box: 'w-5.5 h-5.5', icon: 'w-4 h-4' },
};

/**
 * Shared square Notion/shadcn-style checkbox built on native `<button role="checkbox">`.
 * Guarantees a >= 44×44px invisible touch hitbox and theme-aware contrast in dark & light themes.
 */
export function Checkbox({
  checked,
  onCheckedChange,
  disabled = false,
  'aria-label': ariaLabel,
  size = 'sm',
  className,
  onClick,
}: CheckboxProps) {
  const sizing = SIZE_CLASSES[size];

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented && !disabled) {
          onCheckedChange(!checked);
        }
      }}
      className={cn(
        'relative inline-flex items-center justify-center shrink-0 rounded-[6px] border-[1.5px] cursor-pointer select-none',
        'transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-surface)]',
        'disabled:opacity-45 disabled:pointer-events-none',
        'after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]',
        sizing.box,
        checked
          ? 'bg-[var(--pill-bg)] border-[var(--pill-bg)] text-[var(--pill-fg)]'
          : 'bg-[var(--bg-surface-2)] border-[var(--border-strong)] text-transparent hover:border-[var(--text-primary)]',
        className,
      )}
    >
      {checked ? <Check className={sizing.icon} strokeWidth={2.25} aria-hidden="true" /> : null}
    </button>
  );
}
