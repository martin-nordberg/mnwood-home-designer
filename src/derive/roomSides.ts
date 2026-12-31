/** Clear sizes of rooms: the width and depth of a rectangular one, and gaps across any [WALL-11]. */

import type { WallId } from "../model/types.ts";
import type { P2, RoomArea, WallGraph } from "./wallGraph.ts";

export interface RoomSides {
  width: number;
  depth: number;
  /** The wall on each side as seen in the plan, and the direction out through it. */
  walls: Record<"left" | "right" | "front" | "back", { wall: WallId; out: P2 }>;
}

/** The corners where an outline really turns. */
export function turningPoints(polygon: readonly P2[]): P2[] {
  const n = polygon.length;
  return polygon.filter((p, i) => {
    const [a, b] = [polygon[(i + n - 1) % n] as P2, polygon[(i + 1) % n] as P2];
    const [u, v] = [
      [p[0] - a[0], p[1] - a[1]],
      [b[0] - p[0], b[1] - p[1]],
    ] as [P2, P2];
    const cross = u[0] * v[1] - u[1] * v[0];
    return Math.abs(cross) > 1e-4 * Math.hypot(...u) * Math.hypot(...v);
  });
}

/** Nothing for a room that isn't a rectangle. */
export function roomSides(graph: WallGraph, area: RoomArea): RoomSides | undefined {
  const c = turningPoints(area.polygon);
  if (c.length !== 4) return undefined;
  const edges = c.map((p, i) => {
    const q = c[(i + 1) % 4] as P2;
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return { p, length, u: [(q[0] - p[0]) / length, (q[1] - p[1]) / length] as P2 };
  });
  type Edge = (typeof edges)[number];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [(edges[i] as Edge).u, (edges[(i + 1) % 4] as Edge).u];
    if (Math.abs(a[0] * b[0] + a[1] * b[1]) > 1e-3) return undefined;
  }
  // Counter-clockwise, the front edge is the one that runs most to the right.
  let front = 0;
  for (let i = 1; i < 4; i++)
    if ((edges[i] as Edge).u[0] > (edges[front] as Edge).u[0] + 1e-6) front = i;
  const side = (k: number) => {
    const { p, u } = edges[(front + k) % 4] as Edge;
    const out: P2 = [u[1], -u[0]];
    let best: { wall: WallId; length: number } | undefined;
    for (const s of area.sides) {
      const seg = graph.segments[s.segment];
      if (!seg) continue;
      const [a, b] = s.side === "left" ? seg.leftFace : seg.rightFace;
      const off = (x: P2) => Math.abs((x[0] - p[0]) * out[0] + (x[1] - p[1]) * out[1]);
      if (off(a) > 0.05 || off(b) > 0.05) continue;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!best || length > best.length) best = { wall: seg.wall, length };
    }
    return best && { wall: best.wall, out };
  };
  const [f, r, b, l] = [side(0), side(1), side(2), side(3)];
  if (!f || !r || !b || !l) return undefined;
  return {
    width: (edges[front] as Edge).length,
    depth: (edges[(front + 1) % 4] as Edge).length,
    walls: { front: f, right: r, back: b, left: l },
  };
}

/** Where a line from a point first meets the edge of a room. */
export function acrossRoom(
  area: Pick<RoomArea, "polygon" | "holes">,
  from: P2,
  u: P2,
): P2 | undefined {
  let least = Number.POSITIVE_INFINITY;
  for (const loop of [area.polygon, ...area.holes])
    loop.forEach((a, i) => {
      const b = loop[(i + 1) % loop.length] as P2;
      const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
      const k = u[0] * ey - u[1] * ex;
      if (Math.abs(k) < 1e-9) return;
      const [wx, wy] = [a[0] - from[0], a[1] - from[1]];
      const t = (wx * ey - wy * ex) / k;
      const s = (wx * u[1] - wy * u[0]) / k;
      if (t > 0.01 && t < least && s >= -1e-9 && s <= 1 + 1e-9) least = t;
    });
  return Number.isFinite(least) ? [from[0] + u[0] * least, from[1] + u[1] * least] : undefined;
}
