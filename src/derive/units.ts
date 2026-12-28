/**
 * Simple doors and windows as solids (design §9.1) [OPEN-01]: a frame with its trim, and what
 * fills it. X runs along the wall from the opening's middle, Y is across from the wall's middle,
 * and Z is up from the sill.
 */

import { isWindow } from "../data/openings.ts";
import type { Vec3 } from "../geometry/kernel/interface.ts";
import type { Prism, SolidSpec } from "../geometry/solids.ts";
import type { OpeningType } from "../model/types.ts";

/** Surfaces of a unit, in order. */
export const UNIT_SLOTS = { trim: 0, fill: 1 } as const;
const { trim, fill } = UNIT_SLOTS;

const FRAME = 1.5;
const CASING = 3.25;
const PROUD = 0.75;
const SASH = 2;

type Span = [number, number];
const box = ([x0, x1]: Span, [y0, y1]: Span, z: Span, slot: number): Prism => ({
  outline: [
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
  ],
  z,
  slot,
});

/** `glass` is drawn see-through, so it's a piece of its own. */
export function unitSpec(
  type: OpeningType,
  width: number,
  height: number,
  thickness: number,
): { solid: SolidSpec; glass?: SolidSpec } {
  const [w, t] = [width / 2, thickness / 2];
  const window = isWindow(type);
  const solid: Prism[] = [];
  const glass: Prism[] = [];
  const loops: Vec3[][] = [];
  /** A rectangle's lines, on both sides at this distance from the middle. */
  const line = ([x0, x1]: Span, [z0, z1]: Span, y: number, both = true) => {
    for (const k of both ? [1, -1] : [1])
      loops.push([
        [x0, y * k, z0],
        [x1, y * k, z0],
        [x1, y * k, z1],
        [x0, y * k, z1],
      ]);
  };
  const f = Math.min(FRAME, width / 8);
  // The frame lines the hole, a hair inside it so that the two don't flicker.
  const e = 0.02;
  solid.push(
    box([-w + e, -w + f], [-t, t], [0, height - e], trim),
    box([w - f, w - e], [-t, t], [0, height - e], trim),
    box([-w + f, w - f], [-t, t], [height - f, height - e], trim),
  );
  if (window) solid.push(box([-w + f, w - f], [-t, t], [e, f], trim));
  for (const side of [-1, 1]) {
    const y: Span = side > 0 ? [t, t + PROUD] : [-t - PROUD, -t];
    const low = window ? -CASING : 0;
    solid.push(
      box([-w - CASING, -w], y, [low, height + CASING], trim),
      box([w, w + CASING], y, [low, height + CASING], trim),
      box([-w, w], y, [height, height + CASING], trim),
    );
    if (window) solid.push(box([-w, w], y, [-CASING, 0], trim));
  }
  // The trim's outline and the hole's. Every edge of every part would be a tangle of lines.
  line([-w - CASING, w + CASING], [window ? -CASING : 0, height + CASING], t + PROUD);
  line([-w, w], [0, height], t + PROUD);
  const inner: Span = [-w + f, w - f];
  const top = height - f;
  const sash = (x: Span, z: Span, y: number) => {
    const yy: Span = [y - 0.75, y + 0.75];
    solid.push(
      box([x[0], x[0] + SASH], yy, z, fill),
      box([x[1] - SASH, x[1]], yy, z, fill),
      box([x[0] + SASH, x[1] - SASH], yy, [z[0], z[0] + SASH], fill),
      box([x[0] + SASH, x[1] - SASH], yy, [z[1] - SASH, z[1]], fill),
    );
    for (const face of [y + 0.75, y - 0.75])
      line([x[0] + SASH, x[1] - SASH], [z[0] + SASH, z[1] - SASH], face, false);
    glass.push(box([x[0] + SASH, x[1] - SASH], [y - 0.1, y + 0.1], [z[0] + SASH, z[1] - SASH], 0));
  };
  /** Side by side, with a crack between them. */
  const leaves = (n: number, thick: number) => {
    const each = (inner[1] - inner[0]) / n;
    for (let i = 0; i < n; i++) {
      const x: Span = [inner[0] + each * i + 0.125, inner[0] + each * (i + 1) - 0.125];
      const z: Span = [0.5, top - 0.125];
      solid.push(box(x, [-thick / 2, thick / 2], z, fill));
      line(x, z, thick / 2);
    }
  };
  const middle = (inner[0] + inner[1]) / 2;
  switch (type) {
    case "hinged":
    case "pocket":
      leaves(1, 1.5);
      break;
    case "double":
      leaves(2, 1.5);
      break;
    case "bifold":
      leaves(width > 36 ? 4 : 2, 1.25);
      break;
    case "garage": {
      const each = (top - 0.5) / 4;
      for (let i = 0; i < 4; i++) {
        line(inner, [0.5 + each * i, 0.5 + each * (i + 1)], 1);
        solid.push(
          box(inner, [-1, 1], [0.5 + each * i + 0.2, 0.5 + each * (i + 1) - 0.2], fill),
          box(inner, [-0.7, 0.7], [0.5 + each * (i + 1) - 0.2, 0.5 + each * (i + 1) + 0.2], fill),
        );
      }
      break;
    }
    case "slidingGlass":
    case "slider": {
      const low = type === "slider" ? f : 0.5;
      sash([inner[0], middle + SASH / 2], [low, top], 0.8);
      sash([middle - SASH / 2, inner[1]], [low, top], -0.8);
      break;
    }
    case "doubleHung": {
      const half = (f + top) / 2;
      sash(inner, [half - SASH / 2, top], 0.8);
      sash(inner, [f, half + SASH / 2], -0.8);
      break;
    }
    case "casement":
      // A wide one has two sashes.
      if (width > 36) {
        sash([inner[0], middle], [f, top], 0);
        sash([middle, inner[1]], [f, top], 0);
      } else sash(inner, [f, top], 0);
      break;
    case "fixed":
      sash(inner, [f, top], 0);
      break;
    case "cased":
      break;
  }
  return { solid: { prisms: solid, loops }, ...(glass.length ? { glass: { prisms: glass } } : {}) };
}
