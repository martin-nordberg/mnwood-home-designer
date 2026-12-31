/** Routes through the walk grid, and walking about in it (design §10.5, §11) [FLOW-01, VIEW-12]. */

import { fromSite } from "../derive/section.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import type { BuildingId, LevelId, OpeningId } from "../model/types.ts";
import { BODY, cellAt, cellMiddle, heightAt, type Sheet, STEP, type WalkGrid } from "./grid.ts";

/** Somewhere one stands, in the site. */
export interface Spot {
  sheet: number;
  x: number;
  y: number;
}

export interface Route {
  points: Spot[];
  /** Inches, along the slope of the stairs. */
  length: number;
  doors: { building: BuildingId; level: LevelId; id: OpeningId }[];
}

/** People keep this far from walls where they can. */
const EASY = 20;

const wide = (s: Sheet, i: number) => (s.clear[i] as number) >= BODY;

/** The nearest place to stand to a point in the site, at about its height. */
export function spotNear(g: WalkGrid, p: P2, z?: number, reach = 72): Spot | undefined {
  let best: Spot | undefined;
  let least = Number.POSITIVE_INFINITY;
  // On open floor it's in the same room, not behind the nearest wall.
  for (const [n, s] of g.sheets.entries()) {
    if (s.kind === "stair") continue;
    const i = cellAt(s, p);
    if (i < 0 || Number.isNaN(s.floor[i])) continue;
    if (z !== undefined && Math.abs((s.floor[i] as number) + s.place.floorZ - z) > STEP) continue;
    const k = around(s, i, reach);
    if (k === undefined) continue;
    const [x, y] = cellMiddle(s, k);
    const d = Math.hypot(x - p[0], y - p[1]);
    if (d >= least) continue;
    least = d;
    best = { sheet: n, x, y };
  }
  if (best) return best;
  for (const [n, s] of g.sheets.entries()) {
    const [x, y] = fromSite(s.place, p);
    const [c0, r0] = [(x - s.x) / s.cell - 0.5, (y - s.y) / s.cell - 0.5];
    const k = Math.ceil(reach / s.cell);
    for (let r = Math.max(0, Math.round(r0) - k); r <= Math.min(s.rows - 1, r0 + k); r++)
      for (let c = Math.max(0, Math.round(c0) - k); c <= Math.min(s.cols - 1, c0 + k); c++) {
        const i = r * s.cols + c;
        if (!wide(s, i)) continue;
        const up = z === undefined ? 0 : Math.abs((s.floor[i] as number) + s.place.floorZ - z);
        if (up > 40) continue;
        // A stair's sheet covers some of the floor: that's the floor's.
        const d = Math.hypot(c - c0, r - r0) * s.cell + 4 * up + (s.kind === "stair" ? 0.1 : 0);
        if (d >= least || d > reach + 160) continue;
        least = d;
        const [mx, my] = cellMiddle(s, i);
        best = { sheet: n, x: mx, y: my };
      }
  }
  return best;
}

/** The first cell with room for a body that one gets to over open floor. */
function around(s: Sheet, start: number, reach: number): number | undefined {
  const seen = new Set([start]);
  const most = Math.ceil(reach / s.cell);
  let ring = [start];
  for (let step = 0; ring.length && step <= most; step++) {
    const next: number[] = [];
    let best: number | undefined;
    for (const i of ring) {
      if (wide(s, i) && (best === undefined || far(s, start, i) < far(s, start, best))) best = i;
      const [c, r] = [i % s.cols, Math.floor(i / s.cols)];
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const j = i + dr * s.cols + dc;
        if (c + dc < 0 || c + dc >= s.cols || r + dr < 0 || r + dr >= s.rows) continue;
        if (seen.has(j) || Number.isNaN(s.floor[j])) continue;
        seen.add(j);
        next.push(j);
      }
    }
    if (best !== undefined) return best;
    ring = next;
  }
  return undefined;
}

const far = (s: Sheet, i: number, j: number) =>
  Math.hypot((i % s.cols) - (j % s.cols), Math.floor(i / s.cols) - Math.floor(j / s.cols));

/** The farthest place to stand straight out from a point, before anything's in the way. */
export function standBeyond(s: Sheet, at: P2, u: P2, most: number): P2 | undefined {
  let found: P2 | undefined;
  for (let d = 0; d <= most; d += 1) {
    const p: P2 = [at[0] + u[0] * d, at[1] + u[1] * d];
    const i = cellAt(s, p);
    if (i < 0 || Number.isNaN(s.floor[i])) break;
    if (wide(s, i)) found = p;
  }
  return found;
}

