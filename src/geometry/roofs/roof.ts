/**
 * A roof as the user describes it, by its edges, turned into the solver's input (design §8.1,
 * §8.3) [ROOF-01, ROOF-02, ROOF-05].
 */

import { type P2, type P3, type RoofFace, type SolverEdge, solveRoof } from "./solve.ts";

export type RoofEdgeKind = "slope" | "gable" | "none";

export interface RoofEdgeSpec {
  /** "none" goes straight up like a gable, without an overhang: the edge meets a taller wall. */
  kind: RoofEdgeKind;
  /** Rise in 12 of run. */
  pitch: number;
  /** A second pitch from this height above the bearing point up: gambrel and mansard roofs. */
  upper?: { pitch: number; height: number };
  overhang: number;
  /** This edge's bearing point is this much higher than the roof's. */
  raise?: number;
}

export interface RoofSpec {
  /** The walls' outside faces, counter-clockwise. Edge i runs from point i to point i + 1. */
  outline: P2[];
  edges: RoofEdgeSpec[];
  /** Height where the slopes cross the walls' outside faces. */
  bearing: number;
  /** Keep the overhangs as given, even if the eaves then end at different heights (R-5). */
  unevenEaves?: boolean;
  /** Cut the top off flat at this height above the bearing point. */
  flatTop?: number;
}

export interface SolvedRoof {
  /** `edge` is the index into the spec's edges, or negative (see the solver). */
  faces: RoofFace[];
  /** Overhang outline. */
  outline: P2[];
  /** Height of the lowest eave. */
  eave: number;
  top: number;
}

export type RoofResult =
  | { ok: true; roof: SolvedRoof }
  /** `lid`: the outline to draw as a flat lid at the eave instead [NFR-06]. */
  | { ok: false; message: string; edges: number[]; lid: P2[] };

/** The overhang each edge really gets, after making the eaves level (R-5). */
export function levelOverhangs(spec: RoofSpec): number[] {
  const drop = (e: RoofEdgeSpec) => (e.overhang * e.pitch) / 12;
  // Eaves are only made level with others that start from the same height.
  const least = new Map<number, number>();
  for (const e of spec.edges)
    if (e.kind === "slope") {
      const h = e.raise ?? 0;
      least.set(h, Math.min(least.get(h) ?? Number.POSITIVE_INFINITY, drop(e)));
    }
  return spec.edges.map((e) => {
    if (e.kind === "none") return 0;
    if (e.kind === "gable" || spec.unevenEaves) return e.overhang;
    return ((least.get(e.raise ?? 0) as number) * 12) / e.pitch;
  });
}

/** Move each edge outward by its own distance. In-line neighbors with different ones get a jog. */
export function offsetOutline(
  outline: readonly P2[],
  by: readonly number[],
): { points: P2[]; owner: number[] } {
  const n = outline.length;
  const dir = outline.map((p, i): P2 => {
    const q = outline[(i + 1) % n] as P2;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  });
  const points: P2[] = [];
  const owner: number[] = [];
  for (let i = 0; i < n; i++) {
    const h = (i + n - 1) % n;
    const p = outline[i] as P2;
    const [a, b] = [dir[h] as P2, dir[i] as P2];
    const [oa, ob] = [by[h] as number, by[i] as number];
    // Outside is to the right of each edge.
    const na: P2 = [a[1], -a[0]];
    const nb: P2 = [b[1], -b[0]];
    const c = na[0] * nb[1] - na[1] * nb[0];
    if (Math.abs(c) > 1e-6) {
      points.push([p[0] + (oa * nb[1] - ob * na[1]) / c, p[1] + (na[0] * ob - nb[0] * oa) / c]);
      owner.push(i);
    } else {
      points.push([p[0] + na[0] * oa, p[1] + na[1] * oa]);
      if (Math.abs(oa - ob) > 1e-6) {
        owner.push(-1);
        points.push([p[0] + nb[0] * ob, p[1] + nb[1] * ob]);
      }
      owner.push(i);
    }
  }
  return { points, owner };
}

