/**
 * What a building's roofs look like from above: the eaves, ridges, hips and valleys of each, only
 * where no other roof is higher, and the valleys where two roofs meet [ROOF-03].
 */

import type { RoofResult } from "../geometry/roofs/roof.ts";
import type { P3, RoofFace } from "../geometry/roofs/solve.ts";
import { inPolygon, type P2 } from "./wallGraph.ts";

/** A roof, or a dormer on one. */
export interface Surface {
  result: RoofResult;
}

export type Line = readonly [P2, P2];

/** The height of a face's plane over a point: a + bx + cy. */
interface Plane {
  a: number;
  b: number;
  c: number;
  loops: P2[][];
}

const planes = new WeakMap<Surface, Plane[]>();

function planesOf(r: Surface): Plane[] {
  const hit = planes.get(r);
  if (hit) return hit;
  const out = r.result.ok ? r.result.roof.faces.flatMap((f) => plane(f) ?? []) : [];
  planes.set(r, out);
  return out;
}

function plane(f: RoofFace): Plane | undefined {
  const loop = f.loops[0] ?? [];
  let [nx, ny, nz] = [0, 0, 0];
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length] as P3;
    nx += (p[1] - q[1]) * (p[2] + q[2]);
    ny += (p[2] - q[2]) * (p[0] + q[0]);
    nz += (p[0] - q[0]) * (p[1] + q[1]);
  });
  const l = Math.hypot(nx, ny, nz);
  if (!l || nz / l < 0.01) return undefined; // it's upright
  const p = loop[0] as P3;
  const [b, c] = [-nx / nz, -ny / nz];
  return {
    a: p[2] - b * p[0] - c * p[1],
    b,
    c,
    loops: f.loops.map((l) => l.map(([x, y]): P2 => [x, y])),
  };
}

const within = (p: P2, loops: readonly P2[][]) =>
  loops.reduce((n, l) => n + (inPolygon(p, l) ? 1 : 0), 0) % 2 === 1;

const height = (s: Plane, p: P2) => s.a + s.b * p[0] + s.c * p[1];

/** How high the top of a roof is over a point, if it's over it. */
export function roofHeight(r: Surface, p: P2): number | undefined {
  const at = planesOf(r).filter((s) => within(p, s.loops));
  return at.length ? Math.max(...at.map((s) => height(s, p))) : undefined;
}

const LOW = 0.05;

/** Where a line, from 0 to 1, enters and leaves an area. */
function crossings([a, b]: Line, loops: readonly P2[][]): number[] {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  return loops.flatMap((loop) =>
    loop.flatMap((p, i) => {
      const q = loop[(i + 1) % loop.length] as P2;
      const [ex, ey] = [q[0] - p[0], q[1] - p[1]];
      const d = dx * ey - dy * ex;
      if (Math.abs(d) < 1e-9) return [];
      const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / d;
      const s = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / d;
      return t > 0 && t < 1 && s > -1e-9 && s < 1 + 1e-9 ? [t] : [];
    }),
  );
}

