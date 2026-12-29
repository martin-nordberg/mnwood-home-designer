/**
 * Snapping in the plan [WALL-06, UNIT-05]. The strongest match wins: a wall's end or crossing, a
 * place on a wall, lined up with other ends, a straight angle, and then the grid. Shift turns it
 * all off, which is up to the caller.
 *
 * A wall catches the pointer anywhere in its thickness, since that's what one sees and aims at. The
 * point then goes to the wall's own line, or to its nearer face when drawing by the inside.
 */

import { levelGraph } from "../derive/levelGraph.ts";
import type { P2, Segment, WallGraph } from "../derive/wallGraph.ts";
import type { Level, NodeId, WallId } from "../model/types.ts";

export type SnapKind = "node" | "wall" | "line" | "angle" | "grid" | "free";

export interface Snap {
  point: P2;
  kind: SnapKind;
  /** The wall it lies on. */
  wall?: WallId;
  /** Lines to show, from what it lines up with. */
  guides: { from: P2; to: P2 }[];
}

export interface SnapInput {
  raw: P2;
  level: Level;
  /** How far things reach out, in inches; it depends on the zoom. */
  tolerance: number;
  /** The grid, which also rounds lengths. */
  step: number;
  /** Snap to walls' faces and inside corners, not to their own lines [WALL-14]. */
  faces?: boolean;
  /** The point a line is being drawn from. */
  from?: P2;
  /** Other points drawn so far, which count as wall ends. */
  extra?: readonly P2[];
  /** Things being moved, which mustn't catch themselves. */
  skipWalls?: ReadonlySet<WallId>;
  skipNodes?: ReadonlySet<NodeId>;
}

export const roundTo = (v: number, step: number) => (step > 0 ? Math.round(v / step) * step : v);

/** A finer step under a light pen, once that's turned on [INPUT-03]: 6″ → 1″, 1″ → 1/4″. */
export const stepFor = (step: number, fine: boolean) => (fine ? (step > 1 ? 1 : step / 4) : step);

export const freePoint = (point: P2): Snap => ({ point, kind: "free", guides: [] });

const gap = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** A point as distances along a piece of wall's line and to its left. */
function inSegment(p: P2, s: Segment) {
  const length = gap(s.from, s.to);
  const u: P2 = [(s.to[0] - s.from[0]) / length, (s.to[1] - s.from[1]) / length];
  const [dx, dy] = [p[0] - s.from[0], p[1] - s.from[1]];
  return { t: dx * u[0] + dy * u[1], across: u[0] * dy - u[1] * dx, u, length };
}

/** Remembered for as long as the walls stay the same. */
const crossings = new WeakMap<WallGraph, P2[]>();

/**
 * Where the faces of walls that meet would cross, such as the outside of one with the inside of
 * the next: the corner of a room beside them that's flush with the one within.
 */
function faceCrossings(graph: WallGraph): P2[] {
  const hit = crossings.get(graph);
  if (hit) return hit;
  const { segments } = graph;
  const out: P2[] = [];
  crossings.set(graph, out);
  segments.forEach((s, i) => {
    for (const o of segments.slice(i + 1)) {
      const meet = [s.from, s.to].some((p) => gap(p, o.from) < 0.01 || gap(p, o.to) < 0.01);
      if (!meet) continue;
      const [u, v] = [inSegment(s.from, s).u, inSegment(o.from, o).u];
      const k = u[0] * v[1] - u[1] * v[0];
      if (Math.abs(k) < 0.1) continue; // nearly straight on: that's far away
      for (const [p] of [s.leftFace, s.rightFace])
        for (const [q] of [o.leftFace, o.rightFace]) {
          const t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / k;
          out.push([p[0] + u[0] * t, p[1] + u[1] * t]);
        }
    }
  });
  return out;
}

/** The joint of two or more walls that a point is in, in the thickness of one of them. */
function cornerAt(raw: P2, segments: readonly Segment[], tol: number): P2 | undefined {
  let best: P2 | undefined;
  for (const s of segments) {
    const { t, across, length } = inSegment(raw, s);
    const [l, r] = [inSegment(s.leftFace[0], s).across, inSegment(s.rightFace[0], s).across];
    if (across > l + tol || across < r - tol) continue;
    for (const [p, inward] of [
      [s.from, t],
      [s.to, length - t],
    ] as const) {
      if (inward < -tol || (best && gap(p, raw) >= gap(best, raw))) continue;
      // As far in as the others there are thick.
      const thick = segments.map((o) =>
        o !== s && (gap(o.from, p) < 0.01 || gap(o.to, p) < 0.01)
          ? inSegment(o.leftFace[0], o).across - inSegment(o.rightFace[0], o).across
          : 0,
      );
      const most = Math.max(...thick);
      if (most > 0 && inward <= most + tol) best = p;
    }
  }
  return best;
}

