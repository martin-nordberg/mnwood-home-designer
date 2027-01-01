/**
 * Porches, decks and balconies (design §9.8) [SITE-07]: which of their edges are open, and what
 * stands along those. Columns reach up to the roof or the balcony over them. Railings go from one
 * column to the next, and leave room for steps.
 */

import { BEAM, halfAtRail } from "../data/platforms.ts";
import { floorHeights } from "../model/levels.ts";
import type { Building, LevelId, Platform, PlatformId } from "../model/types.ts";
import { ccw, spots } from "./features.ts";
import { outerFaces } from "./matching.ts";
import { roofHeight } from "./roofLines.ts";
import { type RoofPlan, roofPlans } from "./roofs.ts";
import { levelStairs } from "./stairs.ts";
import { inPolygon, type P2 } from "./wallGraph.ts";

export interface OpenStretch {
  edge: number;
  from: number;
  to: number;
  /** It ends at an open corner there, and not at a wall. */
  corner: [boolean, boolean];
}

export interface PlatformColumn {
  at: P2;
  /** Over the level's floor. */
  top: number;
  /** Along its edge, in degrees. */
  angle: number;
}

export interface PlatformPlan {
  id: PlatformId;
  platform: Platform;
  /** Counter-clockwise, in the level's coordinates. */
  outline: P2[];
  open: OpenStretch[];
  columns: PlatformColumn[];
  /** Posts of the railing where there's no column. */
  newels: P2[];
  /** Between the posts and columns, face to face. */
  rails: { a: P2; b: P2 }[];
  /** Over the columns: outlines, and their undersides. */
  beams: { outline: P2[]; z: number }[];
  /** Walls that close the ends of its roof, over the beams: along them, and up. */
  gables: { a: P2; b: P2; outline: P2[] }[];
  /** A flat ceiling under its roof. */
  ceiling?: number;
  /** Stretches one can step off, in the level's coordinates. */
  free: { a: P2; b: P2; out: P2 }[];
}

const unit = (a: P2, b: P2) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { l, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] as P2 };
};
type Side = { a: P2; b: P2; l: number; u: P2; out: P2 };
const sidesOf = (outline: readonly P2[]): Side[] =>
  outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length] as P2;
    const { l, u } = unit(a, b);
    return { a, b, l, u, out: [u[1], -u[0]] };
  });
const on = (s: Side, t: number, inward = 0): P2 => [
  s.a[0] + s.u[0] * t - s.out[0] * inward,
  s.a[1] + s.u[1] * t - s.out[1] * inward,
];

/** What's left of a stretch without some others. */
function without(length: number, closed: readonly P2[]): P2[] {
  let left: P2[] = [[0, length]];
  for (const [c, d] of closed)
    left = left.flatMap(([a, b]): P2[] =>
      d <= a || c >= b ? [[a, b]] : [[a, c] as P2, [d, b] as P2].filter(([x, y]) => y - x > 1),
    );
  return left;
}

/** The corner where two sides meet, moved in. */
function corner(p: Side, q: Side, inward: number): P2 {
  const det = p.u[0] * q.u[1] - p.u[1] * q.u[0];
  if (Math.abs(det) < 1e-6) return on(q, 0, inward);
  const [a, b] = [on(p, 0, inward), on(q, 0, inward)];
  const t = ((b[0] - a[0]) * q.u[1] - (b[1] - a[1]) * q.u[0]) / det;
  return [a[0] + p.u[0] * t, a[1] + p.u[1] * t];
}

/** Where the walls of its level stand along a side. */
const along = (b: Building, level: LevelId, s: Side): P2[] => {
  const l = b.levels[level];
  return (l ? outerFaces(l) : []).flatMap((f): P2[] => {
    if (f.out[0] * s.out[0] + f.out[1] * s.out[1] > -0.999) return [];
    if (Math.abs(s.a[0] * f.out[0] + s.a[1] * f.out[1] - f.off) > 1.5) return [];
    const at = (p: P2) => p[0] * -f.out[1] + p[1] * f.out[0];
    // A face runs the other way than the side.
    const start = at(s.a);
    return [[start - f.to, start - f.from]];
  });
};

