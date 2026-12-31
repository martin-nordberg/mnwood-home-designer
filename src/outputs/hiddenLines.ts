/**
 * Clean lines for an elevation (design §10.7) [OUT-01]: the edges that can be seen from one
 * direction, without perspective. Each edge starts whole, and every face in front of it takes away
 * the stretch it covers. Most edges of a house are indoors, and the first wall or two in front of
 * them takes away all of it, so that's quick. Glass covers what's behind it, as in builders'
 * drawings.
 */

export type V3 = readonly [number, number, number];

export interface LinePart {
  /** Triangles, corner by corner. */
  positions: Float32Array;
  /** Edges, end by end. None for glass. */
  edges?: Float32Array;
  /** To the world, column by column. */
  matrix: ArrayLike<number>;
}

export interface LineView {
  right: V3;
  up: V3;
  /** The way the view looks. */
  dir: V3;
  /** Cut away: what's nearer than this along `dir`, for a wall from inside its room [VIEW-03]. */
  from?: number;
  /** The part that's drawn, along the right and up. */
  frame?: { x: readonly [number, number]; y: readonly [number, number] };
}

/** Four numbers a line: both ends, along the view's right and up. */
export type Lines = Float32Array;

/** A face has to be this much nearer to cover an edge, in inches: its own faces don't. */
const NEAR = 0.05;
const SLACK = 1e-6;
/** Lines closer together than this are one. */
const SAME = 0.02;
/** Leftovers shorter than this are of no use, such as what shows through the crack of a door. */
const SHORT = 0.25;

