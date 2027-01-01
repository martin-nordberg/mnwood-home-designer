/**
 * Trim on the outside (design §9.4) [TRIM-06]: corner boards, a water table and belt courses, the
 * frieze under the eaves and along the gables, shutters, and the surround of the entry.
 */

import { headRise } from "../data/openingStyles.ts";
import { isWindow } from "../data/openings.ts";
import { PILASTER, SHUTTER_GAP, SHUTTER_LEAST, SHUTTER_MOST } from "../data/outside.ts";
import { CROWNS, OUTSIDE_CASING } from "../data/profiles.ts";
import type { Prism, SolidSpec } from "../geometry/solids.ts";
import type {
  Building,
  Level,
  LevelId,
  Opening,
  OpeningId,
  OutsideTrim,
  ShutterStyle,
  SurroundStyle,
} from "../model/types.ts";
import type { Beside } from "./beside.ts";
import { ccw } from "./features.ts";
import { surface } from "./finishes.ts";
import { levelGraph } from "./levelGraph.ts";
import { onWall, openingAxes, outward } from "./openings.ts";
import { type Piece, piece, r3 } from "./pieces.ts";
import { roofHeight } from "./roofLines.ts";
import type { RoofPlan } from "./roofs.ts";
import { inPolygon, type P2 } from "./wallGraph.ts";

const point = ([x, y]: P2): P2 => [r3(x), r3(y)];
const box = (x: P2, y: P2, z: P2, slot = 0): Prism => ({
  outline: [
    [
      [x[0], y[0]],
      [x[1], y[0]],
      [x[1], y[1]],
      [x[0], y[1]],
    ].map(([a, b]): P2 => [r3(a as number), r3(b as number)]),
  ],
  z: [r3(z[0]), r3(z[1])],
  slot,
});
/** Its outline is along X and up, and `y` is how far out it goes. */
const upright = (outline: P2[], y: P2, slot = 0): Prism => ({
  outline: [outline.map(point)],
  z: [r3(y[0]), r3(y[1])],
  slot,
  upright: true,
});

/** The underside of a roof along a line under it: how far along, and how high over a floor. */
export function undersideAlong(roof: RoofPlan, a: P2, b: P2, floor: number): P2[] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const n = Math.max(2, 2 * Math.ceil(l / 24));
  const all = Array.from({ length: n + 1 }, (_, i): P2 => {
    const t = Math.min(l - 0.5, Math.max(0.5, (l * i) / n));
    const top = roofHeight(roof, [a[0] + u[0] * t, a[1] + u[1] * t]);
    return [(l * i) / n, (top ?? roof.bearing) - (roof.body?.thickness ?? 0) - floor];
  });
  // Without the points in the middle of a slope.
  return all.filter((p, i) => {
    const [o, q] = [all[i - 1], all[i + 1]];
    return !o || !q || Math.abs(q[1] - 2 * p[1] + o[1]) > 0.01;
  });
}

interface Corner {
  at: P2;
  /** The ways along both walls, and out of them. */
  before: P2;
  after: P2;
  n: [P2, P2];
  /** Out, so far that both faces are one inch further. */
  miter: P2;
  convex: boolean;
}

/** The corners of an outline, without those that don't turn. */
function cornersOf(outline: readonly P2[]): Corner[] {
  const ring = outline.filter((p, i) => {
    const [a, b] = [outline.at(i - 1) as P2, outline[(i + 1) % outline.length] as P2];
    const cross = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
    return Math.abs(cross) > 0.01 * Math.hypot(b[0] - a[0], b[1] - a[1]);
  });
  const way = (a: P2, b: P2): P2 => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  return ring.map((at, i) => {
    const before = way(ring.at(i - 1) as P2, at);
    const after = way(at, ring[(i + 1) % ring.length] as P2);
    const n: [P2, P2] = [
      [before[1], -before[0]],
      [after[1], -after[0]],
    ];
    const m: P2 = [n[0][0] + n[1][0], n[0][1] + n[1][1]];
    const k = m[0] * n[0][0] + m[1] * n[0][1] || 1;
    return {
      at,
      before,
      after,
      n,
      miter: [m[0] / k, m[1] / k],
      convex: before[0] * after[1] - before[1] * after[0] > 0.3,
    };
  });
}

const move = (p: P2, u: P2, by: number): P2 => [p[0] + u[0] * by, p[1] + u[1] * by];

