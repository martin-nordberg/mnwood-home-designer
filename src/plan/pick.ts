/**
 * What's under the pointer in the plan, worked out from the model (design §10.2) [INPUT-02]. The
 * tolerance makes thin things easy to hit with a pen.
 */

import { inArea, levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { openingOutline } from "../derive/openings.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import type { Level, OpeningId, RoomId, WallId } from "../model/types.ts";
import { pathData, polygonOps } from "./primitives.ts";

export type PlanItem =
  { kind: "opening"; id: OpeningId } | { kind: "wall"; id: WallId } | { kind: "room"; id: RoomId };

/** From a point to a line between two others. */
export function distanceTo(p: P2, a: P2, b: P2): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = dx * dx + dy * dy;
  const t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

export const edgeDistance = (p: P2, poly: readonly P2[]) =>
  poly.reduce(
    (m, a, i) => Math.min(m, distanceTo(p, a, poly[(i + 1) % poly.length] as P2)),
    Number.POSITIVE_INFINITY,
  );

/** The nearest wall within the tolerance. Being inside one counts as no distance. */
export function wallAt(level: Level, p: P2, tolerance: number): WallId | undefined {
  let best: WallId | undefined;
  let least = tolerance;
  for (const s of levelGraph(level).segments) {
    const d = s.polygon.length
      ? inPolygon(p, s.polygon)
        ? 0
        : edgeDistance(p, s.polygon)
      : distanceTo(p, s.from, s.to);
    if (d < least || (d === 0 && best === undefined)) {
      least = d;
      best = s.wall;
    }
  }
  return best;
}

/** The nearest door or window within the tolerance. */
export function openingAt(level: Level, p: P2, tolerance: number): OpeningId | undefined {
  let best: OpeningId | undefined;
  let least = tolerance;
  for (const [id, o] of Object.entries(level.openings)) {
    const hole = openingOutline(level, o);
    if (!hole.length) continue;
    const d = inPolygon(p, hole) ? 0 : edgeDistance(p, hole);
    if (d < least || (d === 0 && best === undefined)) {
      least = d;
      best = id;
    }
  }
  return best;
}

export function roomAt(level: Level, p: P2): RoomId | undefined {
  for (const [id, area] of roomAreas(level)) if (inArea(p, area)) return id;
  return undefined;
}

export function pickPlan(level: Level, p: P2, tolerance: number): PlanItem | undefined {
  const opening = openingAt(level, p, tolerance);
  if (opening) return { kind: "opening", id: opening };
  const wall = wallAt(level, p, tolerance);
  if (wall) return { kind: "wall", id: wall };
  const room = roomAt(level, p);
  return room === undefined ? undefined : { kind: "room", id: room };
}

/** An item's outline, to highlight it. */
export function itemPath(level: Level, item: PlanItem): string {
  if (item.kind === "room") {
    const area = roomAreas(level).get(item.id);
    return area ? pathData([area.polygon, ...area.holes].flatMap(polygonOps)) : "";
  }
  if (item.kind === "opening") {
    const o = level.openings[item.id];
    return o ? pathData(polygonOps(openingOutline(level, o))) : "";
  }
  return pathData(
    levelGraph(level)
      .segments.filter((s) => s.wall === item.id)
      .flatMap((s) => polygonOps(s.polygon.length ? s.polygon : [s.from, s.to])),
  );
}
