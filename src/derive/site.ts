/** Buildings as they stand on the site, seen from above [SITE-01, SITE-03]. */

import type { Building, BuildingId, Level, SiteFeature, Variant } from "../model/types.ts";
import { levelGraph } from "./levelGraph.ts";
import { toSite } from "./section.ts";
import type { P2 } from "./wallGraph.ts";

/** The least and the greatest, in X and then in Y. */
export type Box = readonly [x0: number, y0: number, x1: number, y1: number];

export function boxOf(points: readonly P2[]): Box | undefined {
  if (!points.length) return undefined;
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export const boxCorners = ([x0, y0, x1, y1]: Box): [P2, P2, P2, P2] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

/** What an empty building takes up until it has walls. */
const EMPTY: P2[] = [
  [0, 0],
  [240, 0],
  [240, 240],
  [0, 240],
];

const known = new WeakMap<Building, P2[][]>();

/** What a building covers, in its own coordinates: its first floor, or the first one with walls. */
export function outlinesOf(b: Building): P2[][] {
  const hit = known.get(b);
  if (hit) return hit;
  const levels = [b.firstFloor, ...b.levelOrder].map((id) => b.levels[id] as Level);
  const out = levels.map((l) => levelGraph(l).outlines).find((o) => o.length) ?? [];
  known.set(b, out);
  return out;
}

export const hasWalls = (b: Building) => outlinesOf(b).length > 0;

/** The rectangle around a building, square to it; where its ground is given [SITE-08]. */
export const buildingBox = (b: Building): Box | undefined => boxOf(outlinesOf(b).flat());

/** The point a building is turned about, in its own coordinates. */
export function middleOf(b: Building): P2 {
  const [x0, y0, x1, y1] = boxOf(hasWalls(b) ? outlinesOf(b).flat() : EMPTY) as Box;
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

/** Its outlines on the site. An empty building is a square, to see where it will be. */
export const siteOutlines = (b: Building): P2[][] =>
  (hasWalls(b) ? outlinesOf(b) : [EMPTY]).map((o) => o.map((p) => toSite(b.place, p)));

export function featurePoints(f: SiteFeature): P2[] {
  if (f.type !== "plant") {
    const points = f.points.map((p): P2 => [p.x, p.y]);
    if (f.type !== "strip") return points;
    const h = f.width / 2;
    return points.flatMap(([x, y]): P2[] => [
      [x - h, y - h],
      [x + h, y + h],
    ]);
  }
  const h = f.width / 2;
  return [
    [f.x - h, f.y - h],
    [f.x + h, f.y + h],
  ];
}

/** Everything on the site, to fit it in a view. */
export const siteBox = (v: Variant): Box | undefined =>
  boxOf([
    ...Object.values(v.buildings).flatMap((b) => siteOutlines(b).flat()),
    ...Object.values(v.site.features).flatMap(featurePoints),
  ]);

/** Where the nearest points of two outlines are. */
export function gapBetween(a: readonly P2[], b: readonly P2[]): [P2, P2] | undefined {
  let best: [P2, P2] | undefined;
  let least = Number.POSITIVE_INFINITY;
  const look = (from: readonly P2[], to: readonly P2[], turned: boolean) => {
    for (const p of from)
      for (const [i, c] of to.entries()) {
        const d = to[(i + 1) % to.length] as P2;
        const [dx, dy] = [d[0] - c[0], d[1] - c[1]];
        const l = dx * dx + dy * dy;
        const t = l ? Math.min(1, Math.max(0, ((p[0] - c[0]) * dx + (p[1] - c[1]) * dy) / l)) : 0;
        const q: P2 = [c[0] + dx * t, c[1] + dy * t];
        const g = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (g < least - 1e-6) {
          least = g;
          best = turned ? [q, p] : [p, q];
        }
      }
  };
  look(a, b, false);
  look(b, a, true);
  return best;
}

/** Each building's nearest gap to this one, shortest first. */
export const gapsFrom = (v: Variant, id: BuildingId): { to: BuildingId; gap: [P2, P2] }[] => {
  const own = v.buildings[id];
  if (!own) return [];
  const mine = siteOutlines(own);
  return v.buildingOrder
    .flatMap((to) => {
      const b = v.buildings[to];
      if (to === id || !b) return [];
      const gaps = mine.flatMap((m) =>
        siteOutlines(b).flatMap((o) => {
          const gap = gapBetween(m, o);
          return gap ? [gap] : [];
        }),
      );
      const size = ([p, q]: [P2, P2]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
      const [gap] = gaps.sort((p, q) => size(p) - size(q));
      return gap ? [{ to, gap, size: size(gap) }] : [];
    })
    .sort((p, q) => p.size - q.size)
    .map(({ to, gap }) => ({ to, gap }));
};
