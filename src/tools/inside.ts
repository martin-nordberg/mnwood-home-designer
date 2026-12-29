/**
 * Walls drawn by their inside faces [WALL-14]. What's drawn is the clear space; the walls go
 * around it. They're stored like any others, by their outside face or their center.
 */

import { against, type NewWall, wallEnds } from "../commands/walls.ts";
import { WALL_DEFAULTS } from "../data/defaults.ts";
import { wallFaces } from "../derive/levelGraph.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Level, Wall, WallKind } from "../model/types.ts";

/** The space is to the left of what's drawn (1), as when going counter-clockwise, or right (-1). */
export type Side = 1 | -1;

/** Points and lines closer than this are the same (inches). */
const SAME = 0.05;

/** Outward from a line, with the space on the given side. */
const outward = (u: P2, side: Side): P2 => [u[1] * side, -u[0] * side];
const plus = (p: P2, n: P2, d: number): P2 => [p[0] + n[0] * d, p[1] + n[1] * d];

/** How far outside an inside face its wall's own line is: of a wall there already, or a new one. */
function offset(level: Level, a: P2, b: P2, kind: WallKind, side: Side): number {
  for (const w of Object.values(level.walls)) {
    const [p, q] = wallEnds(level, w).map((e) => against(e, a, b)) as [
      ReturnType<typeof against>,
      ReturnType<typeof against>,
    ];
    if (Math.abs(p.left - q.left) > SAME) continue;
    const [lo, hi] = [Math.min(p.along, q.along), Math.max(p.along, q.along)];
    if (hi < SAME || lo > p.length - SAME) continue;
    // Its face toward the space.
    const line = -p.left * side;
    const faces = wallFaces(w);
    const same = q.along > p.along;
    const toward = same === (side === 1) ? faces.left : faces.right;
    if (Math.abs(line - toward) < SAME) return line;
  }
  const t = WALL_DEFAULTS[kind].thickness;
  return kind === "exterior" ? t : t / 2;
}

/** The wall that a point is on, faces included, unless it runs along `u`. */
export function wallAt(level: Level, p: P2, u?: P2): Wall | undefined {
  return Object.values(level.walls).find((w) => {
    const [a, b] = wallEnds(level, w);
    const at = against(p, a, b);
    if (u && Math.abs(u[0] * at.u[1] - u[1] * at.u[0]) < 0.02) return false;
    const { left, right } = wallFaces(w);
    return (
      at.along > -SAME &&
      at.along < at.length + SAME &&
      at.left < left + SAME &&
      at.left > -right - SAME
    );
  });
}

/** Where the lines through `p` along `u` and through `q` along `v` cross. */
function crossing(p: P2, u: P2, q: P2, v: P2): P2 | undefined {
  const k = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(k) < 0.02) return undefined;
  const t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / k;
  return plus(p, u, t);
}

/**
 * The side the space is on: what the line turns toward. Before it turns, it's where more of the
 * wall lies that it starts from, since an addition goes beside a house and not past its corner.
 */
export function sideOf(level: Level, points: readonly P2[], closed: boolean): Side {
  let turn = 0;
  const n = points.length;
  for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
    const [a, b, c] = [points[(i + n - 1) % n], points[i], points[(i + 1) % n]] as [P2, P2, P2];
    const [u, v] = [against(b, a, b).u, against(c, b, c).u];
    turn += Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
  }
  if (Math.abs(turn) > 0.02) return turn > 0 ? 1 : -1;
  const [a, b] = points as [P2, P2];
  const w = wallAt(level, a, against(b, a, b).u);
  if (!w) return 1;
  const [p, q] = wallEnds(level, w).map((e) => against(e, a, b).left) as [number, number];
  return Math.max(p, q) + Math.min(p, q) >= 0 ? 1 : -1;
}

/** The walls around a space: from point to point, and back to the first if it's closed. */
export function wallsAround(
  level: Level,
  points: readonly P2[],
  kinds: readonly WallKind[],
  closed: boolean,
  side = sideOf(level, points, closed),
): NewWall[] {
  const n = points.length;
  const edges = kinds.map((kind, i) => {
    const [a, b] = [points[i], points[(i + 1) % n]] as [P2, P2];
    const { u } = against(b, a, b);
    const d = offset(level, a, b, kind, side);
    const out = outward(u, side);
    return { kind, u, out, d, a, b, from: plus(a, out, d) };
  });
  type Edge = (typeof edges)[number];
  /** Where an open line ends: at the line of the wall it stands on, or square to its face. */
  const end = (e: Edge, p: P2): P2 => {
    const w = wallAt(level, p, e.u);
    const flat = plus(p, e.out, e.d);
    if (!w) return flat;
    const [a, b] = wallEnds(level, w);
    const at = crossing(e.from, e.u, a, against(b, a, b).u);
    if (!at) return flat;
    const { along, length } = against(at, a, b);
    return along > -SAME && along < length + SAME ? at : flat;
  };
  const corner = (e: Edge | undefined, f: Edge | undefined): P2 => {
    if (e && f) return crossing(e.from, e.u, f.from, f.u) ?? plus(f.a, e.out, e.d);
    return f ? end(f, f.a) : end(e as Edge, (e as Edge).b);
  };
  const m = edges.length;
  return edges.map((e, i) => ({
    a: corner(i || closed ? edges[(i + m - 1) % m] : undefined, e),
    b: corner(e, i < m - 1 || closed ? edges[(i + 1) % m] : undefined),
    kind: e.kind,
    line: e.kind === "exterior" ? (side === 1 ? "right" : "left") : "center",
  }));
}

/**
 * Opposite corners of a rectangular space, put on the near faces of the walls along its edges.
 * Zoomed out, the pointer can't tell a wall's two faces apart, and a space whose edge is on the far
 * one would swallow the wall and get another beside it.
 */
export function clearOfWalls(level: Level, a: P2, b: P2): [P2, P2] {
  const out: [[number, number], [number, number]] = [
    [a[0], a[1]],
    [b[0], b[1]],
  ];
  for (const w of Object.values(level.walls)) {
    if (w.kind === "divider") continue;
    const [p, q] = wallEnds(level, w);
    const k = Math.abs(p[0] - q[0]) < SAME ? 0 : Math.abs(p[1] - q[1]) < SAME ? 1 : undefined;
    if (k === undefined) continue;
    const o = k ? 0 : 1;
    // It has to run beside the space, not just touch its corner.
    const beside =
      Math.min(Math.max(p[o], q[o]), Math.max(a[o], b[o])) -
      Math.max(Math.min(p[o], q[o]), Math.min(a[o], b[o]));
    if (beside < 12) continue;
    const { left, right } = wallFaces(w);
    // Its left is toward lower x when it goes up, and toward higher y when it goes right.
    const up = q[o] > p[o] === (k === 1) ? 1 : -1;
    const [lo, hi] = [p[k] - (up > 0 ? right : left), p[k] + (up > 0 ? left : right)];
    for (const [i, from, to] of [
      [0, a, b],
      [1, b, a],
    ] as const) {
      const [far, near] = to[k] > from[k] ? [lo, hi] : [hi, lo];
      if (Math.abs(from[k] - far) < SAME && Math.abs(to[k] - from[k]) > hi - lo + 12)
        out[i][k] = near;
    }
  }
  return out;
}
