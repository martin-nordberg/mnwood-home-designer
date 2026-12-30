/** Where doors and windows are in the plan [OPEN-01]. */

import type { Level, Opening, OpeningId, Wall, WallId } from "../model/types.ts";
import { bayPlace, bayShape } from "./bay.ts";
import { levelGraph, wallFaces } from "./levelGraph.ts";
import type { P2, Segment } from "./wallGraph.ts";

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

/** The hole it makes in the wall, with all of a bay in front of it, counter-clockwise. */
export function openingOutline(level: Level, o: Opening): P2[] {
  const w = openingAxes(level, o);
  if (!w) return [];
  const [s, e] = [o.at - o.width / 2, o.at + o.width / 2];
  if (o.type === "bay") {
    const place = bayPlace(w, o);
    const t = w.left - w.right;
    const [a, b, c, d] = bayShape(o, t).outer;
    const half = o.width / 2;
    const hole: P2[] = [
      [-half, t / 2],
      [-half, -t / 2],
      [half, -t / 2],
      [half, t / 2],
    ];
    const [first, ...rest] = hole as [P2, P2, P2, P2];
    return [...rest, d, c, b, a, first].map(place);
  }
  return [onWall(w, s, w.right), onWall(w, e, w.right), onWall(w, e, w.left), onWall(w, s, w.left)];
}

/**
 * The stretch of wall between the walls that meet it, around a place along it. Dividers aren't in
 * the way: an opening can be wider than the part on one side of one.
 */
export function clearSpan(level: Level, id: WallId, at: number): { start: number; end: number } {
  const wall = level.walls[id] as Wall;
  const w = wallAxes(level, wall);
  if (!w) return { start: 0, end: 0 };
  const { segments } = levelGraph(level);
  const mine = segments.filter((s) => s.wall === id).sort((a, b) => a.start - b.start);
  const found = mine.findIndex((x) => at >= x.start && at <= x.end);
  let first = found >= 0 ? found : at < 0 ? 0 : mine.length - 1;
  let last = first;
  if (!mine[first]) return { start: 0, end: w.length };
  /** Only dividers end here. */
  const open = (p: P2) =>
    !segments.some(
      (s) =>
        s.wall !== id &&
        level.walls[s.wall]?.kind !== "divider" &&
        [s.from, s.to].some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.01),
    );
  while (first > 0 && open((mine[first] as Segment).from)) first--;
  while (last < mine.length - 1 && open((mine[last] as Segment).to)) last++;
  const [a, b] = [mine[first] as Segment, mine[last] as Segment];
  // Whichever face is shorter: nothing of an opening may end up in the corner.
  const reach = (p: P2) => toWall(w, p)[0];
  return {
    start: Math.max(reach(a.leftFace[0]), reach(a.rightFace[0])),
    end: Math.min(reach(b.leftFace[1]), reach(b.rightFace[1])),
  };
}

/** The way out through it, or nothing if it isn't in an outer wall. */
export function outward(level: Level, o: Pick<Opening, "host" | "at">): P2 | undefined {
  const s = levelGraph(level).segments.find(
    (x) => x.wall === o.host.wall && x.start <= o.at && x.end >= o.at,
  );
  return s && outOf(s);
}

/** The way out of the building through a piece of wall. */
export function outOf(s: Segment): P2 | undefined {
  if (s.leftRoom < 0 === s.rightRoom < 0) return undefined;
  const l = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) || 1;
  const k = (s.leftRoom < 0 ? 1 : -1) / l;
  const round = (v: number) => Math.round(v * 1e4) / 1e4 + 0;
  return [round(-(s.to[1] - s.from[1]) * k), round((s.to[0] - s.from[0]) * k)];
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