export function snapPoint(input: SnapInput): Snap {
  const { raw, level, tolerance: tol, step, from, faces } = input;
  const graph = levelGraph(level);
  const segments = graph.segments.filter((s) => !input.skipWalls?.has(s.wall));

  // Ends and crossings, or the corners of the faces.
  const ends: P2[] = [...(input.extra ?? [])];
  if (faces) {
    ends.push(...graph.rooms.flatMap((r) => [...r.polygon, ...r.holes.flat()]));
    ends.push(...graph.outlines.flat(), ...faceCrossings(graph));
  } else {
    const known = new Map<string, NodeId>();
    for (const [id, n] of Object.entries(level.nodes)) known.set(`${n.x},${n.y}`, id);
    for (const s of segments)
      for (const p of [s.from, s.to]) {
        const id = known.get(`${p[0]},${p[1]}`);
        if (!id || !input.skipNodes?.has(id)) ends.push(p);
      }
  }
  let end: P2 | undefined;
  for (const p of ends) if (gap(p, raw) <= Math.min(tol, end ? gap(end, raw) : tol)) end = p;
  if (!end && !faces) end = cornerAt(raw, segments, tol);
  if (end) return { point: end, kind: "node", guides: [] };

  // Lined up with other ends and with walls, in each direction by itself.
  const near = (k: 0 | 1) => {
    let best: P2 | undefined;
    let least = tol;
    const consider = (p: P2, inWall = false) => {
      const off = Math.abs(p[k] - raw[k]);
      // Somewhere in a wall's thickness counts too, but anything closer goes first.
      const d = off < tol ? off : inWall ? tol - 1e-3 : tol;
      if (d < least - 1e-6 || (best && d < least + 1e-6 && gap(p, raw) < gap(best, raw))) {
        least = d;
        best = p;
      }
    };
    for (const p of from ? [from, ...ends] : ends) consider(p);
    for (const s of segments) {
      if (Math.abs(s.to[k] - s.from[k]) > 1e-6) continue;
      const [l, r] = [s.leftFace[0][k], s.rightFace[0][k]];
      const inWall = raw[k] > Math.min(l, r) - tol && raw[k] < Math.max(l, r) + tol;
      const left = Math.abs(raw[k] - l) < Math.abs(raw[k] - r);
      const [a, b] = faces ? (left ? s.leftFace : s.rightFace) : [s.from, s.to];
      consider(gap(a, raw) < gap(b, raw) ? a : b, inWall);
    }
    return best;
  };
  const [ax, ay] = [near(0), near(1)];

  // On a wall.
  let host: { wall: WallId; a: P2; u: P2; length: number; d: number } | undefined;
  for (const s of segments) {
    const { t, across, u } = inSegment(raw, s);
    const [l, r] = [inSegment(s.leftFace[0], s).across, inSegment(s.rightFace[0], s).across];
    const outside = Math.max(0, across - l, r - across);
    const line = faces ? (l - across < across - r ? s.leftFace : s.rightFace) : [s.from, s.to];
    const [a, b] = line as [P2, P2];
    const length = gap(a, b);
    const at = t - inSegment(a, s).t;
    if (at < 0 || at > length || outside > tol) continue;
    const d = Math.abs(across - inSegment(a, s).across);
    if (host && d >= host.d) continue;
    host = { wall: s.wall, a, u, length, d };
  }
  if (host) {
    const { a, u, length, wall } = host;
    const at = (t: number): P2 => [a[0] + u[0] * t, a[1] + u[1] * t];
    // Along the wall: lined up with something, or on the grid.
    const k = Math.abs(u[0]) >= Math.abs(u[1]) ? 0 : 1;
    const line = k ? ay : ax;
    const target = line ? line[k] : roundTo(raw[k], step);
    const point = at(Math.min(length, Math.max(0, (target - a[k]) / u[k])));
    const guides = line && gap(line, point) > 1 ? [{ from: line, to: point }] : [];
    return { point, kind: "wall", wall, guides };
  }

  // Straight on from the last point, at 45° or along the wall it stands on.
  if (from && !(ax === from || ay === from)) {
    const base = segments.find((s) => gap(s.from, from) < 0.01 || gap(s.to, from) < 0.01);
    const turn = base ? Math.atan2(base.to[1] - base.from[1], base.to[0] - base.from[0]) : 0;
    const [dx, dy] = [raw[0] - from[0], raw[1] - from[1]];
    for (const start of [0, turn])
      for (let i = 0; i < 8; i++) {
        const angle = start + (i * Math.PI) / 4;
        const u: P2 = [Math.cos(angle), Math.sin(angle)];
        const t = dx * u[0] + dy * u[1];
        if (t <= step || Math.abs(u[0] * dy - u[1] * dx) > tol) continue;
        // A length on the step, or where it lines up with something.
        const cross =
          ax && Math.abs(u[0]) > 0.01
            ? { to: ax, t: (ax[0] - from[0]) / u[0] }
            : ay && Math.abs(u[1]) > 0.01
              ? { to: ay, t: (ay[1] - from[1]) / u[1] }
              : undefined;
        const use = cross && Math.abs(cross.t - t) <= tol ? cross : undefined;
        const l = use ? use.t : roundTo(t, step);
        const point: P2 = [from[0] + u[0] * l, from[1] + u[1] * l];
        return {
          point,
          kind: "angle",
          guides: [{ from, to: point }, ...(use ? [{ from: use.to, to: point }] : [])],
        };
      }
  }

  const point: P2 = [ax ? ax[0] : roundTo(raw[0], step), ay ? ay[1] : roundTo(raw[1], step)];
  if (!ax && !ay) return { point, kind: "grid", guides: [] };
  return {
    point,
    kind: "line",
    guides: [ax, ay].flatMap((p) => (p && gap(p, point) > 1 ? [{ from: p, to: point }] : [])),
  };
}
