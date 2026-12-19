import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeContextMenuPlacement } from './contextMenuPlacement';

const viewport = { width: 390, height: 800 };
const menu = { width: 190, height: 168 };

describe('computeContextMenuPlacement', () => {
  it('places the menu below the card, right-aligned, when there is room', () => {
    const p = computeContextMenuPlacement({
      anchor: { top: 200, left: 16, width: 358, height: 96 },
      menu,
      viewport,
    });
    assert.equal(p.side, 'below');
    assert.equal(p.top, 200 + 96 + 8);
    assert.equal(p.left, 16 + 358 - 190);
    assert.equal(p.originY, 'top');
  });

  it('flips above the card when it is near the bottom of the screen', () => {
    const p = computeContextMenuPlacement({
      anchor: { top: 640, left: 16, width: 358, height: 96 },
      menu,
      viewport,
    });
    assert.equal(p.side, 'above');
    assert.equal(p.top, 640 - 8 - 168);
    assert.equal(p.originY, 'bottom');
  });

  it('keeps the menu inside the viewport horizontally', () => {
    const narrow = computeContextMenuPlacement({
      anchor: { top: 100, left: 0, width: 120, height: 80 },
      menu,
      viewport,
    });
    assert.equal(narrow.left, 12);

    const wide = computeContextMenuPlacement({
      anchor: { top: 100, left: 300, width: 200, height: 80 },
      menu,
      viewport,
    });
    assert.equal(wide.left, 390 - 12 - 190);
  });

  it('uses the larger side and stays on screen when neither side fits', () => {
    const p = computeContextMenuPlacement({
      anchor: { top: 90, left: 16, width: 358, height: 640 },
      menu,
      viewport,
    });
    assert.equal(p.side, 'above');
    assert.ok(p.top >= 12);
    assert.ok(p.top + menu.height <= viewport.height - 12);
  });

  it('keeps the transform origin inside the menu', () => {
    const p = computeContextMenuPlacement({
      anchor: { top: 200, left: 16, width: 358, height: 96 },
      menu,
      viewport,
    });
    assert.ok(p.originX >= 0 && p.originX <= menu.width);
  });
});
