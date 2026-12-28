/**
 * The roof solver (design §8.1, §8.2) [ROOF-01, ROOF-02, ROOF-05, NFR-06].
 *
 * A roof edge is a line that moves inward as height rises, at some speed: 12/pitch for a slope, 0
 * for a gable or an edge against a wall. The solver sweeps the outline upward. The paths of its
 * corners are the hips, valleys and ridges, and each edge's track is its roof face (a weighted
 * straight skeleton).
 *
 * Between two events every corner moves in a straight line. An event is an edge shrinking to
 * nothing, a corner touching another edge, or a change of speed. At each one the outline is
 * rebuilt from its labelled segments: split where corners touch them, opposite overlaps cancelled
 * (that leaves a ridge), and loops traced again. Collapses, splits, ridges and any number of
 * simultaneous events therefore take the same path through the code.
 */

export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];

/** From height `z` up, the edge moves inward `speed` per unit of rise. */
export interface SpeedStep {
  z: number;
  speed: number;
}

export interface SolverEdge {
  /** Sorted by z. Below the first step the edge stands still. */
  steps: SpeedStep[];
}

export interface SolverInput {
  /** Counter-clockwise; edge i runs from point i to point i + 1. No repeated points. */
  outline: P2[];
  edges: SolverEdge[];
  /** Height the sweep starts at; the skirt below the eaves reaches down to it. */
  base: number;
  /** Stop here with a flat top. */
  cap?: number;
}

export interface RoofFace {
  /** Index of the outline edge; -1 for a step between neighbors in line, -2 for a flat top. */
  edge: number;
  /** Inward run per unit of rise: 0 for an upright face. */
  speed: number;
  /** Outer loop, then any holes, in 3-D. Counter-clockwise seen from outside. */
  loops: P3[][];
}

export type SolveResult =
  | { ok: true; faces: RoofFace[]; top: number }
  | { ok: false; reason: "open" | "failed"; message: string; edges: number[] };

/**
 * Two scales, far apart, on purpose. Inputs are rounded to GRID, and points closer than EPS are one
 * point. Two corners are then either the same or clearly apart. With features near the merge
 * distance, a merge can go either way in neighboring places, and the outline tears.
 */
export const GRID = 1 / 1024;
export const EPS = 1e-7;
/** Corners of finished faces are welded at this distance, still well below GRID. */
const WELD = 1e-4;
const ANGLE = 1e-10;
const onGrid = (x: number) => Math.round(x / GRID) * GRID;
const STEP = -1;
const TOP = -2;

type V = [number, number];
const sub = (a: P2, b: P2): V => [a[0] - b[0], a[1] - b[1]];
const cross = (a: P2, b: P2) => a[0] * b[1] - a[1] * b[0];
const dot = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1];
const len = (a: P2) => Math.hypot(a[0], a[1]);

interface Label {
  edge: number;
  /** Unit direction; the inside is to the left. */
  dir: V;
  steps: SpeedStep[];
}

/**
 * One directed side of the wavefront, as corner numbers from its start to its end. Corners in
 * between are where other corners touched it. Keeping them is what makes neighboring faces share
 * their corners exactly, with no tolerance involved.
 */
interface Side {
  chain: number[];
  label: Label;
}

/** A wavefront corner, its velocity, and the side leaving it. */
interface Corner {
  p: V;
  v: V;
  side: Side;
}

const speedAt = (l: Label, z: number) => {
  let s = 0;
  for (const st of l.steps) if (st.z <= z + 1e-9) s = st.speed;
  return s;
};

/** Points merged within EPS. */
class Points {
  readonly list: V[] = [];
  index(p: P2): number {
    for (let i = 0; i < this.list.length; i++) {
      const q = this.list[i] as V;
      if (Math.abs(q[0] - p[0]) < EPS && Math.abs(q[1] - p[1]) < EPS) return i;
    }
    this.list.push([p[0], p[1]]);
    return this.list.length - 1;
  }
}

interface Retraced {
  loops: Side[][];
  /** Each given side as it was split. */
  chains: number[][];
  /** Loops too thin to enclose anything. */
  slivers: Side[][];
}

