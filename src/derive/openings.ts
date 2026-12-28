/** Where doors and windows are in the plan [OPEN-01]. */

import type { Level, Opening, OpeningId, Wall, WallId } from "../model/types.ts";
import { levelGraph, wallFaces } from "./levelGraph.ts";
import type { P2 } from "./wallGraph.ts";

/** A wall's own axes: along it from its start, and to its left. */
export interface WallAxes {
  origin: P2;
  u: P2;
  length: number;
  /** Where the faces are, to the left of the node line. The right one is negative or zero. */
  left: number;
  right: number;
}

export function wallAxes(level: Level, wall: Wall): WallAxes | undefined {
  const [a, b] = [level.nodes[wall.a], level.nodes[wall.b]];
  if (!a || !b) return undefined;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 1e-6) return undefined;
  const faces = wallFaces(wall);
  return {
    origin: [a.x, a.y],
    u: [(b.x - a.x) / length, (b.y - a.y) / length],
    length,
    left: faces.left,
    right: -faces.right,
  };
}

export const onWall = (w: WallAxes, along: number, left: number): P2 => [
  w.origin[0] + w.u[0] * along - w.u[1] * left,
  w.origin[1] + w.u[1] * along + w.u[0] * left,
];

/** Along the wall and to its left. */
export const toWall = (w: WallAxes, p: P2): P2 => {
  const [dx, dy] = [p[0] - w.origin[0], p[1] - w.origin[1]];
  return [dx * w.u[0] + dy * w.u[1], -dx * w.u[1] + dy * w.u[0]];
};

export const openingAxes = (level: Level, o: Opening): WallAxes | undefined => {
  const wall = level.walls[o.host.wall];
  return wall && wallAxes(level, wall);
};

/** The hole it makes in the wall, counter-clockwise. */
export function openingOutline(level: Level, o: Opening): P2[] {
  const w = openingAxes(level, o);
  if (!w) return [];
  const [s, e] = [o.at - o.width / 2, o.at + o.width / 2];
  return [onWall(w, s, w.right), onWall(w, e, w.right), onWall(w, e, w.left), onWall(w, s, w.left)];
}

/** The stretch of wall between the walls that meet it, around a place along it. */
export function clearSpan(level: Level, id: WallId, at: number): { start: number; end: number } {
  const wall = level.walls[id] as Wall;
  const w = wallAxes(level, wall);
  if (!w) return { start: 0, end: 0 };
  const mine = levelGraph(level).segments.filter((s) => s.wall === id);
  const s =
    mine.find((x) => at >= x.start && at <= x.end) ?? (at < 0 ? mine[0] : mine[mine.length - 1]);
  if (!s) return { start: 0, end: w.length };
  // Whichever face is shorter: nothing of an opening may end up in the corner.
  const reach = (p: P2) => toWall(w, p)[0];
  return {
    start: Math.max(reach(s.leftFace[0]), reach(s.rightFace[0])),
    end: Math.min(reach(s.leftFace[1]), reach(s.rightFace[1])),
  };
}

/** Is it all inside its wall, clear of the corners and the other walls? */
export function openingFits(level: Level, o: Opening): boolean {
  const { start, end } = clearSpan(level, o.host.wall, o.at);
  return o.at - o.width / 2 > start - 0.01 && o.at + o.width / 2 < end + 0.01;
}

/** Openings that overlap one before them in the same wall. */
export function overlappingOpenings(level: Level): OpeningId[] {
  const all = Object.entries(level.openings);
  return all.flatMap(([id, o], i) =>
    all.slice(0, i).some(
      ([, p]) =>
        p.host.wall === o.host.wall &&
        Math.abs(p.at - o.at) < (p.width + o.width) / 2 - 0.01 &&
        // One above the other is fine.
        p.sill < o.sill + o.height - 0.01 &&
        o.sill < p.sill + p.height - 0.01,
    )
      ? [id]
      : [],
  );
}
