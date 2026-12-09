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
  className?: string;
}

/**
 * Standardized mobile floating dock navigation with SlidingPillTrack
 * and consistent strokeWidth={1.75} Lucide icons.
 */
export function BottomNav<T extends string>({
  items,
  activeId,
  onSelect,
  className,
}: BottomNavProps<T>) {
  return (
    <nav
      className={cn(
        'lg:hidden fixed bottom-0 inset-x-0 z-30 pointer-events-none px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-[var(--bg-app)] via-[var(--bg-app)]/88 to-transparent',
        className,
      )}
    >
      <SlidingPillTrack
        activeKey={activeId}
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))`,
        }}
        className="pointer-events-auto max-w-md mx-auto rounded-full bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-[0_8px_28px_rgba(0,0,0,0.28)] p-1.5 grid gap-1"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-pill-active={active ? 'true' : undefined}
              onClick={() => onSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative z-10 h-11 rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer',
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