export function hiddenLines(parts: readonly LinePart[], view: LineView): Lines {
  // Everything in the view's own terms: right, up, and toward the viewer.
  const rows = [view.right, view.up, view.dir.map((v) => -v) as unknown as V3];
  const seen = (m: ArrayLike<number>, from: Float32Array): Float64Array => {
    // The two steps in one.
    const k = rows.map((r) =>
      [0, 4, 8, 12].map(
        (c) => r[0] * (m[c] as number) + r[1] * (m[c + 1] as number) + r[2] * (m[c + 2] as number),
      ),
    ) as [number, number, number, number][];
    const out = new Float64Array(from.length);
    for (let i = 0; i < from.length; i += 3) {
      const [x, y, z] = [from[i] as number, from[i + 1] as number, from[i + 2] as number];
      for (let a = 0; a < 3; a++) {
        const r = k[a] as [number, number, number, number];
        out[i + a] = r[0] * x + r[1] * y + r[2] * z + r[3];
      }
    }
    return out;
  };

  const front0 = view.from === undefined ? Infinity : -view.from;
  const { frame } = view;
  // Faces toward the viewer. Everything is solid, so the others can't cover more than these do.
  const tris: number[] = [];
  const edges: number[] = [];
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const part of parts) {
    const p = seen(part.matrix, part.positions);
    for (let i = 0; i < p.length; i += 9) {
      const [ax, ay] = [p[i] as number, p[i + 1] as number];
      const [bx, by] = [p[i + 3] as number, p[i + 4] as number];
      const [cx, cy] = [p[i + 6] as number, p[i + 7] as number];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (area < 1e-6) continue;
      const near = Math.max(p[i + 2] as number, p[i + 5] as number, p[i + 8] as number);
      if (near > front0) {
        const corners = [0, 3, 6].map((k) => p.slice(i + k, i + k + 3) as unknown as V3);
        const c = behind(corners, front0);
        for (let k = 1; k + 1 < c.length; k++)
          tris.push(...(c[0] as V3), ...(c[k] as V3), ...(c[k + 1] as V3));
        if (c.length < 3) continue;
      } else for (let j = 0; j < 9; j++) tris.push(p[i + j] as number);
      x0 = Math.min(x0, ax, bx, cx);
      x1 = Math.max(x1, ax, bx, cx);
      y0 = Math.min(y0, ay, by, cy);
      y1 = Math.max(y1, ay, by, cy);
    }
    if (!part.edges) continue;
    const list = seen(part.matrix, part.edges);
    for (let i = 0; i < list.length; i += 6) {
      const ends = clipped(
        list.slice(i, i + 3) as unknown as V3,
        list.slice(i + 3, i + 6) as unknown as V3,
        [
          [2, front0 + 1e-3, -1],
          ...(frame
            ? ([
                [0, frame.x[0], 1],
                [0, frame.x[1], -1],
                [1, frame.y[0], 1],
                [1, frame.y[1], -1],
              ] as const)
            : []),
        ],
      );
      if (ends) edges.push(...ends[0], ...ends[1]);
    }
  }
  if (!edges.length) return new Float32Array();

  // Which faces are over each square of the view.
  const count = tris.length / 9;
  const size = Math.max((x1 - x0) / 160, (y1 - y0) / 160, 1);
  const [wide, high] = [Math.floor((x1 - x0) / size) + 1, Math.floor((y1 - y0) / size) + 1];
  const cells: number[][] = Array.from({ length: wide * high }, () => []);
  const at = (v: number, from: number, n: number) =>
    Math.max(0, Math.min(n - 1, Math.floor((v - from) / size)));
  const front = new Float64Array(count);
  const span = (t: number, k: number) => {
    const [a, b, c] = [tris[t * 9 + k], tris[t * 9 + 3 + k], tris[t * 9 + 6 + k]] as [
      number,
      number,
      number,
    ];
    return [Math.min(a, b, c), Math.max(a, b, c)] as const;
  };
  for (let t = 0; t < count; t++) {
    front[t] = span(t, 2)[1];
    const [[a, b], [c, d]] = [span(t, 0), span(t, 1)];
    for (let j = at(c, y0, high); j <= at(d, y0, high); j++)
      for (let i = at(a, x0, wide); i <= at(b, x0, wide); i++)
        (cells[j * wide + i] as number[]).push(t);
  }
  // The nearest first: those are the outer walls and the roof.
  for (const c of cells) c.sort((a, b) => (front[b] as number) - (front[a] as number));

  const found: number[] = [];
  const last = new Int32Array(count).fill(-1);
  for (let e = 0; e < edges.length; e += 6) {
    const [ax, ay, az, bx, by, bz] = edges.slice(e, e + 6) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const long = Math.hypot(bx - ax, by - ay);
    if (long < SHORT) continue; // end-on
    let left: [number, number][] = [[0, 1]];
    const back = Math.min(az, bz) + NEAR;
    const steps = Math.max(1, Math.ceil((2 * long) / size));
    const look = (i: number, j: number) => {
      for (const t of cells[j * wide + i] as number[]) {
        if ((front[t] as number) <= back || !left.length) break; // the rest is farther still
        if (last[t] === e) continue;
        last[t] = e;
        const cover = covered(tris, t * 9, ax, ay, az, bx, by, bz);
        if (cover) left = without(left, cover);
      }
    };
    let [i, j] = [-1, -1];
    for (let s = 0; s <= steps && left.length; s++) {
      const k = s / steps;
      const [m, n] = [at(ax + (bx - ax) * k, x0, wide), at(ay + (by - ay) * k, y0, high)];
      if (m === i && n === j) continue;
      // Half a square at a time, it can still pass through the corner of another one.
      if (i >= 0 && m !== i && n !== j) {
        look(i, n);
        look(m, j);
      }
      [i, j] = [m, n];
      look(i, j);
    }
    for (const [s, t] of left)
      if ((t - s) * long >= SHORT)
        found.push(ax + (bx - ax) * s, ay + (by - ay) * s, ax + (bx - ax) * t, ay + (by - ay) * t);
  }
  return joined(found);
}

/** The part of a shape that's no nearer than this. */
function behind(points: readonly V3[], most: number): V3[] {
  const out: V3[] = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] as V3;
    if (p[2] <= most) out.push(p);
    if (p[2] <= most !== q[2] <= most) {
      const t = (most - p[2]) / (q[2] - p[2]);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, most]);
    }
  });
  return out;
}

/** What's left of a line after cuts, each square to an axis: which side of it stays. */
function clipped(
  a: V3,
  b: V3,
  cuts: readonly (readonly [axis: number, at: number, side: 1 | -1])[],
): [V3, V3] | undefined {
  let [from, to] = [0, 1];
  for (const [axis, at, side] of cuts) {
    if (!Number.isFinite(at)) continue;
    const [p, q] = [((a[axis] as number) - at) * side, ((b[axis] as number) - at) * side];
    if (p < 0 && q < 0) return undefined;
    if (p < 0) from = Math.max(from, p / (p - q));
    else if (q < 0) to = Math.min(to, p / (p - q));
  }
  if (from >= to) return undefined;
  const on = (t: number): V3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  return [on(from), on(to)];
}

