import type { ComponentType } from 'react';
import { SlidingPillTrack } from '@/components/app/SlidingPillTrack';
import { cn } from '@/lib/utils';

export interface BottomNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
}

interface BottomNavProps<T extends string> {
  items: Array<BottomNavItem<T>>;
  activeId: T;
  onSelect: (id: T) => void;
  hidden?: boolean;
  className?: string;
}

/**
 * Standardized mobile floating dock navigation with SlidingPillTrack,
 * smooth hide-on-sheet slide transition, and 44px touch targets.
 */
export function BottomNav<T extends string>({
  items,
  activeId,
  onSelect,
  hidden = false,
  className,
}: BottomNavProps<T>) {
  return (
    <nav
      aria-hidden={hidden}
      className={cn(
        'lg:hidden fixed bottom-0 inset-x-0 z-30 pointer-events-none px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-[var(--bg-app)] via-[var(--bg-app)]/88 to-transparent transition-all duration-[350ms] ease-[cubic-bezier(0.32,0.72,0,1)]',
        hidden && 'translate-y-full opacity-0',
        className,
      )}
    >
      <SlidingPillTrack
        activeKey={activeId}
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))`,
        }}
        className={cn(
          'max-w-md mx-auto rounded-full bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-[0_8px_28px_rgba(0,0,0,0.28)] p-1.5 grid gap-1',
          hidden ? 'pointer-events-none' : 'pointer-events-auto',
        )}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              tabIndex={hidden ? -1 : undefined}
              data-pill-active={active ? 'true' : undefined}
              onClick={() => onSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative z-10 min-h-[44px] h-11 rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer',
                active
                  ? 'text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]',
              )}
            >
              <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2 : 1.75} />
              <span className="leading-none">{item.label}</span>
            </button>
          );
        })}
      </SlidingPillTrack>
    </nav>
  );
}