/** The underside of the lowest thing over a place, above the level's floor. */
function over(
  b: Building,
  level: LevelId,
  p: P2,
  z: number,
): { z: number; roof?: string } | undefined {
  const floors = floorHeights(b);
  const floor = floors.get(level) ?? 0;
  const all: { z: number; roof?: string }[] = [];
  for (const r of roofPlans(b).values()) {
    if (
      !r.body ||
      !inPolygon(
        p,
        r.edges.map((e) => e.a),
      )
    )
      continue;
    const under = r.bearing - r.body.thickness - floor;
    all.push({ z: under, ...(r.roof.kind === "glass" ? {} : { roof: r.id }) });
  }
  for (const q of Object.values(b.platforms))
    if (q.level !== level && inPolygon(p, spots(q.points)))
      all.push({ z: (floors.get(q.level) ?? 0) + q.z - q.thickness - floor });
  return all.filter((x) => x.z > z + 60).sort((x, y) => x.z - y.z)[0];
}

/** What's open between a beam and the slopes of the roof over it. */
function end(b: Building, roof: RoofPlan, level: LevelId, [a, c]: [P2, P2], z: number) {
  const floor = floorHeights(b).get(level) ?? 0;
  const { l, u } = unit(a, c);
  const n = Math.max(2, 2 * Math.ceil(l / 24));
  const top = Array.from({ length: n + 1 }, (_, i): P2 => {
    const t = Math.min(l - 0.5, Math.max(0.5, (l * i) / n));
    const up = roofHeight(roof, [a[0] + u[0] * t, a[1] + u[1] * t]);
    const under = (up ?? 0) - (roof.body?.thickness ?? 0) - floor;
    return [(l * i) / n, Math.max(z, under)];
  });
  // Along an eave it's the same everywhere, and the ceiling closes it.
  const ups = top.map((p) => p[1]);
  if (Math.max(...ups) - Math.min(...ups) < 3) return undefined;
  // Without the points in the middle of a slope.
  const turns = top.filter((p, i) => {
    const [o, q] = [top[i - 1], top[i + 1]];
    return !o || !q || Math.abs(q[1] - 2 * p[1] + o[1]) > 0.01;
  });
  return { a, b: c, outline: [[0, z] as P2, [l, z] as P2, ...turns.reverse()] };
}

/** Columns stand with their outer faces a little in from the edge. */
const INSET = 2;
const RAIL_INSET = 4;
const NEWEL = 1.75;

