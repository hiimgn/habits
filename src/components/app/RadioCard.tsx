import type { ReactNode } from 'react';
import { HelpBubble } from '@/components/app/HelpBubble';
import { cn } from '@/lib/utils';

interface RadioCardProps {
  selected: boolean;
  onSelect: () => void;
  title: ReactNode;
  description?: ReactNode;
  helpText?: string;
  helpLabel?: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

/** Standardized selectable radio card across modals and pickers. */
export function RadioCard({
  selected,
  onSelect,
  title,
  description,
  helpText,
  helpLabel,
  icon,
  trailing,
  compact = false,
  disabled = false,
  className,
}: RadioCardProps) {
  if (helpText) {
    const resolvedAriaLabel =
      helpLabel ?? (typeof title === 'string' && title ? title : 'Info');

    return (
      <div
        className={cn(
          'relative w-full rounded-2xl border transition-colors flex items-center gap-2.5',
          compact ? 'px-3.5 py-2.5' : 'px-3.5 py-3',
          selected
            ? 'bg-[var(--bg-surface-2)] border-[var(--border-strong)]'
            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]/70',
          disabled && 'opacity-45 pointer-events-none',
          className,
        )}
      >
        <button
          type="button"
          role="radio"
          aria-checked={selected}
          disabled={disabled}
          onClick={onSelect}
          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-xl after:content-[''] after:absolute after:inset-0 after:rounded-2xl"
        >
          <span
            aria-hidden="true"
            className={cn(
              'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors',
              selected
                ? 'border-[var(--pill-bg)] bg-[var(--pill-bg)]'
                : 'border-[var(--border-strong)] bg-transparent',
            )}
          >
            {selected ? <span className="w-1.5 h-1.5 rounded-full bg-[var(--pill-fg)]" /> : null}
          </span>

          {icon ? (
            <span className="shrink-0 text-[var(--text-secondary)]">{icon}</span>
          ) : null}

          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
              {title}
            </div>
            {description ? (
              <div className="text-xs text-[var(--text-muted)] mt-0.5 leading-snug">
                {description}
              </div>
            ) : null}
          </div>
        </button>

        {trailing ? <div className="relative z-10 shrink-0 self-center">{trailing}</div> : null}
        <HelpBubble
          helpText={helpText}
          ariaLabel={resolvedAriaLabel}
          className="z-10"
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'w-full rounded-2xl border text-left transition-colors cursor-pointer flex items-start gap-3 disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
        compact ? 'px-3.5 py-2.5' : 'p-3.5',
        selected
          ? 'bg-[var(--bg-surface-2)] border-[var(--border-strong)]'
          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]/70',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors',
          selected
            ? 'border-[var(--pill-bg)] bg-[var(--pill-bg)]'
            : 'border-[var(--border-strong)] bg-transparent',
        )}
      >
        {selected ? <span className="w-1.5 h-1.5 rounded-full bg-[var(--pill-fg)]" /> : null}
      </span>

      {icon ? (
        <span className="mt-0.5 shrink-0 text-[var(--text-secondary)]">{icon}</span>
      ) : null}

      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
          {title}
        </div>
        {description ? (
          <div className="text-xs text-[var(--text-muted)] mt-0.5 leading-snug">
            {description}
          </div>
        ) : null}
      </div>

      {trailing ? <div className="shrink-0 self-center">{trailing}</div> : null}
    </button>
  );
}