/** The top of a level's outer wall at a place: its ceiling, or the roof over it. */
function topAt(level: Level, beside: Beside, at: P2, inward: P2): number {
  const p = move(at, inward, 1);
  const tops = (beside.covers ?? []).flatMap((c) => {
    if (!c.body || !inPolygon(p, c.body.walls)) return [];
    const z = roofHeight(c, p);
    return z === undefined ? [] : [z - c.body.thickness - c.floor];
  });
  return tops.length ? Math.max(level.ceiling, ...tops) : level.ceiling;
}

function* boards(level: Level, beside: Beside, t: OutsideTrim): Generator<Piece> {
  const foot = -level.floorThickness;
  const trim = [surface("outTrim")];
  for (const [n, outline] of levelGraph(level).outlines.entries()) {
    const corners = cornersOf(ccw(outline));
    const width = t.corners;
    if (width)
      for (const [i, c] of corners.entries()) {
        if (!c.convex) continue;
        const thick = 1;
        const [a, b] = [move(c.at, c.before, -width), move(c.at, c.after, width)];
        yield piece({
          id: `corner:${n}:${i}`,
          spec: {
            prisms: [
              {
                outline: [
                  ccw([
                    a,
                    c.at,
                    b,
                    move(b, c.n[1], thick),
                    move(c.at, c.miter, thick),
                    move(a, c.n[0], thick),
                  ]).map(point),
                ],
                z: [r3(foot), r3(topAt(level, beside, c.at, [-c.miter[0], -c.miter[1]]))],
                slot: 0,
              },
            ],
          },
          at: [0, 0, 0],
          angle: 0,
          surfaces: trim,
          out: point(c.miter),
        });
      }
    const size = beside.first ? t.base : t.belt;
    if (!size) continue;
    for (const [i, c] of corners.entries()) {
      const d = corners[(i + 1) % corners.length] as Corner;
      const band = (by: number): P2[] => [
        c.at,
        d.at,
        move(d.at, d.miter, by),
        move(c.at, c.miter, by),
      ];
      const z = foot + size;
      yield piece({
        id: `band:${n}:${i}`,
        spec: {
          prisms: [
            { outline: [ccw(band(1.25)).map(point)], z: [r3(foot), r3(z - 1)], slot: 0 },
            { outline: [ccw(band(2)).map(point)], z: [r3(z - 1), r3(z)], slot: 0 },
          ],
        },
        at: [0, 0, 0],
        angle: 0,
        surfaces: trim,
        out: point(c.n[1]),
      });
    }
  }
}

