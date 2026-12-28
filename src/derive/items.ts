/** Size rectangles: where they are and what they line up with [FIX-07]. */

import type { Item, Level } from "../model/types.ts";
import { levelGraph } from "./levelGraph.ts";
import type { P2 } from "./wallGraph.ts";

type Placed = Pick<Item, "x" | "y" | "angle" | "width" | "depth">;

/** The way its width goes, and the way its back faces. */
export function itemAxes(i: Pick<Item, "angle">): { u: P2; v: P2 } {
  const a = (i.angle * Math.PI) / 180;
  // Quarter turns come out exact.
  const tidy = (n: number) => (Math.abs(n) < 1e-12 ? 0 : n);
  const [c, s] = [tidy(Math.cos(a)), tidy(Math.sin(a))];
  return { u: [c, s], v: [-s || 0, c] };
}

/** Counter-clockwise from the front left. */
export function itemCorners(i: Placed): P2[] {
  const { u, v } = itemAxes(i);
  return (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([a, b]): P2 => {
    const [x, y] = [(a * i.width) / 2, (b * i.depth) / 2];
    return [i.x + u[0] * x + v[0] * y, i.y + u[1] * x + v[1] * y];
  });
}

/** A line that a rectangle's side can go against. `n` points away from what's behind it. */
export interface Face {
  a: P2;
  b: P2;
  n: P2;
  wall: boolean;
}

const face = (a: P2, b: P2, wall: boolean): Face[] => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return l < 1 ? [] : [{ a, b, n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], wall }];
};

/** Both faces of every wall, and the sides of the other rectangles. */
export function facesOf(level: Level, except?: string): Face[] {
  const out: Face[] = [];
  for (const s of levelGraph(level).segments) {
    if (s.polygon.length < 3) continue;
    const [l0, l1] = s.leftFace;
    const [r0, r1] = s.rightFace;
    // The left face looks left; the right one is turned round to look the other way.
    out.push(...face(l0, l1, true), ...face(r1, r0, true));
  }
  for (const [id, i] of Object.entries(level.items)) {
    if (id === except) continue;
    const c = itemCorners(i);
    c.forEach((p, k) => {
      out.push(...face(c[(k + 1) % 4] as P2, p, false));
    });
  }
  return out;
}

const dot = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1];
const before = (f: Face, p: P2) => dot([p[0] - f.a[0], p[1] - f.a[1]], f.n);

/** Along a face: how far a point is past its ends. 0 is beside it. */
function past(f: Face, p: P2): number {
  const l = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
  const t = dot([p[0] - f.a[0], p[1] - f.a[1]], [f.n[1], -f.n[0]]);
  return Math.max(0, -t, t - l);
}

/** The angle that puts its back to the nearest wall, if one is near enough. */
export function backToWall(faces: readonly Face[], i: Placed, reach: number): number | undefined {
  let best: number | undefined;
  let least = i.depth / 2 + reach;
  for (const f of faces) {
    const d = before(f, [i.x, i.y]);
    if (!f.wall || d < 0 || d >= least || past(f, [i.x, i.y]) > 0) continue;
    least = d;
    // Its back looks into the wall.
    best = (Math.atan2(-f.n[1], -f.n[0]) * 180) / Math.PI - 90;
  }
  return best === undefined ? undefined : (Math.round(best * 1000) / 1000 + 720) % 360;
}

/** Moves it against the walls and rectangles that are near its sides. */
export function againstFaces<T extends Placed>(faces: readonly Face[], i: T, reach: number): T {
  const { u, v } = itemAxes(i);
  let [x, y] = [i.x, i.y];
  for (const [axis, half, other] of [
    [v, i.depth / 2, i.width / 2],
    [u, i.width / 2, i.depth / 2],
  ] as const) {
    let by: number | undefined;
    let n: P2 = [0, 0];
    for (const f of faces) {
      if (Math.abs(dot(f.n, axis)) < 0.9999 || past(f, [x, y]) > other) continue;
      const gap = half - before(f, [x, y]);
      if (Math.abs(gap) > reach || (by !== undefined && Math.abs(gap) >= Math.abs(by))) continue;
      by = gap;
      n = f.n;
    }
    if (by !== undefined) [x, y] = [x + n[0] * by, y + n[1] * by];
  }
  return { ...i, x, y };
}