/** The shortest easy way from one spot to another, pulled straight. */
export function findRoute(g: WalkGrid, from: Spot, to: Spot): Route | undefined {
  const starts: number[] = [];
  let total = 0;
  for (const s of g.sheets) {
    starts.push(total);
    total += s.floor.length;
  }
  const id = (n: number, i: number) => (starts[n] as number) + i;
  const [a, b] = [from, to].map((p) => {
    const i = cellAt(g.sheets[p.sheet] as Sheet, [p.x, p.y]);
    return i < 0 ? -1 : id(p.sheet, i);
  }) as [number, number];
  if (a < 0 || b < 0) return undefined;
  const links = new Map<number, number[]>();
  for (const l of g.links) {
    const k = id(l.from, l.cell);
    links.set(k, [...(links.get(k) ?? []), id(l.to, l.toCell)]);
  }
  const cost = new Float32Array(total).fill(Number.POSITIVE_INFINITY);
  const parent = new Int32Array(total).fill(-1);
  const done = new Uint8Array(total);
  const sheetOf = (k: number) => {
    let n = starts.length - 1;
    while ((starts[n] as number) > k) n--;
    return n;
  };
  const heap = new Heap();
  const ahead = (n: number, i: number) => {
    const [x, y] = cellMiddle(g.sheets[n] as Sheet, i);
    return Math.hypot(x - to.x, y - to.y) * 0.999;
  };
  cost[a] = 0;
  heap.push(a, 0);
  while (heap.size) {
    const k = heap.pop();
    if (done[k]) continue;
    done[k] = 1;
    if (k === b) break;
    const n = sheetOf(k);
    const s = g.sheets[n] as Sheet;
    const i = k - (starts[n] as number);
    const here = cost[k] as number;
    for (const next of links.get(k) ?? []) {
      if (done[next] || here + 1 >= (cost[next] as number)) continue;
      cost[next] = here + 1;
      parent[next] = k;
      const m = sheetOf(next);
      heap.push(next, here + 1 + ahead(m, next - (starts[m] as number)));
    }
    const [c, r] = [i % s.cols, Math.floor(i / s.cols)];
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        if ((!dr && !dc) || c + dc < 0 || c + dc >= s.cols || r + dr < 0 || r + dr >= s.rows)
          continue;
        const j = i + dr * s.cols + dc;
        const next = k - i + j;
        if (done[next] || !wide(s, j)) continue;
        if (Math.abs((s.floor[j] as number) - (s.floor[i] as number)) > STEP) continue;
        const tight = Math.max(0, 1 - (s.clear[j] as number) / EASY);
        const sum = here + s.cell * (dr && dc ? Math.SQRT2 : 1) * (1 + 1.5 * tight);
        if (sum >= (cost[next] as number)) continue;
        cost[next] = sum;
        parent[next] = k;
        heap.push(next, sum + ahead(n, j));
      }
  }
  if (!done[b]) return undefined;

  const cells: { n: number; i: number }[] = [];
  for (let k = b; k >= 0; k = parent[k] as number) {
    const n = sheetOf(k);
    cells.unshift({ n, i: k - (starts[n] as number) });
  }
  const points: Spot[] = [];
  const legs = Map.groupBy(
    cells.map((c, i) => ({ ...c, leg: i })),
    // A leg is a stretch in one sheet.
    (() => {
      let leg = 0;
      let last: number | undefined;
      return (c: { n: number }) => {
        if (last !== undefined && c.n !== last) leg++;
        last = c.n;
        return leg;
      };
    })(),
  );
  for (const [, leg] of legs) {
    const n = (leg[0] as { n: number }).n;
    points.push(
      ...straight(
        g.sheets[n] as Sheet,
        leg.map((c) => c.i),
      ).map((p) => ({ sheet: n, x: p[0], y: p[1] })),
    );
  }
  points[0] = from;
  points[points.length - 1] = to;
  return { points, ...along(g, points) };
}

/** Leaves out the turns that a straight line can do without, in as much room. */
function straight(s: Sheet, cells: number[]): P2[] {
  const at = cells.map((i) => cellMiddle(s, i));
  const out: P2[] = [];
  let i = 0;
  while (i < cells.length) {
    out.push(at[i] as P2);
    if (i === cells.length - 1) break;
    let j = i + 1;
    let room = Number.POSITIVE_INFINITY;
    // Far ones first would be better, but a line that's blocked once seldom opens up again.
    let misses = 0;
    for (let k = i + 1; k < cells.length && misses < 40; k++) {
      room = Math.min(room, s.clear[cells[k] as number] as number);
      if (sees(s, at[i] as P2, at[k] as P2, Math.max(BODY, Math.min(EASY, room) - 2))) {
        j = k;
        misses = 0;
      } else misses++;
    }
    i = j;
  }
  return out;
}

