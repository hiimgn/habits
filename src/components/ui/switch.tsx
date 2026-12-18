import { cn } from '@/lib/utils';

export function Switch({
  checked,
  onCheckedChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onCheckedChange: (val: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)] disabled:opacity-45 disabled:pointer-events-none',
        'after:content-[""] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]',
        checked
          ? 'bg-[var(--pill-bg)]'
          : 'bg-[var(--bg-surface-2)] ring-1 ring-inset ring-[var(--border-subtle)]',
      )}
    >
      <span
        className={cn(
          'pointer-events-none block h-5 w-5 rounded-full transition-transform shadow-sm',
          checked
            ? 'translate-x-5 bg-[var(--pill-fg)]'
            : 'translate-x-0 bg-[var(--text-secondary)]',
        )}
      />
    </button>
  );
}