/** Under the eaves it's level, with a molding. Along a gable it goes up with the roof. */
function* friezes(beside: Beside, t: OutsideTrim): Generator<Piece> {
  const { frieze } = t;
  if (!frieze) return;
  const crown = CROWNS[frieze.molding];
  const molding = crown ? Math.min(4.5, Math.max(2.5, frieze.size * 0.4)) : 0;
  for (const r of beside.roofs ?? []) {
    if (!r.body || !r.covers || r.roof.kind === "glass") continue;
    const item = { kind: "roof", id: r.id } as const;
    const high = (raise = 0) => r.bearing - r.floor - (r.body?.thickness ?? 0) + raise;
    const level = r.edges.map((e) => e.spec.kind === "slope" && !e.spec.raise);
    const count = r.edges.length;
    const runs: { points: P2[]; closed: boolean }[] = [];
    if (level.every(Boolean)) runs.push({ points: r.edges.map((e) => e.a), closed: true });
    else
      for (let i = 0; i < count; i++) {
        if (!level[i] || level[(i + count - 1) % count]) continue;
        const points: P2[] = [(r.edges[i] as RoofPlan["edges"][0]).a];
        for (let k = i; level[k % count]; k++)
          points.push((r.edges[k % count] as RoofPlan["edges"][0]).b);
        runs.push({ points, closed: false });
      }
    const z = high();
    for (const [i, run] of runs.entries()) {
      // The outside is on the left of a path that goes around clockwise.
      const path = [...run.points].reverse();
      const origin = path[0] as P2;
      const local = path.map((p): P2 => [r3(p[0] - origin[0]), r3(p[1] - origin[1])]);
      const flat: P2[] = [
        [0.75, z - frieze.size],
        [0.75, z],
      ];
      const blocks: Prism[] = [];
      if (frieze.dentils) {
        const low = z - molding - 2.25;
        const legs = run.closed ? path.length : path.length - 1;
        for (let k = 0; k < legs; k++) {
          const [a, b] = [local[k] as P2, local[(k + 1) % local.length] as P2];
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
          const n: P2 = [-u[1], u[0]];
          const many = Math.max(1, Math.round(l / 4));
          for (let j = 0; j < many; j++) {
            const m = ((j + 0.5) * l) / many;
            const c = (x: number, y: number): P2 =>
              point([a[0] + u[0] * (m + x) + n[0] * y, a[1] + u[1] * (m + x) + n[1] * y]);
            blocks.push({
              outline: [[c(-1, 0.7), c(1, 0.7), c(1, 2), c(-1, 2)]],
              z: [r3(low), r3(low + 2.25)],
              slot: 0,
            });
          }
        }
      }
      yield piece({
        id: `frieze:${r.id}:${i}`,
        item,
        spec: {
          prisms: blocks,
          sweeps: [
            { profile: flat.map(point), path: local, closed: run.closed, slot: 0 },
            ...(crown
              ? [
                  {
                    profile: crown
                      .outline(molding)
                      .map(([x, y]) => point([x + 0.75, y + z - 0.05])),
                    path: local,
                    closed: run.closed,
                    slot: 0,
                  },
                ]
              : []),
          ],
        },
        at: [origin[0], origin[1], 0],
        angle: 0,
        surfaces: [surface("outTrim")],
      });
    }
    for (const [i, e] of r.edges.entries()) {
      if (e.spec.kind !== "gable" || e.against) continue;
      const top = undersideAlong(r, e.a, e.b, r.floor);
      const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      const rise = Math.max(...top.map((p) => p[1])) - Math.min(...top.map((p) => p[1]));
      if (rise < 3) continue;
      // As wide as it is under the eaves, measured square to the slope.
      const [p, q] = top as [P2, P2];
      const slope = Math.hypot(1, (q[1] - p[1]) / (q[0] - p[0] || 1));
      const down = frieze.size * slope;
      const outline = [...top.map(([x, y]): P2 => [x, y - down]), ...[...top].reverse()];
      yield piece({
        id: `rake:${r.id}:${i}`,
        item,
        spec: { prisms: [upright(outline, [-0.75, 0])] },
        at: [e.a[0], e.a[1], 0],
        angle: Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]),
        surfaces: [surface("outTrim")],
        out: point([(e.b[1] - e.a[1]) / l, -(e.b[0] - e.a[0]) / l]),
      });
    }
  }
}

/** One shutter from its middle foot up. Y is out of the wall. */
function shutterSpec(style: ShutterStyle, width: number, height: number): SolidSpec {
  const h = width / 2;
  const [back, front] = [0.25, 1.5];
  const out: Prism[] = [];
  if (style === "board") {
    const n = Math.max(2, Math.round(width / 5));
    for (let i = 0; i < n; i++) {
      const x = -h + (i * width) / n;
      out.push(
        box([x + (i ? 0.1 : 0), x + width / n - (i < n - 1 ? 0.1 : 0)], [back, 1], [0, height]),
      );
    }
    for (const z of [height * 0.16, height * 0.84])
      out.push(box([-h + 0.5, h - 0.5], [1, 1.75], [z - 2, z + 2]));
    return { prisms: out };
  }
  const stile = 2;
  const middle = height * 0.45;
  out.push(box([-h, -h + stile], [back, front], [0, height]));
  out.push(box([h - stile, h], [back, front], [0, height]));
  const rails: P2[] = [
    [0, 4],
    [middle - 1.5, middle + 1.5],
    [height - 3, height],
  ];
  for (const z of rails) out.push(box([-h + stile, h - stile], [back, front], z));
  const x: P2 = [-h + stile, h - stile];
  for (const [lo, hi] of [
    [4, middle - 1.5],
    [middle + 1.5, height - 3],
  ] as P2[]) {
    out.push(box(x, [back, 0.6], [lo, hi]));
    if (style === "paneled") {
      if (hi - lo > 5 && x[1] - x[0] > 4)
        out.push(box([x[0] + 1.25, x[1] - 1.25], [0.6, 1.2], [lo + 1.25, hi - 1.25]));
      continue;
    }
    const n = Math.max(1, Math.round((hi - lo) / 2.2));
    for (let i = 0; i < n; i++) {
      const z = lo + ((hi - lo) * i) / n;
      out.push(box(x, [0.6, 1.25], [z + 0.15, z + (hi - lo) / n - 0.65]));
    }
  }
  return { prisms: out };
}

