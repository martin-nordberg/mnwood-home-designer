// Copied from Emmenwood Designer, src/render/layout.ts at 9e81b76, and changed.
/** Viewport layouts: which views a layout shows and where. */

import type { ViewKind } from "./views.ts";

export type Layout = "single" | "side" | "quad";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A new window starts with one large plan. Quad has the plan above the front view. */
export const LAYOUT_VIEWS: Record<Layout, ViewKind[]> = {
  single: ["plan"],
  side: ["plan", "iso"],
  quad: ["plan", "iso", "front", "right"],
};

export const VIEWPORT_GAP = 2;

/** Viewport rectangles in CSS pixels for a canvas of `width` × `height`. */
export function layoutRects(
  layout: Layout,
  width: number,
  height: number,
  gap = VIEWPORT_GAP,
): Rect[] {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  if (layout === "single") return [{ x: 0, y: 0, width: w, height: h }];
  const cw = Math.floor((w - gap) / 2);
  if (layout === "side")
    return [
      { x: 0, y: 0, width: cw, height: h },
      { x: w - cw, y: 0, width: cw, height: h },
    ];
  const ch = Math.floor((h - gap) / 2);
  return [0, 1, 2, 3].map((i) => ({
    x: i % 2 ? w - cw : 0,
    y: i >= 2 ? h - ch : 0,
    width: cw,
    height: ch,
  }));
}