function sees(s: Sheet, a: P2, b: P2, room: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (s.cell * 0.7)));
  let last = Number.NaN;
  for (let i = 0; i <= n; i++) {
    const k = cellAt(s, [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
    if (k < 0 || (s.clear[k] as number) < room) return false;
    const z = s.floor[k] as number;
    if (Math.abs(z - last) > STEP) return false;
    last = z;
  }
  return true;
}

function along(g: WalkGrid, points: readonly Spot[]): Omit<Route, "points"> {
  let length = 0;
  const doors: Route["doors"] = [];
  points.forEach((p, i) => {
    const q = points[i + 1];
    const s = g.sheets[p.sheet] as Sheet;
    if (!q) return;
    const flat = Math.hypot(q.x - p.x, q.y - p.y);
    if (q.sheet !== p.sheet) {
      length += flat;
      return;
    }
    // Outdoor steps go on through the door that they lead to.
    const ways =
      s.kind === "stair"
        ? (g.sheets.find(
            (l) => l.kind === "level" && l.building === s.building && l.level === s.level,
          )?.doors ?? [])
        : s.doors;
    const n = Math.max(1, Math.ceil(flat / 3));
    let last = heightAt(s, [p.x, p.y]);
    for (let k = 1; k <= n; k++) {
      const at: P2 = [p.x + ((q.x - p.x) * k) / n, p.y + ((q.y - p.y) * k) / n];
      const z = heightAt(s, at);
      length += Math.hypot(flat / n, z - last);
      last = z;
      const own = ways.length ? fromSite(s.place, at) : at;
      for (const d of ways)
        if (doors.at(-1)?.id !== d.id && inPolygon(own, d.outline) && s.building && s.level)
          doors.push({ building: s.building, level: s.level, id: d.id });
    }
  });
  return { length, doors };
}

/** Ways round what's in the way, in degrees. */
const TURNS = [0, 20, -20, 40, -40, 60, -60, 78, -78];
/** On stairs one goes nearer to the sides. */
const ON_STAIRS = 5;

/** A short step, or as much of it as the walls allow; onto stairs and through doors. */
export function walk(g: WalkGrid, at: Spot, dx: number, dy: number): Spot {
  const now = g.sheets[at.sheet];
  if (!now) return at;
  const z = heightAt(now, [at.x, at.y]);
  const room = (n: number, p: P2) => {
    const s = g.sheets[n] as Sheet;
    const i = cellAt(s, p);
    if (i < 0 || Number.isNaN(s.floor[i])) return -1;
    if (!Number.isNaN(z) && Math.abs((s.floor[i] as number) + s.place.floorZ - z) > STEP) return -1;
    return (s.clear[i] as number) - (s.kind === "stair" ? ON_STAIRS : BODY);
  };
  const before = room(at.sheet, [at.x, at.y]);
  // Those that share this place, and this one first.
  const others = g.sheets.map((_, n) => n).filter((n) => n !== at.sheet);
  for (const turn of TURNS) {
    const a = (turn * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const p: P2 = [at.x + (dx * c - dy * s) * c, at.y + (dx * s + dy * c) * c];
    const mine = room(at.sheet, p);
    // Out of a tight spot, any way that isn't tighter will do.
    if (mine >= 0 || (before < 0 && mine > before && mine > -BODY))
      return { sheet: at.sheet, x: p[0], y: p[1] };
    for (const n of others) if (room(n, p) >= 0) return { sheet: n, x: p[0], y: p[1] };
  }
  return at;
}

class Heap {
  private keys: number[] = [];
  private costs: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, cost: number): void {
    const { keys, costs } = this;
    let i = keys.length;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if ((costs[up] as number) <= cost) break;
      keys[i] = keys[up] as number;
      costs[i] = costs[up] as number;
      i = up;
    }
    keys[i] = key;
    costs[i] = cost;
  }

  pop(): number {
    const { keys, costs } = this;
    const top = keys[0] as number;
    const key = keys.pop() as number;
    const cost = costs.pop() as number;
    const n = keys.length;
    if (!n) return top;
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= n) break;
      if (k + 1 < n && (costs[k + 1] as number) < (costs[k] as number)) k++;
      if ((costs[k] as number) >= cost) break;
      keys[i] = keys[k] as number;
      costs[i] = costs[k] as number;
      i = k;
    }
    keys[i] = key;
    costs[i] = cost;
    return top;
  }
}