/** Around a door, whose sill is at 0. Y is out of the wall. */
function surroundSpec(
  style: SurroundStyle,
  width: number,
  height: number,
  casing: number,
): SolidSpec {
  const inner = width / 2 + casing;
  const outer = inner + PILASTER;
  const top = height + casing;
  const out: Prism[] = [];
  for (const k of [-1, 1]) {
    const c = k * (inner + PILASTER / 2);
    const part = (half: number, proud: number, z: P2) =>
      out.push(box([c - half, c + half], [0, proud], z));
    const h = PILASTER / 2;
    part(h + 0.6, 2.75, [0, 7]);
    part(h, 2, [7, top - 5]);
    part(h + 0.4, 2.4, [top - 5, top - 4.25]);
    part(h, 2, [top - 4.25, top - 2]);
    part(h + 0.8, 2.9, [top - 2, top]);
    // Flutes, as raised strips.
    for (const x of [-1.9, 0, 1.9]) part2(c + x, [10, top - 8]);
  }
  function part2(x: number, z: P2) {
    out.push(box([x - 0.5, x + 0.5], [2, 2.3], z));
  }
  const over = (more: number, proud: number, z: P2) =>
    out.push(box([-outer - more, outer + more], [0, proud], z));
  over(0, 2, [top, top + 3]);
  over(0.3, 2.4, [top + 3, top + 3.75]);
  over(0, 1.8, [top + 3.75, top + 9]);
  over(1, 3, [top + 9, top + 10]);
  over(2.2, 4.5, [top + 10, top + 11.25]);
  over(3.2, 5.5, [top + 11.25, top + 12.5]);
  const z = top + 12.5;
  const half = outer + 3.2;
  if (style === "pediment") {
    const rise = half * 0.5;
    const s = Math.hypot(half, rise) / half;
    const bar = (proud: number, from: number, to: number) => {
      const [a, b] = [from * s, to * s];
      const at = (d: number): P2[] => {
        // The underside of the sloping cornice, this far down.
        const r = rise - d;
        const w = (r / rise) * half;
        return [
          [-w, z],
          [0, z + r],
          [w, z],
        ];
      };
      const [p, q] = [at(a), at(b)] as [[P2, P2, P2], [P2, P2, P2]];
      out.push(upright([p[2], p[1], p[0], q[0], q[1], q[2]], [-proud, 0]));
    };
    out.push(
      upright(
        [
          [-half + 1, z],
          [half - 1, z],
          [0, z + rise - 1],
        ],
        [-1.6, 0],
      ),
    );
    bar(5.5, 0, 1.25);
    bar(4.5, 1.25, 2.5);
    bar(3, 2.5, 3.5);
  }
  if (style === "arched") {
    const rise = half * 0.36;
    const arc = (d: number): P2[] => {
      const [w, h] = [half - d * 1.6, rise - d];
      const radius = (w * w + h * h) / (2 * h);
      const most = Math.asin(Math.min(1, w / radius));
      return Array.from({ length: 21 }, (_, i): P2 => {
        const a = -most + (2 * most * i) / 20;
        return [radius * Math.sin(a), z + h - radius * (1 - Math.cos(a))];
      });
    };
    out.push(upright([...arc(1)].reverse(), [-1.6, 0]));
    for (const [proud, from, to] of [
      [5.5, 0, 1.25],
      [4.5, 1.25, 2.5],
      [3, 2.5, 3.5],
    ] as const)
      out.push(upright([...[...arc(from)].reverse(), ...arc(to)], [-proud, 0]));
  }
  // Upright parts stand on the other side of their line.
  return {
    prisms: out.map((p) => (p.upright ? { ...p, z: [-p.z[1], -p.z[0]] as [number, number] } : p)),
  };
}

const isEntry = (o: Opening) => (o.type === "hinged" || o.type === "double") && o.width >= 30;