const area = (o: readonly P2[]) =>
  o.reduce((s, p, i) => {
    const q = o[(i + 1) % o.length] as P2;
    return s + (p[0] * q[1] - q[0] * p[1]) / 2;
  }, 0);

/** True when no two sides of the outline cross or touch, and it runs counter-clockwise. */
export function isSimple(o: readonly P2[]): boolean {
  const n = o.length;
  if (n < 3 || area(o) <= 0) return false;
  const side = (a: P2, b: P2, p: P2) =>
    Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
  for (let i = 0; i < n; i++) {
    const [a, b] = [o[i] as P2, o[(i + 1) % n] as P2];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [c, d] = [o[j] as P2, o[(j + 1) % n] as P2];
      if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) return false;
    }
  }
  return true;
}

/** Every edge still runs the way it did: none was turned around by its neighbors' overhangs. */
function sameWay(spec: RoofSpec, points: readonly P2[], owner: readonly number[]): boolean {
  return owner.every((o, i) => {
    if (o < 0) return true;
    const [a, b] = [spec.outline[o] as P2, spec.outline[(o + 1) % spec.outline.length] as P2];
    const [c, d] = [points[i] as P2, points[(i + 1) % points.length] as P2];
    return (b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1]) > 0;
  });
}

export function buildRoof(spec: RoofSpec): RoofResult {
  const fail = (message: string, edges: number[] = []): RoofResult => ({
    ok: false,
    message,
    edges,
    lid: spec.outline,
  });
  if (!isSimple(spec.outline)) return fail("The roof's outline crosses itself.");
  const steep = spec.edges.findIndex(
    (e) => e.kind === "slope" && (!(e.pitch > 0) || (e.upper && !(e.upper.pitch > 0))),
  );
  if (steep >= 0) return fail("A sloping edge needs a pitch.", [steep]);

  const overhangs = levelOverhangs(spec);
  const { points, owner } = offsetOutline(spec.outline, overhangs);
  if (!isSimple(points) || !sameWay(spec, points, owner))
    return fail("The overhang is too large for this outline.");

  const eaveOf = (e: RoofEdgeSpec, i: number) =>
    spec.bearing + (e.raise ?? 0) - ((overhangs[i] as number) * e.pitch) / 12;
  const eaves = spec.edges.flatMap((e, i) => (e.kind === "slope" ? [eaveOf(e, i)] : []));
  if (!eaves.length)
    return fail(
      "At least one edge of the roof needs a slope.",
      spec.edges.map((_, i) => i),
    );
  const eave = Math.min(...eaves);
  const edges = owner.map((o): SolverEdge => {
    const e = spec.edges[o];
    if (e?.kind !== "slope") return { steps: [] };
    const steps = [{ z: eaveOf(e, o), speed: 12 / e.pitch }];
    if (e.upper)
      steps.push({
        z: spec.bearing + (e.raise ?? 0) + e.upper.height,
        speed: 12 / e.upper.pitch,
      });
    return { steps };
  });
  const sloping = spec.edges.findIndex((e) => e.kind === "slope");
  if (eaves.length === 1 && !spec.edges[sloping]?.upper && spec.flatTop === undefined)
    return { ok: true, roof: planeRoof(spec, sloping, points, owner) };
  const r = solveRoof({
    outline: points,
    edges,
    base: eave,
    cap: spec.flatTop === undefined ? undefined : spec.bearing + spec.flatTop,
  });
  if (!r.ok)
    return fail(
      r.message,
      r.edges.map((e) => owner[e] ?? -1).filter((e) => e >= 0),
    );
  const faces = r.faces.map((f) => (f.edge < 0 ? f : { ...f, edge: owner[f.edge] as number }));
  return { ok: true, roof: { faces, outline: points, eave, top: r.top } };
}

/**
 * With a single sloping edge the roof is one tilted plane over the whole outline (shed and flat
 * roofs). The sweep would give the same, except behind inside corners, where it can't reach.
 */
