/**
 * What's under the pointer in the plan, worked out from the model (design §10.2) [INPUT-02]. The
 * tolerance makes thin things easy to hit with a pen.
 */

import type { Dim } from "../derive/dimensions.ts";
import { inArea, levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { openingOutline } from "../derive/openings.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import type { Level, OpeningId, RoomId, WallId } from "../model/types.ts";
import { dimMiddle, labelBox, labelKey, roomLabel } from "./labels.ts";
import { pathData, polygonOps } from "./primitives.ts";

export type PlanItem =
  | { kind: "opening"; id: OpeningId }
  | { kind: "wall"; id: WallId }
  | { kind: "room"; id: RoomId }
  | { kind: "dim"; id: string };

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

export interface PickOptions {
  /** The dimensions that show. */
  dims?: readonly Dim[];
}

export function pickPlan(
  level: Level,
  p: P2,
  tolerance: number,
  { dims = [] }: PickOptions = {},
): PlanItem | undefined {
  const dim = dims.find((d) => {
    // The text stands above the line, or left of an upright one.
    const [x, y] = dimMiddle(d);
    const up = d.side === "left" || d.side === "right";
    const text: P2 = up ? [x - tolerance * 2, y] : [x, y + tolerance * 2];
    return (
      distanceTo(p, d.a, d.b) < tolerance ||
      (Math.abs(p[0] - text[0]) < tolerance * (up ? 2 : 6) &&
        Math.abs(p[1] - text[1]) < tolerance * (up ? 6 : 2))
    );
  });
  if (dim) return { kind: "dim", id: dim.key };
  const opening = openingAt(level, p, tolerance);
  if (opening) return { kind: "opening", id: opening };
  const wall = wallAt(level, p, tolerance);
  if (wall) return { kind: "wall", id: wall };
  const room = roomAt(level, p);
  return room === undefined ? undefined : { kind: "room", id: room };
}

/** An item's outline, to highlight it. */
export function itemPath(level: Level, item: PlanItem, dims: readonly Dim[] = []): string {
  if (item.kind === "dim") {
    const d = dims.find((x) => x.key === item.id);
    return d
      ? pathData([
          ["M", ...d.a],
          ["L", ...d.b],
        ])
      : "";
  }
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

/** The room whose label is under the pointer. `text` is the text size in inches. */
export function labelAt(level: Level, p: P2, text: number, sizes: boolean): RoomId | undefined {
  const graph = levelGraph(level);
  for (const [id, area] of roomAreas(level)) {
    const room = level.rooms[id];
    const l = room && roomLabel(graph, room, area, text, sizes, level.dims.changes[labelKey(id)]);
    if (!l) continue;
    const { width, height } = labelBox(l, text);
    if (Math.abs(p[0] - l.at[0]) < width / 2 && Math.abs(p[1] - l.at[1]) < height / 2) return id;
  }
  return undefined;
}
