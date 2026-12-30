/**
 * Snapping for measuring [DIM-04]: to the corners and faces that you see, rather than to the lines
 * walls are drawn by. From a face straight across to the one opposite wins over the exact spot.
 */

import { levelGraph } from "../derive/levelGraph.ts";
import { openingOutline } from "../derive/openings.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Level, WallId } from "../model/types.ts";
import type { Snap } from "./snap.ts";

interface Edge {
  a: P2;
  b: P2;
  wall: WallId;
}

const gap = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function edges(level: Level): Edge[] {
  const out: Edge[] = [];
  for (const s of levelGraph(level).segments) {
    out.push({ a: s.leftFace[0], b: s.leftFace[1], wall: s.wall });
    if (s.polygon.length) out.push({ a: s.rightFace[0], b: s.rightFace[1], wall: s.wall });
  }
  for (const o of Object.values(level.openings)) {
    const p = openingOutline(level, o);
    // Its jambs.
    if (p.length >= 4)
      out.push(
        { a: p[1] as P2, b: p[2] as P2, wall: o.host.wall },
        { a: p.at(-1) as P2, b: p[0] as P2, wall: o.host.wall },
      );
  }
  return out;
}

export function measureSnap(level: Level, raw: P2, tolerance: number, from?: P2): Snap {
  const all = edges(level);
  let best: { p: P2; wall: WallId; d: number } | undefined;
  for (const e of all)
    for (const p of [e.a, e.b]) {
      const d = gap(p, raw);
      if (d <= (best?.d ?? tolerance)) best = { p, wall: e.wall, d };
    }
  if (best) return { point: best.p, kind: "node", wall: best.wall, guides: [] };
  for (const e of all) {
    const l = gap(e.a, e.b);
    if (l < 1e-6) continue;
    const u: P2 = [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l];
    const at = (p: P2) => (p[0] - e.a[0]) * u[0] + (p[1] - e.a[1]) * u[1];
    const t = at(raw);
    if (t < 0 || t > l) continue;
    const foot: P2 = [e.a[0] + u[0] * t, e.a[1] + u[1] * t];
    const d = gap(foot, raw);
    if (d > (best?.d ?? tolerance)) continue;
    const across = from && at(from);
    const square =
      across !== undefined && across >= 0 && across <= l && Math.abs(across - t) < tolerance * 3;
    best = {
      p: square ? [e.a[0] + u[0] * across, e.a[1] + u[1] * across] : foot,
      wall: e.wall,
      d,
    };
  }
  if (best) return { point: best.p, kind: "wall", wall: best.wall, guides: [] };
  // In the open: level with the first point, or upright from it.
  const point: P2 = from
    ? [
        Math.abs(raw[0] - from[0]) < tolerance ? from[0] : raw[0],
        Math.abs(raw[1] - from[1]) < tolerance ? from[1] : raw[1],
      ]
    : raw;
  return { point, kind: "free", guides: [] };
}