/** The part of a line that a triangle is in front of. */
function covered(
  tris: readonly number[],
  t: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): readonly [number, number] | undefined {
  let [from, to] = [0, 1];
  const cut = (a: number, b: number): boolean => {
    // Only where a value that goes from a to b isn't below zero.
    if (a < 0 && b < 0) return false;
    if (a < 0) from = Math.max(from, a / (a - b));
    else if (b < 0) to = Math.min(to, a / (a - b));
    return from < to;
  };
  const [px, py, pz] = [tris[t], tris[t + 1], tris[t + 2]] as [number, number, number];
  const [qx, qy, qz] = [tris[t + 3], tris[t + 4], tris[t + 5]] as [number, number, number];
  const [rx, ry, rz] = [tris[t + 6], tris[t + 7], tris[t + 8]] as [number, number, number];
  // Inside each side. It counts as inside on a side, or lines would show through where two
  // triangles of a wall meet.
  const side = (x: number, y: number, x1: number, y1: number, x2: number, y2: number) =>
    ((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) / Math.hypot(x2 - x1, y2 - y1) + SLACK;
  if (!cut(side(ax, ay, px, py, qx, qy), side(bx, by, px, py, qx, qy))) return undefined;
  if (!cut(side(ax, ay, qx, qy, rx, ry), side(bx, by, qx, qy, rx, ry))) return undefined;
  if (!cut(side(ax, ay, rx, ry, px, py), side(bx, by, rx, ry, px, py))) return undefined;
  // And farther away than its face.
  const d = (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const [ux, uy] = [
    ((qz - pz) * (ry - py) - (rz - pz) * (qy - py)) / d,
    ((rz - pz) * (qx - px) - (qz - pz) * (rx - px)) / d,
  ];
  const over = (x: number, y: number, z: number) => pz + (x - px) * ux + (y - py) * uy - z - NEAR;
  if (!cut(over(ax, ay, az), over(bx, by, bz))) return undefined;
  return [from, to];
}

function without(
  all: readonly [number, number][],
  [from, to]: readonly [number, number],
): [number, number][] {
  const out: [number, number][] = [];
  for (const [s, t] of all) {
    if (t <= from || s >= to) out.push([s, t]);
    else {
      if (s < from) out.push([s, from]);
      if (t > to) out.push([to, t]);
    }
  }
  return out;
}

/** Lines that lie on each other, or go on where one stops, as one. */
function joined(found: readonly number[]): Lines {
  const rows = new Map<string, [number, number][]>();
  const lines: { ux: number; uy: number; off: number; spans: [number, number][] }[] = [];
  for (let i = 0; i < found.length; i += 4) {
    const [ax, ay, bx, by] = found.slice(i, i + 4) as [number, number, number, number];
    const l = Math.hypot(bx - ax, by - ay);
    let [ux, uy] = [(bx - ax) / l, (by - ay) / l];
    // One way for each direction: to the right, or straight up.
    if (ux < -1e-4 || (Math.abs(ux) <= 1e-4 && uy < 0)) [ux, uy] = [-ux, -uy];
    const off = uy * ax - ux * ay;
    const span: [number, number] = [ux * ax + uy * ay, ux * bx + uy * by].sort((p, q) => p - q) as [
      number,
      number,
    ];
    const key = `${Math.round(Math.atan2(uy, ux) * 2000)},${Math.round(off / SAME)}`;
    const spans = rows.get(key);
    if (spans) spans.push(span);
    else {
      const fresh = [span];
      rows.set(key, fresh);
      lines.push({ ux, uy, off, spans: fresh });
    }
  }
  const out: number[] = [];
  for (const { ux, uy, off, spans } of lines) {
    spans.sort((a, b) => a[0] - b[0]);
    const put = ([s, t]: [number, number]) =>
      out.push(ux * s + uy * off, uy * s - ux * off, ux * t + uy * off, uy * t - ux * off);
    let now = spans[0] as [number, number];
    for (const next of spans.slice(1)) {
      if (next[0] <= now[1] + SAME) now = [now[0], Math.max(now[1], next[1])];
      else {
        put(now);
        now = next;
      }
    }
    put(now);
  }
  return Float32Array.from(out);
}
