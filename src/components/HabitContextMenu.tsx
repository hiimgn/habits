import { Archive, Bell, Pencil, Trash2, type LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useBackStack } from '@/lib/backStack';
import { computeContextMenuPlacement } from '@/lib/contextMenuPlacement';
import { displayHabitName, useI18n } from '@/lib/i18n';
import { prefersReducedMotion } from '@/lib/motionTiming';
import { useRegisterPageCover } from '@/lib/pageCover';
import { cn } from '@/lib/utils';
import type { Habit } from '@/types/habit';

export interface HabitContextMenuTarget {
  habit: Habit;
  /** The card element that was pressed; used for its position and as the lifted snapshot. */
  anchor: HTMLElement;
}

export interface HabitContextMenuProps {
  target: HabitContextMenuTarget | null;
  onClose: () => void;
  onOpenReminders: (habit: Habit) => void;
  onEdit: (habit: Habit) => void;
  onArchive: (habit: Habit) => void;
  onDelete: (habit: Habit) => void;
}

const EXIT_MS = 160;
/** Ignore scrim taps right after opening so the trailing click of the press itself can't close the menu. */
const SCRIM_IGNORE_MS = 250;

interface MenuItem {
  key: string;
  icon: LucideIcon;
  label: string;
  destructive?: boolean;
  run: (habit: Habit) => void;
}

/**
 * Long-press / right-click context menu for a habit card: the page behind dims, the pressed card
 * lifts out as a snapshot, and a compact bubble with the card's actions appears next to it.
 */
export function HabitContextMenu({
  target,
  onClose,
  onOpenReminders,
  onEdit,
  onArchive,
  onDelete,
}: HabitContextMenuProps) {
  const { lang, t } = useI18n();
  const open = Boolean(target);

  // Keep the last target mounted while the exit animation plays.
  const [shown, setShown] = useState<HabitContextMenuTarget | null>(null);
  const [closing, setClosing] = useState(false);
  const openedAtRef = useRef(0);
  const hostRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (target) {
      openedAtRef.current = Date.now();
      setShown(target);
      setClosing(false);
      return;
    }
    setClosing(true);
    const timer = window.setTimeout(
      () => {
        setShown(null);
        setClosing(false);
      },
      prefersReducedMotion() ? 100 : EXIT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [target]);

  // Pause card re-sorting / auto-collapse on the page behind, like any other overlay.
  useRegisterPageCover(open, { closeSettleMs: EXIT_MS + 40 });
  useBackStack({ enabled: open, kind: 'popover', onBack: onClose });

  // Position the lifted snapshot and the bubble before paint (no flash, no extra renders).
  useLayoutEffect(() => {
    const host = hostRef.current;
    const menuEl = menuRef.current;
    if (!shown || !host || !menuEl) return;

    const rect = shown.anchor.getBoundingClientRect();
    host.style.top = `${rect.top}px`;
    host.style.left = `${rect.left}px`;
    host.style.width = `${rect.width}px`;

    const clone = shown.anchor.cloneNode(true) as HTMLElement;
    clone.removeAttribute('data-lifted');
    clone.setAttribute('aria-hidden', 'true');
    clone.setAttribute('inert', '');
    clone.style.width = '100%';
    clone.style.margin = '0';
    clone.style.pointerEvents = 'none';
    host.replaceChildren(clone);

    const placement = computeContextMenuPlacement({
      anchor: { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      menu: { width: menuEl.offsetWidth, height: menuEl.offsetHeight },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    });
    menuEl.style.top = `${placement.top}px`;
    menuEl.style.left = `${placement.left}px`;
    menuEl.style.setProperty('--ctx-origin-x', `${placement.originX}px`);
    menuEl.style.setProperty('--ctx-origin-y', placement.originY === 'top' ? '0%' : '100%');
    menuEl.focus({ preventScroll: true });
  }, [shown]);

  // Hide the real card while its snapshot is lifted, and freeze page scrolling.
  useEffect(() => {
    if (!shown) return;
    const anchor = shown.anchor;
    anchor.dataset.lifted = 'true';

    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    const blockWheel = (e: WheelEvent) => e.preventDefault();
    window.addEventListener('wheel', blockWheel, { passive: false });
    window.addEventListener('resize', onClose);

    return () => {
      delete anchor.dataset.lifted;
      root.style.overflow = previousOverflow;
      window.removeEventListener('wheel', blockWheel);
      window.removeEventListener('resize', onClose);
    };
    // onClose identity is intentionally not a dependency: re-running would flash the lift.
  }, [shown]);

  if (!shown || typeof document === 'undefined') return null;

  const habit = shown.habit;
  const items: MenuItem[] = [
    { key: 'reminders', icon: Bell, label: t('remindersSectionTitle'), run: onOpenReminders },
    { key: 'edit', icon: Pencil, label: t('editShort'), run: onEdit },
    { key: 'archive', icon: Archive, label: t('archiveAction'), run: onArchive },
    { key: 'delete', icon: Trash2, label: t('delete'), destructive: true, run: onDelete },
  ];

  const state = closing ? 'closed' : 'open';

  const handleMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const buttons = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    );
    if (buttons.length === 0) return;
    e.preventDefault();
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      e.key === 'ArrowDown'
        ? (index + 1) % buttons.length
        : (index - 1 + buttons.length) % buttons.length;
    buttons[next]?.focus();
  };

  return createPortal(
    <div className="fixed inset-0 z-[100]" data-habit-context-menu>
      <div
        aria-hidden="true"
        data-state={state}
        className="habit-ctx-scrim absolute inset-0 bg-[var(--backdrop-scrim)] backdrop-blur-xs touch-none overscroll-contain"
        onClick={() => {
          if (Date.now() - openedAtRef.current < SCRIM_IGNORE_MS) return;
          onClose();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          if (Date.now() - openedAtRef.current < SCRIM_IGNORE_MS) return;
          onClose();
        }}
      />

      <div
        ref={hostRef}
        aria-hidden="true"
        data-state={state}
        className="habit-lift pointer-events-none fixed rounded-2xl"
      />

      <div
        ref={menuRef}
        role="menu"
        tabIndex={-1}
        aria-label={displayHabitName(habit.name, lang)}
        data-state={state}
        onKeyDown={handleMenuKeyDown}
        className="menu-popover-animated habit-ctx-menu fixed w-fit min-w-[176px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--popover)] p-1 text-[var(--text-primary)] shadow-[0_12px_32px_rgba(0,0,0,0.28)] outline-none"
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                item.run(habit);
              }}
              className={cn(
                'menu-stagger-item flex min-h-[44px] w-full cursor-pointer items-center gap-2 rounded-xl px-3 text-left text-[14px] font-medium transition-colors focus-visible:bg-[var(--bg-surface-2)] focus-visible:outline-none',
                item.destructive
                  ? 'text-[var(--destructive)] hover:bg-[var(--destructive)]/10 focus-visible:bg-[var(--destructive)]/10'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]',
              )}
            >
              <Icon
                className={cn(
                  'h-4 w-4 shrink-0',
                  item.destructive ? '' : 'text-[var(--text-secondary)]',
                )}
                strokeWidth={1.75}
              />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>,
    document.body,
  );
}