/** Rebuild clean loops from the wavefront's sides: split, cancel, trace. */
function retrace(sides: { a: number; b: number; label: Label }[], pts: Points): Retraced {
  interface Piece {
    a: number;
    b: number;
    label: Label;
  }
  const at = (i: number) => pts.list[i] as V;
  let pieces: Piece[] = [];
  const chains = sides.map((s) => {
    if (s.a === s.b) return [s.a];
    // Split at every corner lying on the side.
    const a = at(s.a);
    const d = sub(at(s.b), a);
    const l = len(d);
    const on: { t: number; i: number }[] = [];
    for (let i = 0; i < pts.list.length; i++) {
      if (i === s.a || i === s.b) continue;
      const r = sub(at(i), a);
      const t = dot(r, d) / l;
      if (t > 0 && t < l && Math.abs(cross(d, r)) / l < EPS) on.push({ t, i });
    }
    on.sort((x, y) => x.t - y.t);
    const chain = [s.a, ...on.map((o) => o.i), s.b];
    for (let k = 1; k < chain.length; k++)
      pieces.push({ a: chain[k - 1] as number, b: chain[k] as number, label: s.label });
    return chain;
  });
  // Two pieces over each other in opposite directions enclose nothing: a ridge.
  const gone = new Set<Piece>();
  for (const p of pieces) {
    if (gone.has(p)) continue;
    const q = pieces.find((x) => !gone.has(x) && x.a === p.b && x.b === p.a);
    if (q) gone.add(p).add(q);
  }
  pieces = pieces.filter((p) => !gone.has(p));

  // Trace: at a corner with several ways out, turn as sharply left as possible, so that loops
  // that only touch come apart.
  const out = new Map<number, Piece[]>();
  for (const p of pieces) out.set(p.a, [...(out.get(p.a) ?? []), p]);
  const loops: Side[][] = [];
  const slivers: Side[][] = [];
  const used = new Set<Piece>();
  const dirOf = (p: Piece) => sub(at(p.b), at(p.a));
  for (const start of pieces) {
    if (used.has(start)) continue;
    const loop: Piece[] = [];
    let here: Piece | undefined = start;
    while (here) {
      used.add(here);
      loop.push(here);
      if (here.b === start.a) break;
      const d = dirOf(here);
      let best: Piece | undefined;
      let turn = Number.NEGATIVE_INFINITY;
      for (const n of out.get(here.b) ?? []) {
        if (used.has(n)) continue;
        const e = dirOf(n);
        const angle = Math.atan2(cross(d, e), dot(d, e));
        if (angle > turn) {
          turn = angle;
          best = n;
        }
      }
      here = best;
    }
    // Join pieces of one edge that follow each other.
    const joined: Side[] = [];
    for (const p of loop) {
      const last = joined[joined.length - 1];
      if (last?.label === p.label) last.chain.push(p.b);
      else joined.push({ chain: [p.a, p.b], label: p.label });
    }
    const first = joined[0] as Side;
    const last = joined[joined.length - 1] as Side;
    if (joined.length > 1 && first.label === last.label) {
      first.chain = [...last.chain, ...first.chain.slice(1)];
      joined.pop();
    }
    (joined.length < 3 ? slivers : loops).push(joined);
  }
  return { loops, chains, slivers };
}

/** Give every corner its velocity for the stretch starting at `z`. */
function corners(loop: Side[], pts: Points, z: number): Corner[] {
  const out: Corner[] = [];
  const n = loop.length;
  for (let i = 0; i < n; i++) {
    const prev = loop[(i + n - 1) % n] as Side;
    const next = loop[i] as Side;
    const start = next.chain[0] as number;
    const p = pts.list[start] as V;
    const d1 = prev.label.dir;
    const d2 = next.label.dir;
    const s1 = speedAt(prev.label, z);
    const s2 = speedAt(next.label, z);
    const n1: V = [-d1[1], d1[0]];
    const n2: V = [-d2[1], d2[0]];
    const c = cross(n1, n2);
    if (Math.abs(c) > ANGLE) {
      const v: V = [(s1 * n2[1] - s2 * n1[1]) / c, (n1[0] * s2 - n2[0] * s1) / c];
      out.push({ p, v, side: next });
    } else {
      // In line. With one speed the corner just rides along; with two, an upright step opens.
      if (Math.abs(s1 - s2) > 1e-12) {
        const toward = s2 > s1 ? 1 : -1;
        const step: Label = { edge: STEP, dir: [n1[0] * toward, n1[1] * toward], steps: [] };
        out.push({ p, v: [n1[0] * s1, n1[1] * s1], side: { chain: [start], label: step } });
      }
      out.push({ p, v: [n2[0] * s2, n2[1] * s2], side: next });
    }
  }
  return out;
}