function plan(b: Building, id: PlatformId, platform: Platform): PlatformPlan {
  const outline = ccw(spots(platform.points));
  const { level, z, columns: wanted, railing } = platform;
  const sides = sidesOf(outline);
  const open: OpenStretch[] = sides.flatMap((s, edge) =>
    without(s.l, along(b, level, s)).map(([from, to]) => ({
      edge,
      from,
      to,
      corner: [false, false] as [boolean, boolean],
    })),
  );
  for (const o of open) {
    const n = sides.length;
    const s = sides[o.edge] as Side;
    const before = open.find(
      (x) => x.edge === (o.edge + n - 1) % n && x.to > (sides[x.edge] as Side).l - 1,
    );
    const after = open.find((x) => x.edge === (o.edge + 1) % n && x.from < 1);
    o.corner = [o.from < 1 && !!before, o.to > s.l - 1 && !!after];
  }
  const steps = levelStairs(b, level).stairs.filter((s) => s.flush);
  const gaps = sides.map((s) =>
    steps.flatMap((x): P2[] => {
      const f = x.flights[0];
      if (!f || f.u[0] * s.out[0] + f.u[1] * s.out[1] > -0.99) return [];
      const run = (f.risers - 1) * x.stair.tread;
      const [ex, ey] = [f.at[0] + f.u[0] * run - s.a[0], f.at[1] + f.u[1] * run - s.a[1]];
      if (Math.abs(ex * s.out[0] + ey * s.out[1]) > 4) return [];
      const t = ex * s.u[0] + ey * s.u[1];
      return [[t - x.stair.width / 2, t + x.stair.width / 2]];
    }),
  );
  const taken = (edge: number, t: number, half: number) =>
    (gaps[edge] as P2[]).some(([c, d]) => t > c - half + 1 && t < d + half - 1);

  const half = wanted ? wanted.width / 2 : 0;
  const wide = wanted ? halfAtRail(wanted) : 0;
  const inset = wide + INSET;
  const columns: PlatformColumn[] = [];
  const stands = (at: P2, edge: number) => {
    const top = over(b, level, at, z);
    if (!top) return false;
    const u = (sides[edge] as Side).u;
    const angle = (Math.atan2(u[1], u[0]) * 180) / Math.PI;
    columns.push({ at, top: top.z - BEAM, angle: Math.round(angle * 1000) / 1000 });
    return true;
  };
  const newels: P2[] = [];
  const rails: PlatformPlan["rails"] = [];
  const free: PlatformPlan["free"] = [];
  const beams: PlatformPlan["beams"] = [];
  const gables: PlatformPlan["gables"] = [];
  // At the corners first: two stretches share one.
  const cornered = new Set<number>();
  sides.forEach((s, i) => {
    const before = sides[(i + sides.length - 1) % sides.length] as Side;
    if (!open.some((o) => o.edge === i && o.corner[0])) return;
    if (wanted && stands(corner(before, s, inset), i)) cornered.add(i);
    else if (railing) newels.push(corner(before, s, RAIL_INSET));
  });
  for (const o of open) {
    const s = sides[o.edge] as Side;
    const next = (o.edge + 1) % sides.length;
    /** Where the middles of the first and the last column are, or would be. */
    const ends = [
      o.corner[0] ? o.from + inset : o.from,
      o.corner[1] ? o.to - inset : o.to,
    ] as const;
    const stops: { t: number; half: number }[] = [];
    if (wanted) {
      const l = ends[1] - ends[0];
      let n = Math.max(1, Math.ceil(l / wanted.spacing - 0.05));
      // An odd number of bays, so that the way in the middle stays free.
      if (o.corner[0] && o.corner[1] && n % 2 === 0) n++;
      for (let k = 1; k < n; k++) {
        const t = ends[0] + (l * k) / n;
        if (!taken(o.edge, t, wide) && stands(on(s, t, inset), o.edge))
          stops.push({ t, half: wide });
      }
      const middle = over(b, level, on(s, (o.from + o.to) / 2, inset), z);
      if (middle) {
        const w = Math.max(3, half * 0.85);
        const edge = (inward: number): [P2, P2] => [
          o.corner[0]
            ? corner(sides[(o.edge + sides.length - 1) % sides.length] as Side, s, inward)
            : on(s, o.from, inward),
          o.corner[1] ? corner(s, sides[next] as Side, inward) : on(s, o.to, inward),
        ];
        const [a, c] = edge(inset - w);
        const [d, e] = edge(inset + w);
        beams.push({ outline: [a, c, e, d], z: middle.z - BEAM });
        const roof = middle.roof ? roofPlans(b).get(middle.roof) : undefined;
        const gable = roof && end(b, roof, level, edge(inset), middle.z);
        if (gable) gables.push(gable);
      }
    }
    // The railing stands in line with the columns, or near the edge.
    const line = stops.length || cornered.has(o.edge) || cornered.has(next) ? inset : RAIL_INSET;
    const stop = (k: 0 | 1, has: boolean) =>
      o.corner[k]
        ? { t: k ? o.to - line : o.from + line, half: has ? wide : NEWEL }
        : { t: k ? o.to : o.from, half: 0 };
    const list = [stop(0, cornered.has(o.edge)), ...stops, stop(1, cornered.has(next))];
    for (const [c, d] of gaps[o.edge] as P2[])
      if (railing && d > o.from && c < o.to) {
        list.push({ t: c - NEWEL, half: NEWEL }, { t: d + NEWEL, half: NEWEL });
        newels.push(on(s, c - NEWEL, line), on(s, d + NEWEL, line));
      }
    list.sort((x, y) => x.t - y.t);
    const clear = without(s.l, gaps[o.edge] as P2[]);
    if (!railing) {
      for (const [x, y] of clear) {
        const [from, to] = [Math.max(x, o.from), Math.min(y, o.to)];
        if (to - from > 24) free.push({ a: on(s, from), b: on(s, to), out: s.out });
      }
      continue;
    }
    for (const [i, q] of list.slice(1).entries()) {
      const p = list[i] as (typeof list)[0];
      const [x, y] = [p.t + p.half, q.t - q.half];
      if (y - x < 3 || (gaps[o.edge] as P2[]).some(([c, d]) => (x + y) / 2 > c && (x + y) / 2 < d))
        continue;
      // Posts in between, so that none is longer than a railing can be.
      const n = Math.max(1, Math.ceil((y - x) / 99));
      for (let k = 0; k < n; k++) {
        const cut = (m: number) => x + ((y - x) * m) / n;
        rails.push({
          a: on(s, cut(k) + (k ? NEWEL : 0), line),
          b: on(s, cut(k + 1) - (k < n - 1 ? NEWEL : 0), line),
        });
        if (k) newels.push(on(s, cut(k), line));
      }
    }
  }
  const middle: P2 = [
    outline.reduce((n, p) => n + p[0], 0) / outline.length,
    outline.reduce((n, p) => n + p[1], 0) / outline.length,
  ];
  const top = inPolygon(middle, outline) ? over(b, level, middle, z) : undefined;
  const roof = top?.roof ? roofPlans(b).get(top.roof) : undefined;
  const covered =
    roof &&
    outline.every((p) => {
      const q: P2 = [p[0] + (middle[0] - p[0]) * 0.02, p[1] + (middle[1] - p[1]) * 0.02];
      return inPolygon(
        q,
        roof.edges.map((e) => e.a),
      );
    });
  return {
    id,
    platform,
    outline,
    open,
    columns,
    newels,
    rails,
    beams,
    gables,
    free,
    ...(top && covered ? { ceiling: top.z } : {}),
  };
}