function planeRoof(
  spec: RoofSpec,
  sloping: number,
  points: readonly P2[],
  owner: readonly number[],
): SolvedRoof {
  const e = spec.edges[sloping] as RoofEdgeSpec;
  const p = spec.outline[sloping] as P2;
  const q = spec.outline[(sloping + 1) % spec.outline.length] as P2;
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const top = points.map((c): P3 => {
    const run = ((q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0])) / l;
    return [c[0], c[1], spec.bearing + (e.raise ?? 0) + (run * e.pitch) / 12];
  });
  const eave = Math.min(...top.map((c) => c[2]));
  const faces: RoofFace[] = [{ edge: sloping, speed: 12 / e.pitch, loops: [top] }];
  const foot = (c: P3): P3 => (c[2] - eave < 1e-6 ? c : [c[0], c[1], eave]);
  top.forEach((a, i) => {
    const b = top[(i + 1) % top.length] as P3;
    const loop = [foot(a), foot(b), b, a].filter((c, j, all) => all.indexOf(c) === j);
    if (loop.length > 2) faces.push({ edge: owner[i] as number, speed: 0, loops: [loop] });
  });
  return { faces, outline: [...points], eave, top: Math.max(...top.map((c) => c[2])) };
}

export type RoofStyle = "gable" | "hip" | "shed" | "flat" | "gambrel" | "mansard";

/** A flat roof still drains: 1/4 : 12 (design §8.5). */
export const FLAT_PITCH = 0.25;

/** The starting edges of a roof in one of the usual styles [ROOF-01]. */
export function styleEdges(
  outline: readonly P2[],
  style: RoofStyle,
  { pitch = 6, overhang = 12 }: { pitch?: number; overhang?: number } = {},
): RoofEdgeSpec[] {
  const n = outline.length;
  const at = (i: number) => outline[(i + n) % n] as P2;
  const length = (i: number) => Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]);
  const slope: RoofEdgeSpec = { kind: "slope", pitch, overhang };
  const gable: RoofEdgeSpec = { kind: "gable", pitch, overhang };
  const two: RoofEdgeSpec =
    style === "gambrel" || style === "mansard"
      ? { ...slope, pitch: 24, upper: { pitch, height: 84 } }
      : slope;
  if (style === "hip" || style === "mansard") return outline.map(() => ({ ...two }));
  if (style === "shed" || style === "flat") {
    // The longest edge with the whole house on its inside, or the nearest thing to one.
    const behind = (i: number) => {
      const [a, b] = [at(i), at(i + 1)];
      const run = (c: P2) =>
        ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / length(i);
      return Math.max(0, ...outline.map((c) => -run(c)));
    };
    let longest = 0;
    for (let i = 1; i < n; i++) {
      const less = behind(longest) - behind(i);
      if (less > 1e-6 || (less > -1e-6 && length(i) > length(longest) + 1e-6)) longest = i;
    }
    const p = style === "flat" ? FLAT_PITCH : pitch;
    return outline.map((_, i) => ({ ...(i === longest ? slope : gable), pitch: p }));
  }
  // Gables go on the ends: edges between two outside corners, no longer than their neighbors, and
  // never two in a row.
  const outside = (i: number) => {
    const [a, b, c] = [at(i - 1), at(i), at(i + 1)];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0;
  };
  const ends = new Set<number>();
  const byLength = outline.map((_, i) => i).sort((a, b) => length(a) - length(b) || a - b);
  for (const i of byLength) {
    const [h, j] = [(i + n - 1) % n, (i + 1) % n];
    if (!outside(i) || !outside(i + 1) || ends.has(h) || ends.has(j)) continue;
    if (length(i) <= Math.min(length(h), length(j)) + 1e-6) ends.add(i);
  }
  if (n === 3) ends.clear();
  return outline.map((_, i) => ({ ...(ends.has(i) ? gable : two) }));
}

export type { P2, P3, RoofFace };
