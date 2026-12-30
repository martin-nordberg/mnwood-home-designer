/** Where stairs and their openings get railings [STAIR-03]: wherever no wall stands beside them. */

import type { Level } from "../model/types.ts";
import { inArea, levelGraph, roomAreas } from "./levelGraph.ts";
import { POST_WIDTH } from "./posts.ts";
import type { Flight, StairPlan } from "./stairs.ts";
import { inPolygon, type P2 } from "./wallGraph.ts";

export interface RailRun {
  id: string;
  a: P2;
  b: P2;
  /** The floor it stands on. For a flight, where the flight starts. */
  z: number;
  /** Up a flight: how far along it the run begins. */
  along?: number;
}

const HALF = POST_WIDTH / 2;
/** From the edge of the steps to the middle of a railing. */
const INSET = HALF + 0.75;
/** Outdoor steps lower than this have no railing. */
const LOW = 30;

/** Is there a wall right beside a point, on the side that `n` points to? */
function walled(level: Level, p: P2, n: P2): boolean {
  return levelGraph(level).segments.some(
    (s) =>
      level.walls[s.wall]?.kind !== "divider" &&
      s.polygon.length > 2 &&
      [0.5, 2, 3.5].some((d) => inPolygon([p[0] + n[0] * d, p[1] + n[1] * d], s.polygon)),
  );
}

/** The stretches between two points where nothing is in the way, as distances from the first. */
function clear(a: P2, b: P2, blocked: (p: P2) => boolean): P2[] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.round(l));
  const out: P2[] = [];
  let from: number | undefined;
  for (let i = 0; i <= n; i++) {
    const t = (i + 0.5) / n;
    const free = i < n && !blocked([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    if (free && from === undefined) from = i;
    if (!free && from !== undefined) {
      if (((i - from) * l) / n >= 9) out.push([(from * l) / n, (i * l) / n]);
      from = undefined;
    }
  }
  return out;
}

/** Along a flight, then to its left. */
const inFlight = (f: Flight, x: number, y: number): P2 => [
  f.at[0] + f.u[0] * x - f.u[1] * y,
  f.at[1] + f.u[1] * x + f.u[0] * y,
];

/** Which sides of the steps stand free, where they overhang a little. */
export const isOpen = (s: StairPlan, side: "left" | "right", runs: readonly RailRun[]) =>
  s.stair.sides[side] === "open" || runs.some((r) => r.id.includes(`:${side}:`));

/** The railings on the stair itself. */
export function stairRuns(s: StairPlan, level: Level): RailRun[] {
  const { width, tread, sides, drop, turn } = s.stair;
  const out: RailRun[] = [];
  const wanted = (side: "left" | "right") =>
    sides[side] === "railing" || (sides[side] === "auto" && (drop === undefined || drop > LOW));
  const auto = (side: "left" | "right") => sides[side] === "auto";
  s.flights.forEach((f, i) => {
    const length = (f.risers - 1) * tread;
    for (const side of ["left", "right"] as const) {
      if (!wanted(side) || length < tread * 1.5) continue;
      const k = side === "left" ? 1 : -1;
      const n: P2 = [-f.u[1] * k, f.u[0] * k];
      const edge = (x: number) => inFlight(f, x, (width / 2) * k);
      const spans = clear(edge(0), edge(length), (p) => auto(side) && walled(level, p, n));
      for (const [x0, x1] of spans) {
        // To whole steps, so that a newel stands on each end.
        const [from, to] = [
          Math.ceil(x0 / tread - 0.2) * tread,
          Math.floor(x1 / tread + 0.2) * tread,
        ];
        if (to - from < tread * 1.5) continue;
        const y = (width / 2 - INSET) * k;
        out.push({
          id: `${i}:${side}:${from}`,
          a: inFlight(f, from, y),
          b: inFlight(f, to, y),
          z: f.z,
          along: from,
        });
      }
    }
  });
  const landing = s.treads.find((t) => t.landing);
  const [first, second] = s.flights;
  const outer = turn === "left" ? "right" : "left";
  if (landing && first && second && wanted(outer)) {
    const { corners, z } = landing;
    const middle: P2 = [(corners[0][0] + corners[2][0]) / 2, (corners[0][1] + corners[2][1]) / 2];
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % 4] as P2;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      let n: P2 = [u[1], -u[0]];
      if ((a[0] - middle[0]) * n[0] + (a[1] - middle[1]) * n[1] < 0) n = [-n[0], -n[1]];
      const stepped = (p: P2) =>
        s.flights.some((f, j) => {
          const [dx, dy] = [p[0] - f.at[0], p[1] - f.at[1]];
          const x = dx * f.u[0] + dy * f.u[1];
          const y = -dx * f.u[1] + dy * f.u[0];
          return Math.abs(x - (j ? 0 : (f.risers - 1) * tread)) < 0.5 && Math.abs(y) < width / 2;
        });
      const spans = clear(a, b, (p) => stepped(p) || (auto(outer) && walled(level, p, n)));
      for (const [t0, t1] of spans)
        out.push({
          id: `landing:${outer}:${i}:${Math.round(t0)}`,
          a: [a[0] + u[0] * t0 - n[0] * INSET, a[1] + u[1] * t0 - n[1] * INSET],
          b: [a[0] + u[0] * t1 - n[0] * INSET, a[1] + u[1] * t1 - n[1] * INSET],
          z,
        });
    });
  }
  return out;
}

