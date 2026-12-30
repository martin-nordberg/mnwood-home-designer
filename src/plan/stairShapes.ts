/**
 * Stairs in plan [STAIR-02]. Below the cut a stair is solid, with an arrow up, and beyond it
 * dashed. The level above shows what's in the opening, with an arrow down.
 */

import { STAIR_CUT } from "../data/stairs.ts";
import { POST_WIDTH } from "../derive/posts.ts";
import { guardRuns, type RailRun, stairRuns } from "../derive/stairRails.ts";
import { inStair, type StairPlan } from "../derive/stairs.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Level } from "../model/types.ts";
import { readableAngle } from "../render/projection.ts";
import type { PathOp, Prim } from "./primitives.ts";
import { pathData, polygonOps } from "./primitives.ts";

const line = (a: P2, b: P2): PathOp[] => [
  ["M", ...a],
  ["L", ...b],
];
const middle = (c: readonly P2[]): P2 => [
  c.reduce((s, p) => s + p[0], 0) / c.length,
  c.reduce((s, p) => s + p[1], 0) / c.length,
];
const mix = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The part of a path between two distances along it. */
function between(path: readonly P2[], from: number, to: number): P2[] {
  const out: P2[] = [];
  let done = 0;
  path.slice(1).forEach((b, i) => {
    const a = path[i] as P2;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [t0, t1] = [(from - done) / l, (to - done) / l];
    if (l > 0.01 && t1 > 0 && t0 < 1) {
      if (!out.length) out.push(mix(a, b, Math.max(0, t0)));
      out.push(mix(a, b, Math.min(1, t1)));
    }
    done += l;
  });
  return out;
}

export function stairPrims(
  { stairs = [], wells = [] }: { stairs?: readonly StairPlan[]; wells?: readonly StairPlan[] },
  text: number,
  prefix = "",
  level?: Level,
): Prim[] {
  const out: Prim[] = [];
  const draw = (id: string, ops: PathOp[], style: "line" | "thin" | "dashed") => {
    if (ops.length)
      out.push({
        id: `${prefix}stair:${id}`,
        layer: "stairs",
        style,
        kind: "path",
        d: pathData(ops),
      });
  };
  const arrow = (id: string, path: readonly P2[], to: number, words: string) => {
    const at = Math.max(6, text * 0.9);
    const p = between(path, at + text * 1.1, to);
    const [a, b] = p.slice(-2);
    if (a && b) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [ux, uy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const barb = (k: number): P2 => [b[0] - ux * 6 - uy * 3 * k, b[1] - uy * 6 + ux * 3 * k];
      draw(
        `${id}:arrow`,
        [
          ...p.slice(1).flatMap((q, i) => line(p[i] as P2, q)),
          ...line(barb(1), b),
          ...line(barb(-1), b),
        ],
        "line",
      );
    }
    const [q, r] = between(path, at, at + 1);
    if (!q || !r) return;
    const angle = -readableAngle((-Math.atan2(r[1] - q[1], r[0] - q[0]) * 180) / Math.PI);
    out.push({
      id: `${prefix}stair:${id}:text`,
      layer: "stairs",
      style: "area",
      kind: "text",
      x: q[0],
      y: q[1],
      text: words,
      ...(angle ? { angle } : {}),
    });
  };
  /** The front and sides of every step, and the back where nothing follows. */
  const steps = (list: StairPlan["treads"], all: StairPlan["treads"]) => {
    const sides: PathOp[] = [];
    const fronts: PathOp[] = [];
    for (const t of list) {
      const [a, b, c, d] = t.corners;
      if (t.landing) {
        sides.push(...line(a, b), ...line(b, c), ...line(c, d), ...line(d, a));
        continue;
      }
      sides.push(...line(a, b), ...line(d, c));
      fronts.push(...line(a, d));
      if (
        !all.some((o) => o !== t && inStair(mix(middle([b, c]), middle([a, d]), -0.1), [o.corners]))
      )
        fronts.push(...line(b, c));
    }
    return { sides, fronts };
  };
  const rails = (id: string, runs: readonly RailRun[], wide: boolean) => {
    const h = POST_WIDTH / 2;
    for (const r of runs) {
      const l = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
      const n: P2 = [(-(r.b[1] - r.a[1]) / l) * h, ((r.b[0] - r.a[0]) / l) * h];
      const box: P2[] = [
        [r.a[0] - n[0], r.a[1] - n[1]],
        [r.b[0] - n[0], r.b[1] - n[1]],
        [r.b[0] + n[0], r.b[1] + n[1]],
        [r.a[0] + n[0], r.a[1] + n[1]],
      ];
      draw(`${id}:rail:${r.id}`, wide ? polygonOps(box) : line(r.a, r.b), "thin");
    }
  };
  /** What stands in front of anything below it. */
  const solid = stairs.flatMap((s) =>
    s.treads.filter((t) => t.z - s.bottom <= STAIR_CUT).map((t) => t.corners as P2[]),
  );
  for (const s of stairs) {
    if (level) {
      const seen = stairRuns(s, level).filter((r) => r.z + (r.along ?? 0) - s.bottom < STAIR_CUT);
      rails(s.id, s.stair.drop === undefined ? [] : seen, false);
    }
    if (s.stair.drop !== undefined) {
      const { sides, fronts } = steps(s.treads, s.treads);
      draw(s.id, sides, "line");
      draw(`${s.id}:steps`, fronts, "thin");
      const back = [...s.path].reverse();
      arrow(s.id, back, Math.max(20, s.treads.length * s.stair.tread - 4), "Down");
      continue;
    }
    const low = s.treads.filter((t) => t.z - s.bottom <= STAIR_CUT);
    const high = s.treads.filter(
      (t) => !low.includes(t) && !wells.some((w) => inStair(middle(t.corners), w.well)),
    );
    const a = steps(low, s.treads);
    draw(`${s.id}`, a.sides, "line");
    draw(`${s.id}:steps`, a.fronts, "thin");
    const b = steps(high, s.treads);
    draw(`${s.id}:high`, [...b.sides, ...b.fronts], "dashed");
    const cut = s.treads[low.length];
    if (cut && !cut.landing) {
      const [p, , q] = cut.corners;
      const [m0, m1] = [mix(p, q, 0.44), mix(p, q, 0.56)];
      // A jag in the middle, square to the line.
      const n: P2 = [(q[1] - p[1]) * 0.08, -(q[0] - p[0]) * 0.08];
      draw(
        `${s.id}:cut`,
        [
          ["M", ...p],
          ["L", ...m0],
          ["L", m0[0] + n[0], m0[1] + n[1]],
          ["L", m1[0] - n[0], m1[1] - n[1]],
          ["L", ...m1],
          ["L", ...q],
        ],
        "line",
      );
    }
    arrow(s.id, s.path, Math.max(s.stair.tread * 3, (low.length - 0.5) * s.stair.tread), "Up");
  }
  for (const s of wells) {
    if (level) rails(`${s.id}:down`, guardRuns(s, level, stairs), true);
    const seen = s.treads.filter(
      (t) => inStair(middle(t.corners), s.well) && !inStair(middle(t.corners), solid),
    );
    const { sides, fronts } = steps(seen, s.treads);
    draw(`${s.id}:down`, sides, "line");
    draw(`${s.id}:down:steps`, fronts, "thin");
    arrow(`${s.id}:down`, [...s.path].reverse(), 54, "Down");
  }
  return out;
}
