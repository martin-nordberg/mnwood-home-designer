/** Where a route squeezes through less than 3′ (design §11) [FLOW-02]. */

import { fromSite } from "../derive/section.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import { cellAt, type WalkGrid } from "./grid.ts";
import type { Route, Spot } from "./route.ts";

export interface TightSpot extends Spot {
  /** Inches, to within a cell of the grid. */
  width: number;
}

/** A 3′ hall is twelve cells, and passes. */
const LEAST = 34.5;
const EVERY = 3;
/** Nobody minds a wall where they stop, or the sides of a door. */
const END = 20;
const DOOR = 14;
const AROUND: readonly P2[] = [0, 45, 90, 135, 180, 225, 270, 315].flatMap((d): P2[] => {
  const a = (d * Math.PI) / 180;
  return [DOOR, DOOR / 2].map((r) => [Math.cos(a) * r, Math.sin(a) * r]);
});

export function tightSpots(g: WalkGrid, { points }: Route): TightSpot[] {
  const out: TightSpot[] = [];
  const [first, last] = [points[0], points.at(-1)];
  let worst: TightSpot | undefined;
  const close = () => {
    if (worst) out.push(worst);
    worst = undefined;
  };
  for (const [n, a] of points.entries()) {
    const b = points[n + 1];
    const s = g.sheets[a.sheet];
    if (!b || !s || b.sheet !== a.sheet || s.kind !== "level") {
      close();
      continue;
    }
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    if (!long) continue;
    const u: P2 = [(b.x - a.x) / long, (b.y - a.y) / long];
    const open = (p: P2) => {
      const i = cellAt(s, p);
      return i >= 0 && !Number.isNaN(s.floor[i]);
    };
    const reach = (p: P2, x: number, y: number) => {
      let d = 0;
      while (d <= LEAST && open([p[0] + x * d, p[1] + y * d])) d += 1;
      return d;
    };
    for (let d = 0; d <= long; d += EVERY) {
      const p: P2 = [a.x + u[0] * d, a.y + u[1] * d];
      const ends = [first, last].some((e) => e && Math.hypot(e.x - p[0], e.y - p[1]) < END);
      const byDoor = s.doors.some((o) =>
        AROUND.some(([x, y]) => inPolygon(fromSite(s.place, [p[0] + x, p[1] + y]), o.outline)),
      );
      const width = ends || byDoor ? LEAST : reach(p, -u[1], u[0]) + reach(p, u[1], -u[0]) - 1;
      if (width >= LEAST) close();
      else if (!worst || width < worst.width) worst = { sheet: a.sheet, x: p[0], y: p[1], width };
    }
  }
  close();
  return out;
}