/** The front door: on the front of the first floor, nearest to the middle. Under a roof it's plain. */
export function entryDoor(b: Building, id: LevelId): OpeningId | undefined {
  const level = b.levels[id];
  if (!level || id !== b.firstFloor) return undefined;
  const xs = levelGraph(level).outlines.flatMap((o) => o.map((p) => p[0]));
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  let best: OpeningId | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const [key, o] of Object.entries(level.openings)) {
    const w = isEntry(o) ? openingAxes(level, o) : undefined;
    const out = w && outward(level, o);
    if (!w || !out || out[1] > -0.9) continue;
    const at = onWall(w, o.at, 0);
    const front: P2 = [at[0] + out[0] * 24, at[1] + out[1] * 24];
    const d = Math.abs(at[0] - middle);
    if (d >= least) continue;
    least = d;
    const covered = Object.values(b.roofs).some(
      (r) =>
        "points" in r.outline &&
        inPolygon(
          front,
          r.outline.points.map((p): P2 => [p.x, p.y]),
        ),
    );
    best = covered ? undefined : key;
  }
  return best;
}

/** How wide the casing is around windows and doors outside. */
export const outsideCasing = (t: OutsideTrim): number =>
  t.casing?.profile === "none" ? 0 : (t.casing?.size ?? OUTSIDE_CASING.size);

/** Shutters need their own width of free wall on both sides. */
export function shutterWidth(level: Level, o: Opening, casing: number): number | undefined {
  if (!isWindow(o.type) || o.type === "bay") return undefined;
  const width = o.width / 2;
  if (width > SHUTTER_MOST || width < SHUTTER_LEAST) return undefined;
  const reach = o.width / 2 + casing + SHUTTER_GAP + width;
  const s = levelGraph(level).segments.find(
    (x) => x.wall === o.host.wall && o.at >= x.start && o.at <= x.end,
  );
  if (!s || o.at - reach < s.start + 1 || o.at + reach > s.end - 1) return undefined;
  const crowded = Object.values(level.openings).some((p) => {
    if (p === o || p.host.wall !== o.host.wall) return false;
    if (p.sill >= o.sill + o.height || p.sill + p.height <= o.sill) return false;
    // A window beside it needs room for its own.
    const own = isWindow(p.type) && p.width <= 2 * SHUTTER_MOST ? SHUTTER_GAP + p.width / 2 : 0;
    return Math.abs(p.at - o.at) < reach + p.width / 2 + casing + own;
  });
  return crowded ? undefined : width;
}

function* onOpenings(level: Level, beside: Beside, t: OutsideTrim): Generator<Piece> {
  const casing = outsideCasing(t);
  for (const [id, o] of Object.entries(level.openings)) {
    const shutters = o.shutters ?? t.shutters;
    const surround = o.surround ?? (beside.entry === id ? t.entry : undefined);
    if ((!shutters || shutters === "none") && (!surround || surround === "none")) continue;
    const w = openingAxes(level, o);
    const out = w && outward(level, o);
    if (!w || !out) continue;
    const left = -w.u[1] * out[0] + w.u[0] * out[1] > 0;
    const face = left ? w.left : w.right;
    // X goes to the left of someone who looks at the house.
    const k = left ? 1 : -1;
    const angle = Math.atan2(w.u[1] * k, w.u[0] * k);
    const base = { item: { kind: "opening", id } as const, angle, out };
    const own = (key: string) => ({ kind: "opening" as const, id, key, finishes: o.finishes });
    if (shutters && shutters !== "none") {
      const width = shutterWidth(level, o, casing);
      if (width) {
        const spec = shutterSpec(shutters, r3(width), r3(o.height - headRise(o)));
        for (const side of [-1, 1]) {
          const off = o.width / 2 + casing + SHUTTER_GAP + width / 2;
          const [x, y] = onWall(w, o.at + side * off, face);
          yield piece({
            ...base,
            id: `opening:${id}:shutter:${side}`,
            spec,
            at: [x, y, o.sill],
            surfaces: [surface("shutter", own("shutter"))],
          });
        }
      }
    }
    if (surround && surround !== "none" && isEntry(o)) {
      const [x, y] = onWall(w, o.at, face);
      yield piece({
        ...base,
        id: `opening:${id}:surround`,
        spec: surroundSpec(surround, o.width, o.height, casing),
        at: [x, y, o.sill],
        surfaces: [surface("outTrim", own("surround"))],
      });
    }
  }
}

export function* outsidePieces(level: Level, beside: Beside): Generator<Piece> {
  const t = beside.outside ?? {};
  if (!beside.cellar && !level.attic) yield* boards(level, beside, t);
  yield* friezes(beside, t);
  if (!beside.cellar) yield* onOpenings(level, beside, t);
}
