/**
 * Shared timing constants for card reordering, group auto-collapse, and sheet settle delays.
 * Keep all card-motion & auto-collapse delays centralized here instead of scattering numeric literals.
 */

/** Delay after a habit completion change (while page is uncovered) before reordering cards. */
export const SORT_DELAY_MS = 1500;

/** Delay after the last card slide finishes (while page is uncovered) before auto-collapsing a completed group. */
export const AUTO_COLLAPSE_DELAY_MS = 1500;

/** Duration of the FLIP transform slide animation when cards reorder within a group. */
export const FLIP_SLIDE_DURATION_MS = 280;

/** Stagger interval (ms) between cards when collapsing a group (bottom-to-top, capped by GROUP_STAGGER_MAX_CARDS). */
export const GROUP_COLLAPSE_STAGGER_MS = 35;

/** Stagger interval (ms) between cards when expanding a group (top-to-bottom, capped by GROUP_STAGGER_MAX_CARDS). */
export const GROUP_EXPAND_STAGGER_MS = 45;

/** Maximum number of cards that receive distinct staggered delays; remaining cards share the 4th card's delay. */
export const GROUP_STAGGER_MAX_CARDS = 4;

/** Transform & opacity transition duration (ms) per card during group collapse/expand. */
export const GROUP_COLLAPSE_DURATION_MS = 320;

/** Height (grid-template-rows) & chevron rotation duration (ms) during group collapse/expand. */
export const GROUP_HEIGHT_DURATION_MS = 300;

/** Delay (ms) before starting height collapse so bottom cards visually stack upward first (~370ms total). */
export const GROUP_COLLAPSE_HEIGHT_DELAY_MS = 70;

/** Shared material-style ease curve for FLIP slides and group collapse/expand transitions. */
export const GROUP_MOTION_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';

/**
 * Duration of Vaul Drawer's close animation/transition (see `vaul/style.css` & `TRANSITIONS.DURATION = 0.5`).
 * Page cover waits for this settle duration after `open` flips to `false` so slides only start once the overlay is fully gone.
 */
export const SHEET_CLOSE_SETTLE_MS = 500;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}
