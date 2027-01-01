// Copied from Emmenwood Designer, src/ui/tooltipPlace.ts at 3a72f45, and changed.
/** Where a tooltip goes on screen [UI-07]. Pure, so it can be tested. */

/** Gap to the element or the pointer, and to the window's edges (CSS px). */
const GAP = 6;
const EDGE = 4;
/** An element bigger than this has its tooltip at the pointer, not at its middle or edge. */
const BIG_WIDTH = 240;
const BIG_HEIGHT = 80;
/** Clear of the mouse cursor, which hangs below the pointer's position. */
const CURSOR = 18;

/** Where a tooltip of this size goes: below what it's for, or above when there's no room. */
export function placeTip(
  target: { left: number; top: number; width: number; height: number },
  pointer: { x: number; y: number },
  tip: { width: number; height: number },
  win: { width: number; height: number },
): { left: number; top: number } {
  const middle = target.width > BIG_WIDTH ? pointer.x : target.left + target.width / 2;
  const tall = target.height > BIG_HEIGHT;
  const below = tall ? pointer.y + CURSOR : target.top + target.height + GAP;
  const above = (tall ? pointer.y : target.top) - GAP - tip.height;
  const clamp = (v: number, max: number) => Math.max(EDGE, Math.min(v, max - EDGE));
  return {
    left: clamp(middle - tip.width / 2, win.width - tip.width),
    top: below + tip.height + EDGE <= win.height ? below : clamp(above, win.height - tip.height),
  };
}