/** The part of a face swept between two events. */
interface Strip {
  label: Label;
  speed: number;
  /** Corners, as numbers into the solver's list. */
  ids: number[];
}

export function solveRoof(raw: SolverInput): SolveResult {
  const outline = raw.outline.map(([x, y]) => [onGrid(x), onGrid(y)] as const);
  const n = outline.length;
  if (outline.some((p, i) => len(sub(outline[(i + 1) % n] as P2, p)) < GRID / 2))
    return { ok: false, reason: "failed", message: "An edge has no length.", edges: [] };
  const input: SolverInput = {
    ...raw,
    outline,
    base: onGrid(raw.base),
    cap: raw.cap === undefined ? undefined : onGrid(raw.cap),
    edges: raw.edges.map((e) => ({
      steps: e.steps.map((s) => ({ z: onGrid(s.z), speed: s.speed })),
    })),
  };
  const labels: Label[] = outline.map((p, i) => {
    const d = sub(outline[(i + 1) % n] as P2, p);
    const l = len(d);
    return {
      edge: i,
      dir: [d[0] / l, d[1] / l],
      steps: [...(input.edges[i]?.steps ?? [])].sort((a, b) => a.z - b.z),
    };
  });
  const breaks = labels.flatMap((l) => l.steps.map((s) => s.z));
  if (input.cap !== undefined) breaks.push(input.cap);

  /** Every corner of every level, in 3-D. */
  const verts: P3[] = [];
  const strips: Strip[] = [];
  /** Number a level's points into `verts`. */
  const level = (pts: Points, z: number) => {
    const first = verts.length;
    for (const p of pts.list) verts.push([p[0], p[1], z]);
    return first;
  };
  const fill = (loop: Side[], first: number, label: Label) =>
    strips.push({
      label,
      speed: speedAt(label, z),
      ids: loop.flatMap((s) => s.chain.slice(0, -1).map((i) => first + i)),
    });

  let z = input.base;
  let pts = new Points();
  const ring = outline.map((p) => pts.index(p));
  let { loops } = retrace(
    ring.map((a, i) => ({ a, b: ring[(i + 1) % n] as number, label: labels[i] as Label })),
    pts,
  );
  let first = level(pts, z);

  for (let guard = 0; loops.length > 0; guard++) {
    if (guard > 40 * n + 200)
      return { ok: false, reason: "failed", message: "The roof didn't settle.", edges: [] };
    if (input.cap !== undefined && z >= input.cap - 1e-9) {
      for (const loop of loops) fill(loop, first, { edge: TOP, dir: [1, 0], steps: [] });
      break;
    }
    const waves = loops.map((l) => corners(l, pts, z));

    // The next event.
    let dz = Number.POSITIVE_INFINITY;
    for (const b of breaks) if (b > z + 1e-9) dz = Math.min(dz, b - z);
    const all = waves.flat();
    for (const w of waves) {
      for (let i = 0; i < w.length; i++) {
        const a = w[i] as Corner;
        const b = w[(i + 1) % w.length] as Corner;
        const d = a.side.label.dir;
        const l = dot(sub(b.p, a.p), d);
        const rate = dot(sub(b.v, a.v), d);
        if (rate < -1e-12 && l > EPS / 2) dz = Math.min(dz, l / -rate);
        // Corners of any loop reaching this side.
        const nrm: V = [-d[1], d[0]];
        for (const c of all) {
          if (c === a || c === b) continue;
          const gap = dot(sub(c.p, a.p), nrm);
          const closing = dot(sub(a.v, c.v), nrm);
          if (gap <= EPS / 2 || closing <= 1e-12) continue;
          const t = gap / closing;
          if (t >= dz) continue;
          const at = dot(sub([c.p[0] + c.v[0] * t, c.p[1] + c.v[1] * t], a.p), d);
          const from = dot(a.v, d) * t;
          const to = l + dot(b.v, d) * t;
          if (at > from - EPS && at < to + EPS) dz = t;
        }
      }
    }
    if (!Number.isFinite(dz)) {
      const open = [...new Set(all.map((c) => c.side.label.edge))].filter((e) => e >= 0);
      return {
        ok: false,
        reason: "open",
        message: "These edges never meet. At least one of them needs a slope.",
        edges: open.sort((a, b) => a - b),
      };
    }

    const top = z + dz;
    const nextPts = new Points();
    const moved: { a: number; b: number; label: Label }[] = [];
    for (const w of waves) {
      const at = w.map((c) => nextPts.index([c.p[0] + c.v[0] * dz, c.p[1] + c.v[1] * dz]));
      for (let i = 0; i < w.length; i++)
        moved.push({
          a: at[i] as number,
          b: at[(i + 1) % w.length] as number,
          label: (w[i] as Corner).side.label,
        });
    }
    const done = retrace(moved, nextPts);
    const nextFirst = level(nextPts, top);
    all.forEach((c, i) => {
      strips.push({
        label: c.side.label,
        speed: speedAt(c.side.label, z),
        ids: [
          ...c.side.chain.map((k) => first + k),
          ...[...(done.chains[i] as number[])].reverse().map((k) => nextFirst + k),
        ],
      });
    });
    z = top;
    for (const s of done.slivers) fill(s, nextFirst, (s[0] as Side).label);
    loops = done.loops;
    pts = nextPts;
    first = nextFirst;
  }

  const faces = joinStrips(strips, verts);
  const problem = check(faces, input);
  if (problem) return { ok: false, reason: "failed", message: problem, edges: [] };
  return { ok: true, faces, top: z };
}

