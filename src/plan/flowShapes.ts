/** Ways and traffic as drawn on one level of a building [FLOW-02, FLOW-04]. */

import { fromSite } from "../derive/section.ts";
import { stairPlan } from "../derive/stairs.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Sheet, WalkGrid } from "../flow/grid.ts";
import type { Route, Spot } from "../flow/route.ts";
import { BUSY, type Traffic } from "../flow/traffic.ts";
import type { BuildingId, LevelId, Variant } from "../model/types.ts";
import { pathData } from "./primitives.ts";

export interface FlowPlace {
  variant: Variant;
  building: BuildingId;
  level: LevelId;
}

/** Stairs are on both of their levels, and the ground is on the first floors. */
function shows({ variant, building, level }: FlowPlace, s: Sheet | undefined): boolean {
  const b = variant.buildings[building];
  if (!b || !s) return false;
  if (s.kind === "outside") return level === b.firstFloor;
  if (s.building !== building) return false;
  return s.level === level || (!!s.stair && stairPlan(b, s.stair)?.to === level);
}

const placed = (at: FlowPlace, p: Spot): P2 =>
  fromSite((at.variant.buildings[at.building] as Variant["buildings"][string]).place, [p.x, p.y]);

export function routePath(at: FlowPlace, g: WalkGrid, route: Route): string {
  let out = "";
  let line: P2[] = [];
  const end = () => {
    if (line.length > 1) out += pathData(line.map(([x, y], i) => [i ? "L" : "M", x, y] as const));
    line = [];
  };
  for (const p of route.points) {
    if (shows(at, g.sheets[p.sheet])) line.push(placed(at, p));
    else end();
  }
  end();
  return out;
}

/** A spot in the plan, if it's on this level. */
export const spotOn = (at: FlowPlace, g: WalkGrid, p: Spot | undefined): P2 | undefined =>
  p && shows(at, g.sheets[p.sheet]) ? placed(at, p) : undefined;

/** One path for each band, from the quiet to the busy. */
export function trafficPaths(at: FlowPlace, g: WalkGrid, traffic: Traffic): string[] {
  const place = at.variant.buildings[at.building]?.place;
  const out = BUSY.map(() => "");
  if (!place) return out;
  for (const [n, bands] of traffic) {
    const s = g.sheets[n];
    if (!s || !shows(at, s)) continue;
    for (const { busy, loops } of bands)
      for (const loop of loops)
        out[busy] += pathData([
          ...loop.map((p, i) => {
            const [x, y] = s.kind === "outside" ? fromSite(place, p) : p;
            return [i ? "L" : "M", x, y] as const;
          }),
          ["Z"],
        ]);
  }
  return out;
}