const known = new WeakMap<Building, Map<PlatformId, PlatformPlan>>();

export function platformPlans(b: Building): ReadonlyMap<PlatformId, PlatformPlan> {
  const hit = known.get(b);
  if (hit) return hit;
  const out = new Map(Object.entries(b.platforms).map(([id, p]) => [id, plan(b, id, p)] as const));
  known.set(b, out);
  return out;
}

export const platformsOn = (b: Building, level: LevelId): PlatformPlan[] =>
  [...platformPlans(b).values()].filter((p) => p.platform.level === level);

/** The open side nearest to a place outside a platform, for its steps. */
export function openSide(p: PlatformPlan, at: P2, reach: number) {
  let best: { point: P2; out: P2; t: number; from: number; to: number; a: P2; u: P2 } | undefined;
  let least = reach;
  const sides = sidesOf(p.outline);
  for (const o of p.open) {
    const s = sides[o.edge] as Side;
    const [dx, dy] = [at[0] - s.a[0], at[1] - s.a[1]];
    const off = dx * s.out[0] + dy * s.out[1];
    const t = dx * s.u[0] + dy * s.u[1];
    const beside = Math.max(0, o.from - t, t - o.to);
    const d = Math.hypot(off, beside);
    if (off < -12 || d >= least) continue;
    least = d;
    const on = Math.min(o.to, Math.max(o.from, t));
    best = {
      point: [s.a[0] + s.u[0] * on, s.a[1] + s.u[1] * on],
      out: s.out,
      t: on,
      from: o.from,
      to: o.to,
      a: s.a,
      u: s.u,
    };
  }
  return best;
}
