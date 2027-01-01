/** Whether stairs leave enough room in front of a door to go through it. */

import { isWindow } from "../data/openings.ts";
import type { Level, Opening } from "../model/types.ts";
import type { Beside } from "./beside.ts";
import { openingAxes, toWall } from "./openings.ts";
import { lowPart } from "./stairs.ts";
import type { P2 } from "./wallGraph.ts";

/** Kept free in front of a door, and the least width to pass. */
const DEEP = 20;
const LEAST = 18;

export function behindStairs(level: Level, o: Opening, beside: Beside): boolean {
  const w = isWindow(o.type) || o.sill > 16 ? undefined : openingAxes(level, o);
  if (!w) return false;
  const [from, to] = [o.at - o.width / 2, o.at + o.width / 2];
  /** Does the stair start or end right at the door, straight ahead? Then it's the way. */
  const leads = (path: readonly P2[]) =>
    [
      [path[0], path[1]],
      [path.at(-1), path.at(-2)],
    ].some(([end, next]) => {
      if (!end || !next) return false;
      const [p, q] = [toWall(w, end), toWall(w, next)];
      const [dx, dy] = [Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])];
      return dy > dx && p[0] > from - 1 && p[0] < to + 1;
    });
  const parts = [
    ...(beside.stairs ?? []).flatMap((s) =>
      s.stair.drop !== undefined || leads(s.path) ? [] : lowPart(s),
    ),
    ...(beside.wells ?? []).flatMap((s) => (leads(s.path) ? [] : s.well)),
  ].map((ring) => ring.map((p) => toWall(w, p)));
  return [
    [w.left, w.left + DEEP],
    [w.right - DEEP, w.right],
  ].some(([low = 0, high = 0]) => {
    const taken = parts.flatMap((ring) => {
      let part: P2[] = ring;
      part = cut(part, 1, low + 0.5, 1);
      part = cut(part, 1, high - 0.5, -1);
      if (part.length < 3) return [];
      const xs = part.map((p) => p[0]);
      return [[Math.min(...xs), Math.max(...xs)] as const];
    });
    // The widest stretch of the doorway that's free.
    let at = from;
    let free = 0;
    for (const [a, b] of taken.sort((p, q) => p[0] - q[0])) {
      free = Math.max(free, Math.min(a, to) - at);
      at = Math.max(at, b);
    }
    free = Math.max(free, to - at);
    return taken.length > 0 && free < Math.min(LEAST, o.width - 0.5);
  });
}

/** The part of a convex outline on one side of a line across an axis. */
function cut(ring: readonly P2[], axis: 0 | 1, at: number, side: 1 | -1): P2[] {
  return ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length] as P2;
    const [p, q] = [(a[axis] - at) * side, (b[axis] - at) * side];
    const out: P2[] = p >= 0 ? [a] : [];
    if (p > 0 !== q > 0 && p !== q) {
      const k = p / (p - q);
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    }
    return out;
  });
}
