/**
 * The traffic map (design §11) [FLOW-04]: every time a routine goes by adds to the floor near its
 * way, less the farther off. Lines of equal traffic around that make bands: a busier way's are
 * wider, and there are more of them.
 */

import type { P2 } from "../derive/wallGraph.ts";
import { cellAt, type Sheet, type WalkGrid } from "./grid.ts";
import type { Route } from "./route.ts";

/** How far to the side a way counts, in inches. */
const SIDE = 26;
/** Times a week, from the quiet to the busy. */
export const BUSY = [0.5, 4, 12, 24] as const;

export interface TrafficBand {
  /** Its place in `BUSY`. */
  busy: number;
  /** In the coordinates of the sheet. */
  loops: P2[][];
}
/** By sheet of the walk grid. */
export type Traffic = Map<number, TrafficBand[]>;

export function trafficMap(
  g: WalkGrid,
  routes: readonly { route: Route; times: number }[],
): Traffic {
  const fields = new Map<number, Float32Array>();
  for (const { route, times } of routes) {
    const cells = new Map<number, number[]>();
    route.points.forEach((a, n) => {
      const b = route.points[n + 1];
      const s = g.sheets[a.sheet] as Sheet;
      const end = b && b.sheet === a.sheet ? b : a;
      const steps = Math.max(1, Math.ceil((Math.hypot(end.x - a.x, end.y - a.y) / s.cell) * 2));
      const list = cells.get(a.sheet) ?? [];
      cells.set(a.sheet, list);
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const i = cellAt(s, [a.x + (end.x - a.x) * t, a.y + (end.y - a.y) * t]);
        if (i >= 0) list.push(i);
      }
    });
    for (const [n, list] of cells) {
      const s = g.sheets[n] as Sheet;
      const field = fields.get(n) ?? new Float32Array(s.floor.length);
      fields.set(n, field);
      for (const [i, d] of nearby(s, list))
        field[i] = (field[i] as number) + times * (1 - d / SIDE);
    }
  }
  const out: Traffic = new Map();
  for (const [n, field] of fields) {
    const s = g.sheets[n] as Sheet;
    const bands = BUSY.flatMap((least, busy) => {
      const loops = contours(s, field, least);
      return loops.length ? [{ busy, loops }] : [];
    });
    if (bands.length) out.set(n, bands);
  }
  return out;
}

/** The cells beside a way with how far off they are. It spreads over the floor, not through walls. */
function nearby(s: Sheet, path: readonly number[]): Map<number, number> {
  const from = new Map<number, number>();
  const off = new Map<number, number>();
  for (const i of path) {
    from.set(i, i);
    off.set(i, 0);
  }
  let ring = [...off.keys()];
  while (ring.length) {
    const next = new Set<number>();
    for (const i of ring) {
      const [c, r] = [i % s.cols, Math.floor(i / s.cols)];
      const o = from.get(i) as number;
      const [oc, or] = [o % s.cols, Math.floor(o / s.cols)];
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const [x, y] = [c + dc, r + dr];
          if (x < 0 || y < 0 || x >= s.cols || y >= s.rows) continue;
          const j = y * s.cols + x;
          if (Number.isNaN(s.floor[j])) continue;
          const d = Math.hypot(x - oc, y - or) * s.cell;
          if (d >= SIDE || d >= (off.get(j) ?? SIDE) - 1e-6) continue;
          off.set(j, d);
          from.set(j, o);
          next.add(j);
        }
    }
    ring = [...next];
  }
  return off;
}

/** Closed lines around all that's at least so much, with that to their left. */
export function contours(
  s: Pick<Sheet, "cols" | "rows" | "x" | "y" | "cell">,
  field: Float32Array,
  least: number,
): P2[][] {
  const { cols, rows, cell } = s;
  const at = (c: number, r: number) =>
    c < 0 || r < 0 || c >= cols || r >= rows ? 0 : (field[r * cols + c] as number);
  const wide = cols + 2;
  // Lines cross the edges between cells' middles. Each edge has a number.
  const edge = (c: number, r: number, up: 0 | 1) => 2 * ((r + 1) * wide + c + 1) + up;
  const next = new Map<number, number>();
  for (let r = -1; r < rows; r++)
    for (let c = -1; c < cols; c++) {
      const v = [at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)].map((x) => x >= least);
      if (v[0] === v[1] && v[1] === v[2] && v[2] === v[3]) continue;
      const edges = [edge(c, r, 0), edge(c + 1, r, 1), edge(c, r + 1, 0), edge(c, r, 1)];
      for (let k = 0; k < 4; k++) {
        if (!v[k] || v[(k + 1) % 4]) continue;
        // Out here, and back in at the next place around.
        let m = (k + 1) % 4;
        while (v[m] || !v[(m + 1) % 4]) m = (m + 1) % 4;
        next.set(edges[k] as number, edges[m] as number);
      }
    }
  const point = (e: number): P2 => {
    const up = e % 2;
    const n = (e - up) / 2;
    const [c, r] = [(n % wide) - 1, Math.floor(n / wide) - 1];
    const [a, b] = [at(c, r), up ? at(c, r + 1) : at(c + 1, r)];
    const t = (least - a) / (b - a);
    return [s.x + (c + 0.5 + (up ? 0 : t)) * cell, s.y + (r + 0.5 + (up ? t : 0)) * cell];
  };
  const loops: P2[][] = [];
  for (const start of [...next.keys()]) {
    const loop: P2[] = [];
    for (let e: number | undefined = start; e !== undefined && next.has(e); ) {
      loop.push(point(e));
      const to = next.get(e) as number;
      next.delete(e);
      e = to;
    }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}