/** Around the opening on the level above, except where one steps off the stair. */
export function guardRuns(s: StairPlan, level: Level, starting: readonly StairPlan[]): RailRun[] {
  const [first] = s.flights;
  const last = s.flights.at(-1);
  if (!first || !last || !s.well.length) return [];
  const local = ([x, y]: P2): P2 => [
    (x - first.at[0]) * first.u[0] + (y - first.at[1]) * first.u[1],
    -(x - first.at[0]) * first.u[1] + (y - first.at[1]) * first.u[0],
  ];
  const boxes = s.well.map((r) => {
    const p = r.map(local);
    const [x, y] = [p.map((q) => q[0]), p.map((q) => q[1])];
    return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] as const;
  });
  const floors = [...roomAreas(level)].flatMap(([id, a]) =>
    level.rooms[id]?.openToBelow ? [] : [a],
  );
  const end = (last.risers - 1) * s.stair.tread;
  const out: RailRun[] = [];
  const found = edges(boxes).map(({ a, b, n }) => {
    const [p, q] = [inFlight(first, ...a), inFlight(first, ...b)];
    const out3 = inFlight({ ...first, at: [0, 0] }, ...n);
    const blocked = (at: P2) => {
      const [dx, dy] = [at[0] - last.at[0], at[1] - last.at[1]];
      const x = dx * last.u[0] + dy * last.u[1];
      const y = -dx * last.u[1] + dy * last.u[0];
      if (Math.abs(x - end) < 0.5 && Math.abs(y) < s.stair.width / 2) return true;
      if (walled(level, at, out3)) return true;
      const outside: P2 = [at[0] + out3[0] * 6, at[1] + out3[1] * 6];
      if (!floors.some((f) => inArea(outside, f))) return true;
      // Steps going on up from here already close it.
      const inside: P2 = [at[0] - out3[0] * 3, at[1] - out3[1] * 3];
      return starting.some((o) =>
        o.treads.some(
          (t) => t.z < 44 && (inPolygon(inside, t.corners) || inPolygon(outside, t.corners)),
        ),
      );
    };
    return { p, q, n: out3, spans: clear(p, q, blocked) };
  });
  found.forEach(({ p, q, n, spans }, i) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const u: P2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    /** Around a corner with another railing, both reach the same post. */
    const corner = (at: P2) =>
      found.some(
        (o, j) =>
          j !== i &&
          Math.abs(o.n[0] * n[0] + o.n[1] * n[1]) < 0.1 &&
          o.spans.some(([t0, t1]) => {
            const ol = Math.hypot(o.q[0] - o.p[0], o.q[1] - o.p[1]);
            return (
              (t0 < 0.5 && Math.hypot(o.p[0] - at[0], o.p[1] - at[1]) < 0.5) ||
              (t1 > ol - 0.5 && Math.hypot(o.q[0] - at[0], o.q[1] - at[1]) < 0.5)
            );
          }),
      )
        ? POST_WIDTH
        : 0;
    for (const [t0, t1] of spans) {
      const [from, to] = [t0 < 0.5 ? -corner(p) : t0, t1 > l - 0.5 ? l + corner(q) : t1];
      const at = (t: number): P2 => [p[0] + u[0] * t + n[0] * HALF, p[1] + u[1] * t + n[1] * HALF];
      out.push({ id: `guard:${i}:${Math.round(t0)}`, a: at(from), b: at(to), z: 0 });
    }
  });
  return out;
}

/** The outside edges of several boxes together. `n` points out of them. */
export function edges(
  boxes: readonly (readonly [number, number, number, number])[],
): { a: P2; b: P2; n: P2 }[] {
  const list = (i: 0 | 1) => {
    const all = boxes.flatMap((b) => [b[i], b[i + 2] as number]).sort((a, b) => a - b);
    return all.filter((v, j) => !j || v - (all[j - 1] as number) > 0.2);
  };
  const [xs, ys] = [list(0), list(1)];
  const full = (i: number, j: number) => {
    const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
    if (x0 === undefined || x1 === undefined || y0 === undefined || y1 === undefined) return false;
    const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
    return boxes.some((b) => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
  };
  const out: { a: P2; b: P2; n: P2 }[] = [];
  /** Joins what goes on straight. */
  const add = (a: P2, b: P2, n: P2) => {
    const before = out.at(-1);
    if (
      before &&
      before.n[0] === n[0] &&
      before.n[1] === n[1] &&
      before.b[0] === a[0] &&
      before.b[1] === a[1]
    )
      before.b = b;
    else out.push({ a, b, n });
  };
  for (const side of [-1, 1] as const) {
    for (let j = 0; j < ys.length - 1; j++)
      for (let i = 0; i < xs.length - 1; i++)
        if (full(i, j) && !full(i, j + side)) {
          const y = ys[side < 0 ? j : j + 1] as number;
          add([xs[i] as number, y], [xs[i + 1] as number, y], [0, side]);
        }
    for (let i = 0; i < xs.length - 1; i++)
      for (let j = 0; j < ys.length - 1; j++)
        if (full(i, j) && !full(i + side, j)) {
          const x = xs[side < 0 ? i : i + 1] as number;
          add([x, ys[j] as number], [x, ys[j + 1] as number], [side, 0]);
        }
  }
  return out;
}