const at = ([a, b]: Line, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The parts of a line for which something holds, given all the places where that can change. */
function parts(line: Line, stops: readonly number[], keep: (p: P2) => boolean): Line[] {
  const all = [0, ...[...stops].sort((a, b) => a - b), 1];
  const length = Math.hypot(line[1][0] - line[0][0], line[1][1] - line[0][1]);
  const out: Line[] = [];
  let from: number | undefined;
  const end = (to: number) => {
    if (from !== undefined) out.push([at(line, from), at(line, to)]);
    from = undefined;
  };
  for (let i = 1; i < all.length; i++) {
    const [t0, t1] = [all[i - 1] as number, all[i] as number];
    if ((t1 - t0) * length < 0.01) continue;
    if (keep(at(line, (t0 + t1) / 2))) from ??= t0;
    else end(t0);
  }
  end(1);
  return out;
}

/** The parts of a line in an area. */
export const clipLine = (line: Line, loops: readonly P2[][]): Line[] =>
  parts(line, crossings(line, loops), (p) => within(p, loops));

/** The parts of a line on a roof that no other roof hides from above. */
function seen(line: readonly [P3, P3], others: readonly Surface[]): Line[] {
  const flat: Line = [
    [line[0][0], line[0][1]],
    [line[1][0], line[1][1]],
  ];
  const [z0, z1] = [line[0][2], line[1][2]];
  const stops: number[] = [];
  for (const o of others)
    for (const s of planesOf(o)) {
      stops.push(...crossings(flat, s.loops));
      const [d0, d1] = [height(s, flat[0]) - z0, height(s, flat[1]) - z1];
      if (d0 * d1 < 0) stops.push(d0 / (d0 - d1));
    }
  const length = Math.hypot(flat[1][0] - flat[0][0], flat[1][1] - flat[0][1]) || 1;
  return parts(flat, stops, (p) => {
    const t = Math.hypot(p[0] - flat[0][0], p[1] - flat[0][1]) / length;
    return !others.some((o) => (roofHeight(o, p) ?? -1e9) > z0 + (z1 - z0) * t + LOW);
  });
}

/** Where the surfaces of two roofs cross, unless that's under a third one. */
function valleys(r: Surface, s: Surface, others: readonly Surface[]): Line[] {
  const out: Line[] = [];
  for (const f of planesOf(r))
    for (const g of planesOf(s)) {
      const [a, b, c] = [f.a - g.a, f.b - g.b, f.c - g.c];
      const l = b * b + c * c;
      if (l < 1e-9) continue;
      const p: P2 = [(-a * b) / l, (-a * c) / l];
      const k = 1e5 / Math.sqrt(l);
      const line: Line = [
        [p[0] - c * k, p[1] + b * k],
        [p[0] + c * k, p[1] - b * k],
      ];
      const on = ([x, y]: P2): P3 => [x, y, height(f, [x, y])];
      for (const part of clipLine(line, f.loops))
        for (const [p, q] of clipLine(part, g.loops)) out.push(...seen([on(p), on(q)], others));
    }
  return out;
}

export interface RoofLines {
  eaves: Line[];
  /** Ridges, hips and valleys. */
  folds: Line[];
}

export function roofLines(r: Surface, all: readonly Surface[]): RoofLines {
  if (!r.result.ok) return { eaves: [], folds: [] };
  const others = all.filter((o) => o !== r && o.result.ok);
  const sides = new Map<string, { line: [P3, P3]; faces: number }>();
  const name = (p: P3) => `${Math.round(p[0] * 20)},${Math.round(p[1] * 20)}`;
  for (const f of r.result.roof.faces) {
    if (!f.speed && f.edge !== -2) continue;
    for (const loop of f.loops)
      loop.forEach((a, i) => {
        const b = loop[(i + 1) % loop.length] as P3;
        const key = [name(a), name(b)].sort().join("|");
        const old = sides.get(key);
        if (old) old.faces++;
        else sides.set(key, { line: [a, b], faces: 1 });
      });
  }
  const lines = [...sides.values()];
  const pick = (folds: boolean) =>
    lines.flatMap((l) => (l.faces > 1 === folds ? seen(l.line, others) : []));
  // Each pair once: with the first of the two.
  const after = all.slice(all.indexOf(r) + 1).filter((o) => o.result.ok);
  return {
    eaves: pick(false),
    folds: [
      ...pick(true),
      ...after.flatMap((o) =>
        valleys(
          r,
          o,
          others.filter((x) => x !== o),
        ),
      ),
    ],
  };
}

/** Surfaces, each with the height that counts on it. */
type Marked = readonly { surface: Surface; z: number }[];

const above = (list: Marked, p: P2, but?: Surface) =>
  list.some((o) => o.surface !== but && (roofHeight(o.surface, p) ?? -1e9) > o.z + LOW);

/** In an area, the lines beyond which the surfaces are higher than that. */
export const contours = (list: Marked, loops: readonly P2[][]): Line[] =>
  list.flatMap(({ surface, z }) =>
    planesOf(surface).flatMap((s) => {
      const l = s.b * s.b + s.c * s.c;
      if (l < 1e-9) return [];
      const k = 1e5 / Math.sqrt(l);
      const p: P2 = [((z - s.a) * s.b) / l, ((z - s.a) * s.c) / l];
      const line: Line = [
        [p[0] - s.c * k, p[1] + s.b * k],
        [p[0] + s.c * k, p[1] - s.b * k],
      ];
      return clipLine(line, s.loops)
        .flatMap((part) => clipLine(part, loops))
        .flatMap((part) =>
          parts(
            part,
            list.flatMap((o) =>
              o.surface === surface
                ? []
                : planesOf(o.surface).flatMap((q) => [
                    ...crossings(part, q.loops),
                    ...at0(part, (x) => height(q, x) - o.z),
                  ]),
            ),
            (x) => !above(list, x, surface),
          ),
        );
    }),
  );

/** Where something that changes evenly along a line is nothing. */
function at0(line: Line, f: (p: P2) => number): number[] {
  const [a, b] = [f(line[0]), f(line[1])];
  return a * b < 0 ? [a / (a - b)] : [];
}

/** How much of an area has a surface over it that's higher than that. */
export function areaAbove(list: Marked, loops: readonly P2[][]): number {
  // In strips that run up the slopes: over a rectangular room that's exact.
  const slopes = list.flatMap((o) => planesOf(o.surface));
  const across = slopes.reduce((n, s) => n + Math.abs(s.c) - Math.abs(s.b), 0) > 0 ? 1 : 0;
  const all = loops.flat();
  const ends = (axis: 0 | 1) => {
    const v = all.map((p) => p[axis]);
    return [Math.min(...v), Math.max(...v)] as const;
  };
  const [y0, y1] = ends(across ? 0 : 1);
  const [x0, x1] = ends(across);
  const n = Math.max(1, Math.ceil((y1 - y0) / 2));
  const step = (y1 - y0) / n;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const y = y0 + (i + 0.5) * step;
    const line: Line = across
      ? [
          [y, x0 - 1],
          [y, x1 + 1],
        ]
      : [
          [x0 - 1, y],
          [x1 + 1, y],
        ];
    const stops = list.flatMap((o) =>
      planesOf(o.surface).flatMap((q) => [
        ...crossings(line, q.loops),
        ...at0(line, (x) => height(q, x) - o.z),
      ]),
    );
    for (const [a, b] of parts(
      line,
      [...stops, ...crossings(line, loops)],
      (p) => within(p, loops) && above(list, p),
    ))
      sum += (b[across] - a[across]) * step;
  }
  return sum;
}
