/**
 * Roofs in plan [ROOF-01, ROOF-02]: a dashed line where the eaves are. While roofs are worked on,
 * also the ridges, hips and valleys, and what each edge does.
 */

import type { ChimneyPlan } from "../derive/chimneys.ts";
import { type Line, roofLines, type Surface } from "../derive/roofLines.ts";
import type { RoofEdgePlan, RoofPlan } from "../derive/roofs.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import { readableAngle } from "../render/projection.ts";
import { type PathOp, type Prim, pathData, polygonOps } from "./primitives.ts";

/** From the outside of a wall to just inside it. */
const IN = 8;

/** Pitches as people write them. */
export const pitchText = (pitch: number) => `${Math.round(pitch * 100) / 100}:12`;

export const edgeText = (e: RoofEdgePlan) =>
  e.spec.kind === "gable"
    ? "Gable"
    : e.spec.kind === "none"
      ? "Wall"
      : e.spec.upper
        ? `${pitchText(e.spec.pitch)}, ${pitchText(e.spec.upper.pitch)}`
        : pitchText(e.spec.pitch);

/** The eaves of each edge: the outline's sides that lie outside it. */
export function eaveLine(r: RoofPlan, index: number): [P2, P2] {
  const e = r.edges[index] as RoofEdgePlan;
  const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
  const u: P2 = [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l];
  if (r.result.ok) {
    const o = r.result.roof.outline;
    let best: [P2, P2] | undefined;
    let most = 0;
    o.forEach((a, i) => {
      const b = o[(i + 1) % o.length] as P2;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const along = dx * u[0] + dy * u[1];
      if (Math.abs(dx * u[1] - dy * u[0]) > 0.01 * Math.max(1, along) || along <= 0) return;
      const off = (a[0] - e.a[0]) * u[1] - (a[1] - e.a[1]) * u[0];
      const from = (a[0] - e.a[0]) * u[0] + (a[1] - e.a[1]) * u[1];
      const shared = Math.min(l, from + along) - Math.max(0, from);
      if (off < -0.1 || off > e.spec.overhang * 40 + 1 || shared <= most) return;
      most = shared;
      best = [a, b];
    });
    if (best) return best;
  }
  return [e.a, e.b];
}

/** A line as part of a path. */
export const drawn = ([a, b]: Line): PathOp[] => [
  ["M", a[0], a[1]],
  ["L", b[0], b[1]],
];

export function roofPrims(
  roofs: readonly RoofPlan[],
  detail: boolean,
  text: number,
  prefix = "",
): Prim[] {
  const out: Prim[] = [];
  const all: Surface[] = roofs.flatMap((r) => [r, ...r.dormers]);
  for (const r of roofs) {
    const id = `${prefix}roof:${r.id}`;
    const add = (style: "dashed" | "line", d: string, more = "") =>
      out.push({ id: id + more, layer: "roofs", style, kind: "path", d });
    if (r.result.ok) {
      const { eaves, folds } = roofLines(r, all);
      add("dashed", pathData(eaves.flatMap(drawn)));
      if (detail && folds.length) add("line", pathData(folds.flatMap(drawn)), ":ridges");
    } else if (r.result.lid.length > 2) add("dashed", pathData(polygonOps(r.result.lid)));
    for (const d of r.dormers) {
      const { eaves, folds } = roofLines(d, all);
      add("dashed", pathData(eaves.flatMap(drawn)), `:dormer:${d.id}`);
      const walls = d.windows.flatMap((x): Line[] => {
        const w = d.dormer.windows.width / 2;
        const at = (t: number): P2 => [d.front[0] + d.u[0] * t, d.front[1] + d.u[1] * t];
        return [[at(x - w), at(x + w)]];
      });
      if (detail)
        add("line", pathData([...folds, ...walls].flatMap(drawn)), `:dormer:${d.id}:lines`);
    }
    if (!detail) continue;
    r.edges.forEach((e) => {
      // Nothing to see where it runs into another roof.
      if (e.joins !== undefined && e.spec.kind === "gable") return;
      // Inside the walls: the dimensions are outside.
      const { a, b } = e;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n: P2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      const off = IN + text;
      out.push({
        id: `${id}:edge:${e.keys[0]}`,
        layer: "roofs",
        style: "note",
        kind: "text",
        x: (a[0] + b[0]) / 2 + n[0] * off,
        y: (a[1] + b[1]) / 2 + n[1] * off,
        text: edgeText(e),
        angle: -readableAngle((-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI),
      });
    });
  }
  return out;
}

export type RoofHit =
  | { kind: "roof"; id: string; level: string }
  | { kind: "roofEdge"; id: string; level: string }
  | { kind: "dormer"; id: string; level: string }
  | { kind: "chimney"; id: string; level: string };

const distance = (p: P2, a: P2, b: P2) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = dx * dx + dy * dy || 1;
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

/** The dormer over a point, or the one whose sides are near it. */
export function dormerNear(
  roofs: readonly RoofPlan[],
  p: P2,
  tolerance: number,
  within: boolean,
): RoofHit | undefined {
  for (const r of roofs)
    for (const d of r.dormers) {
      const o = d.outline;
      const near = o.some((a, i) => distance(p, a, o[(i + 1) % o.length] as P2) < tolerance);
      if (near || (within && inPolygon(p, o))) return { kind: "dormer", id: d.id, level: r.level };
    }
  return undefined;
}

/** Chimneys: brick all through [ROOF-05]. */
export const chimneyPrims = (all: readonly ChimneyPlan[], prefix = ""): Prim[] =>
  all.flatMap((c) => {
    const [p, q, r, s] = c.outline as [P2, P2, P2, P2];
    const id = `${prefix}chimney:${c.id}`;
    return [
      { id, layer: "stairs", style: "low", kind: "path", d: pathData(polygonOps(c.outline)) },
      {
        id: `${id}:x`,
        layer: "stairs",
        style: "thin",
        kind: "path",
        d: pathData([...drawn([p, r]), ...drawn([q, s])]),
      },
    ];
  });

/** The edge near a point: at its eaves or its wall. */
export function roofEdgeAt(
  roofs: readonly RoofPlan[],
  p: P2,
  tolerance: number,
  walls: boolean,
): RoofHit | undefined {
  let best: RoofHit | undefined;
  let least = tolerance;
  for (const r of roofs)
    r.edges.forEach((e, i) => {
      const d = Math.min(
        distance(p, ...eaveLine(r, i)),
        walls ? distance(p, e.a, e.b) : Number.POSITIVE_INFINITY,
      );
      if (d >= least) return;
      least = d;
      best = { kind: "roofEdge", id: `${r.id}/${e.keys[0]}`, level: r.level };
    });
  return best;
}

export function roofAt(roofs: readonly RoofPlan[], p: P2): RoofHit | undefined {
  const hit = roofs.findLast((r) =>
    inPolygon(p, r.result.ok ? r.result.roof.outline : r.result.lid),
  );
  return hit && { kind: "roof", id: hit.id, level: hit.level };
}

/** Its outline, or an edge from the wall to the eaves, to highlight it. */
export function roofPath(r: RoofPlan, edge?: string): string {
  if (edge === undefined)
    return pathData(polygonOps(r.result.ok ? r.result.roof.outline : r.result.lid));
  const i = r.edges.findIndex((e) => e.keys.includes(edge));
  const e = r.edges[i];
  if (!e) return "";
  const [a, b] = eaveLine(r, i);
  return pathData(polygonOps([a, b, e.b, e.a]));
}