/**
 * Merge each edge's strips into whole faces: sides laid down in both directions cancel, and what
 * is left is the face's border. Corners are first welded in groups. Because every face refers to
 * corners by number, welding can't open a gap between two of them.
 */
function joinStrips(strips: Strip[], verts: P3[]): RoofFace[] {
  const corner = weld(verts);
  const at = (i: number) => verts[i] as P3;
  const groups = new Map<string, { edge: number; speed: number; sides: Map<string, number[]> }>();
  const stepKeys = new Map<Label, string>();
  for (const s of strips) {
    let key = `${s.label.edge}:${s.speed}`;
    if (s.label.edge < 0) {
      key = stepKeys.get(s.label) ?? `step${stepKeys.size}`;
      stepKeys.set(s.label, key);
    }
    const g = groups.get(key) ?? { edge: s.label.edge, speed: s.speed, sides: new Map() };
    groups.set(key, g);
    const ids = s.ids.map((i) => corner[i] as number);
    for (let i = 0; i < ids.length; i++) {
      const from = ids[i] as number;
      const to = ids[(i + 1) % ids.length] as number;
      if (from === to) continue;
      // Counted, because thin strips can lay the same side down more than once.
      const back = g.sides.get(`${to},${from}`);
      const side = g.sides.get(`${from},${to}`);
      if (back && (back[2] as number) > 0) back[2] = (back[2] as number) - 1;
      else if (side) side[2] = (side[2] as number) + 1;
      else g.sides.set(`${from},${to}`, [from, to, 1]);
    }
  }

  // Corners where only two sides meet, in a straight line, are left over from events elsewhere.
  const around = new Map<number, Set<number>>();
  for (const g of groups.values())
    for (const [from, to, count] of g.sides.values() as Iterable<[number, number, number]>) {
      if (!count) continue;
      around.set(from, (around.get(from) ?? new Set()).add(to));
      around.set(to, (around.get(to) ?? new Set()).add(from));
    }
  const plain = new Set<number>();
  for (const [i, near] of around) {
    if (near.size !== 2) continue;
    const [a, b] = [...near].map(at) as [P3, P3];
    const p = at(i);
    const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const r: P3 = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    const k = (r[0] * d[0] + r[1] * d[1] + r[2] * d[2]) / l2;
    if (Math.hypot(r[0] - k * d[0], r[1] - k * d[1], r[2] - k * d[2]) < WELD) plain.add(i);
  }

  const faces: RoofFace[] = [];
  for (const g of groups.values()) {
    const ways = new Map<number, number[]>();
    for (const [from, to, count] of g.sides.values() as Iterable<[number, number, number]>)
      for (let i = 0; i < count; i++) ways.set(from, [...(ways.get(from) ?? []), to]);
    const loops: number[][] = [];
    for (;;) {
      const start = [...ways.entries()].find(([, v]) => v.length)?.[0];
      if (start === undefined) break;
      const path: number[] = [];
      let here: number | undefined = start;
      while (here !== undefined) {
        // Coming back to a corner closes a loop of its own.
        const seen = path.indexOf(here);
        if (seen >= 0) loops.push(path.splice(seen));
        path.push(here);
        here = ways.get(here)?.pop();
      }
    }
    const solid = loops
      .map((l) => l.filter((i) => !plain.has(i)).map(at))
      .filter((l) => l.length >= 3);
    for (const loop of splitFaces(solid, g.speed))
      faces.push({ edge: g.edge, speed: g.speed, loops: loop });
  }
  return faces;
}

