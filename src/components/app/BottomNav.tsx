import { useEffect, type ComponentType, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { SlidingPillTrack } from '@/components/app/SlidingPillTrack';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { dispatchBackPress, useBackStack } from '@/lib/backStack';
import { cn } from '@/lib/utils';

export interface BottomNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  badgeDot?: boolean;
  badgeAriaLabel?: string;
}

interface BottomNavProps<T extends string> {
  items: Array<BottomNavItem<T>>;
  activeId: T;
  onSelect: (id: T) => void;
  onActionClick: () => void;
  actionAriaLabel: string;
  actionTitle?: string;
  actionMenuOpen?: boolean;
  onCloseActionMenu?: () => void;
  actionMenuContent?: ReactNode;
  hidden?: boolean;
  className?: string;
}

/**
 * Floating bottom navigation pill combining the 3 top-level tabs and a fixed-width
 * circular "+" action button on the right, with an optional Radix Popover anchored above "+".
 */
export function BottomNav<T extends string>({
  items,
  activeId,
  onSelect,
  onActionClick,
  actionAriaLabel,
  actionTitle,
  actionMenuOpen = false,
  onCloseActionMenu,
  actionMenuContent,
  hidden = false,
  className,
}: BottomNavProps<T>) {
  useBackStack({
    enabled: Boolean(actionMenuOpen && !hidden && onCloseActionMenu),
    kind: 'popover',
    onBack: () => onCloseActionMenu?.(),
  });

  useEffect(() => {
    if (hidden && actionMenuOpen && onCloseActionMenu) {
      onCloseActionMenu();
    }
  }, [hidden, actionMenuOpen, onCloseActionMenu]);

  const hasActionMenu = Boolean(actionMenuContent);
  const showPopover = Boolean(actionMenuOpen && !hidden && hasActionMenu);

  const actionButton = (
    <button
      type="button"
      tabIndex={hidden ? -1 : undefined}
      onClick={hasActionMenu ? undefined : onActionClick}
      aria-label={actionAriaLabel}
      aria-expanded={hasActionMenu ? showPopover : undefined}
      title={actionTitle ?? actionAriaLabel}
      className="shrink-0 w-12 h-12 min-w-[48px] min-h-[48px] rounded-full bg-[var(--pill-bg)] text-[var(--pill-fg)] flex items-center justify-center shadow-sm hover:opacity-90 active:scale-[0.92] transition-[transform,opacity] duration-150 ease-out motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
    >
      <Plus
        data-open={hasActionMenu && showPopover ? 'true' : undefined}
        className={cn('w-5 h-5', hasActionMenu && 'menu-action-plus')}
        strokeWidth={2}
      />
    </button>
  );

  return (
    <nav
      aria-hidden={hidden}
      className={cn(
        'fixed bottom-0 inset-x-0 z-30 pointer-events-none px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-[var(--bg-app)] via-[var(--bg-app)]/88 to-transparent transition-all duration-[350ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
        hidden && 'translate-y-full opacity-0',
        className,
      )}
    >
      <div className="relative max-w-md mx-auto">
        {/* Single unified floating pill: 3 tabs + circular "+" button */}
        <div
          className={cn(
            'relative z-30 flex items-center gap-2 rounded-full bg-[var(--card)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-[0_8px_28px_rgba(0,0,0,0.24)] p-1.5',
            hidden ? 'pointer-events-none' : 'pointer-events-auto',
          )}
        >
          <SlidingPillTrack
            activeKey={activeId}
            pillClassName="rounded-full bg-foreground/10"
            style={{
              gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))`,
            }}
            className="flex-1 min-w-0 grid gap-0.5"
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
                  onClick={() => {
                    if (actionMenuOpen && onCloseActionMenu) {
                      onCloseActionMenu();
                    }
                    onSelect(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  aria-label={
                    item.badgeDot && item.badgeAriaLabel
                      ? `${item.label} — ${item.badgeAriaLabel}`
                      : undefined
                  }
                  title={item.badgeDot ? item.badgeAriaLabel : undefined}
                  className={cn(
                    'relative z-10 min-h-[48px] h-12 rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors cursor-pointer px-1.5',
                    active
                      ? 'text-foreground font-semibold'
                      : 'text-muted-foreground hover:text-foreground/80 font-medium',
                  )}
                >
                  <span className="relative inline-flex items-center justify-center shrink-0">
                    <Icon
                      className="w-[18px] h-[18px] shrink-0"
                      strokeWidth={active ? 2 : 1.75}
                    />
                    {item.badgeDot ? (
                      <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-2.5 w-2 h-2 rounded-full bg-[var(--dot-red)]"
                      />
                    ) : null}
                  </span>
                  <span className="leading-tight whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </SlidingPillTrack>

          {hasActionMenu ? (
            <Popover
              open={showPopover}
              onOpenChange={(next) => {
                if (next) {
                  if (!actionMenuOpen) onActionClick();
                } else {
                  onCloseActionMenu?.();
                }
              }}
            >
              <PopoverTrigger asChild>{actionButton}</PopoverTrigger>
              <PopoverContent
                side="top"
                align="end"
                sideOffset={8}
                collisionPadding={12}
                role="menu"
                onOpenAutoFocus={(e) => e.preventDefault()}
                onCloseAutoFocus={(e) => e.preventDefault()}
                onEscapeKeyDown={(e) => {
                  e.preventDefault();
                  dispatchBackPress();
                }}
                className="z-40 menu-popover-animated w-fit min-w-[112px] max-w-[calc(100vw-24px)] p-1 space-y-0.5"
              >
                {actionMenuContent}
              </PopoverContent>
            </Popover>
          ) : (
            actionButton
          )}
        </div>
      </div>
    </nav>
  );
}
