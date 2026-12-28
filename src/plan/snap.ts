/**
 * Snapping in the plan [WALL-06, UNIT-05]. The strongest match wins: a wall's end or crossing, a
 * place on a wall, lined up with other ends, a straight angle, and then the grid. Shift turns it
 * all off, which is up to the caller.
 */

import { levelGraph } from "../derive/levelGraph.ts";
import type { P2 } from "../derive/wallGraph.ts";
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

export function snapPoint(input: SnapInput): Snap {
  const { raw, level, tolerance: tol, step, from } = input;
  const { segments } = levelGraph(level);

  // Ends and crossings.
  const ends: P2[] = [...(input.extra ?? [])];
  const known = new Map<string, NodeId>();
  for (const [id, n] of Object.entries(level.nodes)) known.set(`${n.x},${n.y}`, id);
  for (const s of segments) {
    if (input.skipWalls?.has(s.wall)) continue;
    for (const p of [s.from, s.to]) {
      const id = known.get(`${p[0]},${p[1]}`);
      if (!id || !input.skipNodes?.has(id)) ends.push(p);
    }
  }
  let end: P2 | undefined;
  for (const p of ends) if (gap(p, raw) <= Math.min(tol, end ? gap(end, raw) : tol)) end = p;
  if (end) return { point: end, kind: "node", guides: [] };

  // Lined up with other ends, in each direction by itself.
  const near = (k: 0 | 1) => {
    let best: P2 | undefined;
    let least = tol;
    for (const p of from ? [from, ...ends] : ends) {
      const d = Math.abs(p[k] - raw[k]);
      // Of several that line up, the nearest one shows.
      if (d < least - 1e-6 || (best && d < least + 1e-6 && gap(p, raw) < gap(best, raw))) {
        least = d;
        best = p;
      }
    }
    return best;
  };
  const [ax, ay] = [near(0), near(1)];

  // On a wall.
  let host: { wall: WallId; a: P2; u: P2; length: number; d: number } | undefined;
  for (const s of segments) {
    if (input.skipWalls?.has(s.wall)) continue;
    const length = gap(s.from, s.to);
    const u: P2 = [(s.to[0] - s.from[0]) / length, (s.to[1] - s.from[1]) / length];
    const [dx, dy] = [raw[0] - s.from[0], raw[1] - s.from[1]];
    const t = dx * u[0] + dy * u[1];
    const across = Math.abs(u[0] * dy - u[1] * dx);
    if (t < 0 || t > length || across > Math.min(tol, host?.d ?? tol)) continue;
    host = { wall: s.wall, a: s.from, u, length, d: across };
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