/** For each point, the number of the point that stands for its group [WELD]. */
function weld(all: P3[]): number[] {
  const order = all.map((_, i) => i).sort((a, b) => (all[a] as P3)[0] - (all[b] as P3)[0]);
  const parent = all.map((_, i) => i);
  const root = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] as number;
    parent[i] = r;
    return r;
  };
  for (let i = 0; i < order.length; i++) {
    const p = all[order[i] as number] as P3;
    for (let j = i + 1; j < order.length; j++) {
      const q = all[order[j] as number] as P3;
      if (q[0] - p[0] > WELD) break;
      if (Math.abs(q[1] - p[1]) <= WELD && Math.abs(q[2] - p[2]) <= WELD) {
        // The earliest point stands for the group, so corners of the outline stay exactly put.
        const a = root(order[i] as number);
        const b = root(order[j] as number);
        parent[Math.max(a, b)] = Math.min(a, b);
      }
    }
  }
  return all.map((_, i) => root(i));
}

const planArea = (l: readonly P3[]) => {
  let a = 0;
  for (let i = 0; i < l.length; i++) {
    const p = l[i] as P3;
    const q = l[(i + 1) % l.length] as P3;
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};

function splitFaces(loops: P3[][], speed: number): P3[][][] {
  if (speed === 0) return loops.map((l) => [l]);
  const outer = loops.filter((l) => planArea(l) > 0).map((l) => [l]);
  for (const h of loops.filter((l) => planArea(l) <= 0)) {
    const p = h[0] as P3;
    const home = outer.find((o) => inside(p, o[0] as P3[])) ?? outer[0];
    home?.push(h);
  }
  return outer;
}

function inside(p: P3, loop: readonly P3[]): boolean {
  let c = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i] as P3;
    const b = loop[j] as P3;
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      c = !c;
  }
  return c;
}

/** The plan area a face covers. */
export const faceArea = (f: RoofFace) => f.loops.reduce((s, l) => s + planArea(l), 0);

/** Self-checks [NFR-06]: seen from above the faces cover the outline once, and each is flat. */
function check(faces: RoofFace[], input: SolverInput): string | undefined {
  const flat = input.outline.map((p) => [p[0], p[1], 0] as const);
  const area = planArea(flat);
  let covered = 0;
  for (const f of faces) {
    const a = faceArea(f);
    if (f.speed > 0 || f.edge === TOP) {
      if (a < -1e-3) return "A roof face points down.";
      covered += a;
    } else if (Math.abs(a) > 0.5) return "An upright face isn't upright.";
    if (f.edge >= 0) {
      const p0 = input.outline[f.edge] as P2;
      const p1 = input.outline[(f.edge + 1) % input.outline.length] as P2;
      const d = sub(p1, p0);
      const l = len(d);
      const steps = input.edges[f.edge]?.steps ?? [];
      for (const p of f.loops.flat()) {
        // How far the edge has moved in by this height.
        let run = 0;
        for (let i = 0; i < steps.length; i++) {
          const s = steps[i] as SpeedStep;
          const end = steps[i + 1]?.z ?? Number.POSITIVE_INFINITY;
          if (p[2] > s.z) run += (Math.min(p[2], end) - s.z) * s.speed;
        }
        const off = cross(d, sub([p[0], p[1]], p0)) / l;
        if (Math.abs(off - run) > 0.05) return "A roof face isn't flat.";
      }
    }
  }
  if (Math.abs(covered - area) > Math.max(0.5, area * 1e-5))
    return "The roof faces don't cover the outline exactly once.";
  return undefined;
}
