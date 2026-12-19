export interface PlacementRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ContextMenuPlacementInput {
  /** Bounding rect of the lifted card, in viewport coordinates. */
  anchor: PlacementRect;
  menu: { width: number; height: number };
  viewport: { width: number; height: number };
  /** Space between the card and the menu. */
  gap?: number;
  /** Minimum distance from the viewport edges. */
  margin?: number;
}

export interface ContextMenuPlacement {
  top: number;
  left: number;
  side: 'below' | 'above';
  /** Horizontal transform origin inside the menu, in px (points at the card's right edge). */
  originX: number;
  originY: 'top' | 'bottom';
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * Places a context menu next to a lifted card: below it when there is room, otherwise above it,
 * otherwise on whichever side has more space (overlapping the card). The menu is right-aligned
 * with the card and always kept inside the viewport.
 */
export function computeContextMenuPlacement(input: ContextMenuPlacementInput): ContextMenuPlacement {
  const { anchor, menu, viewport } = input;
  const gap = input.gap ?? 8;
  const margin = input.margin ?? 12;

  const anchorBottom = anchor.top + anchor.height;
  const anchorRight = anchor.left + anchor.width;
  const spaceBelow = viewport.height - margin - (anchorBottom + gap);
  const spaceAbove = anchor.top - gap - margin;

  let side: 'below' | 'above';
  if (spaceBelow >= menu.height) side = 'below';
  else if (spaceAbove >= menu.height) side = 'above';
  else side = spaceBelow >= spaceAbove ? 'below' : 'above';

  const rawTop = side === 'below' ? anchorBottom + gap : anchor.top - gap - menu.height;
  const top = clamp(rawTop, margin, viewport.height - margin - menu.height);
  const left = clamp(anchorRight - menu.width, margin, viewport.width - margin - menu.width);
  const originX = clamp(anchorRight - left - 20, 0, menu.width);

  return { top, left, side, originX, originY: side === 'below' ? 'top' : 'bottom' };
}
