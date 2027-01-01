/** Where the ground is on a site, and what buildings need to stand on it [SITE-08]. */

import { type Land, type LandPart, landHeight } from "../geometry/land.ts";
import { floorHeights } from "../model/levels.ts";
import {
  type Building,
  type BuildingId,
  GROUND_SIDES,
  type GroundSide,
  type LevelId,
  type Variant,
} from "../model/types.ts";
import { levelGraph } from "./levelGraph.ts";
import { toSite } from "./section.ts";
import { type Box, boxOf, buildingBox, outlinesOf } from "./site.ts";
import type { P2 } from "./wallGraph.ts";

/** The base: as it's set, or where the first building's lowest outdoor steps end, or its slab. */
export function groundOf(v: Variant): number {
  if (v.site.ground !== undefined) return v.site.ground;
  const b = v.buildings[v.buildingOrder[0] as BuildingId];
  if (!b) return 0;
  const drops = Object.values(b.stairs).flatMap((s) =>
    s.drop === undefined ? [] : [s.drop - (floorHeights(b).get(s.from) ?? 0)],
  );
  const slab = b.levels[b.firstFloor]?.floorThickness ?? 0;
  return b.place.floorZ - (drops.length ? Math.max(...drops) : slab);
}

/** What each side starts and ends at. Sides that slope go evenly from one level one to the next. */
export function sideHeights(
  ground: NonNullable<Building["ground"]>,
  [x0, y0, x1, y1]: Box,
): [number, number][] {
  const given = GROUND_SIDES.map((s) => ground[s]);
  const length = [x1 - x0, y1 - y0, x1 - x0, y1 - y0];
  const level = given.flatMap((g, i) => (g === "slope" ? [] : [i]));
  if (!level.length) return given.map(() => [0, 0]);
  return given.map((g, i) => {
    if (g !== "slope") return [g, g];
    const near = (way: 1 | -1) => {
      let between = 0;
      for (let k = 1; k <= 4; k++) {
        const j = (i + way * k + 8) % 4;
        const found = given[j] as number | "slope";
        if (found !== "slope") return { height: found, between };
        between += length[j] as number;
      }
      return { height: 0, between };
    };
    const [before, after] = [near(-1), near(1)];
    const own = length[i] as number;
    const all = before.between + own + after.between;
    const at = (d: number) => before.height + ((after.height - before.height) * d) / all;
    return [at(before.between), at(before.between + own)];
  });
}

const lands = new WeakMap<Variant, Land>();

export function landOf(v: Variant): Land {
  const hit = lands.get(v);
  if (hit) return hit;
  const list = Object.values(v.buildings);
  const sloped = list.some((b) => b.ground && Object.values(b.ground).some((g) => g !== 0));
  const parts = list.flatMap((b): LandPart[] => {
    const box = sloped ? buildingBox(b) : undefined;
    if (!box) return [];
    const { x, y, angle } = b.place;
    const level = { front: 0, right: 0, back: 0, left: 0 };
    return [{ x, y, angle, box, sides: sideHeights(b.ground ?? level, box) }];
  });
  const land = { base: groundOf(v), parts };
  lands.set(v, land);
  return land;
}

/** The ground's height at a place on the site. */
export const groundAt = (v: Variant, [x, y]: P2): number => landHeight(landOf(v), x, y);

/** The same in a building's coordinates, over its zero. */
export const groundBy = (v: Variant, b: Building, p: P2): number =>
  groundAt(v, toSite(b.place, p)) - b.place.floorZ;

/** The lowest and the highest ground along an outline on the site. */
export function groundAlong(v: Variant, outline: readonly P2[]): [number, number] {
  const all = outline.flatMap((a, i) => {
    const b = outline[(i + 1) % outline.length] as P2;
    const n = landOf(v).parts.length ? Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 48) : 1;
    return Array.from({ length: Math.max(1, n) }, (_, k) =>
      groundAt(v, [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]),
    );
  });
  return [Math.min(...all), Math.max(...all)];
}

/** Outlines in the site of what goes down into the ground: basements, and slabs lower than it. */
export function sunken(v: Variant): P2[][] {
  return Object.values(v.buildings).flatMap((b) => {
    const id = b.levelOrder[0] as LevelId;
    const level = b.levels[id];
    if (!level) return [];
    const foot = b.place.floorZ + (floorHeights(b).get(id) ?? 0) - level.floorThickness;
    return levelGraph(level)
      .outlines.map((o) => o.map((p) => toSite(b.place, p)))
      .filter((o) => foot < groundAlong(v, o)[1] - 0.5);
  });
}

/** The edge of the ground under one side of a building: along its right, and over its zero. */
export function groundLine(v: Variant, b: Building, side: GroundSide): P2[] {
  const box = boxOf(outlinesOf(b).flat());
  if (!box) return [];
  const [x0, y0, x1, y1] = box;
  const far = 240;
  const at: Record<GroundSide, { along: P2; point: (t: number) => P2 }> = {
    front: { along: [x0, x1], point: (t) => [t, y0] },
    back: { along: [-x1, -x0], point: (t) => [-t, y1] },
    right: { along: [y0, y1], point: (t) => [x1, t] },
    left: { along: [-y1, -y0], point: (t) => [x0, -t] },
  };
  const { along, point } = at[side];
  const [from, to] = [along[0] - far, along[1] + far];
  const n = landOf(v).parts.length ? Math.ceil((to - from) / 12) : 1;
  return Array.from({ length: n + 1 }, (_, i): P2 => {
    const t = from + ((to - from) * i) / n;
    return [t, groundBy(v, b, point(t))];
  });
}
