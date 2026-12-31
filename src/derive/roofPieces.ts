/** Roofs in 3-D (design §8.4), and what they do to the walls and ceilings under them. */

import { SURFACES } from "../data/looks.ts";
import type { P3 } from "../geometry/roofs/solve.ts";
import type { Prism, RoofBody, RoofSolid } from "../geometry/solids.ts";
import type { Finish, Level, Role, Room, Wall } from "../model/types.ts";
import type { ChimneyPlan } from "./chimneys.ts";
import { DORMER_WALL, type DormerPlan } from "./dormers.ts";
import { fixed, surface } from "./finishes.ts";
import { type Piece, piece, r3 } from "./pieces.ts";
import { clipLine } from "./roofLines.ts";
import type { RoofPlan } from "./roofs.ts";
import { unitSpec } from "./units.ts";
import { inPolygon, type P2 } from "./wallGraph.ts";

/** Rounded, as the keys of pieces are. */
const point = ([x, y]: P2): P2 => [r3(x), r3(y)];

/** The same roof, seen from a piece's own place. */
export function placed(
  r: RoofBody,
  [x, y, z]: readonly [number, number, number],
  angle = 0,
): RoofBody {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (p: P2): P2 =>
    point([(p[0] - x) * c + (p[1] - y) * s, (p[1] - y) * c - (p[0] - x) * s]);
  return {
    ...r,
    faces: r.faces.map((loops) =>
      loops.map((loop) => loop.map((p) => [...at([p[0], p[1]]), r3(p[2] - z)] as const)),
    ),
    walls: r.walls.map(at),
    eave: r3(r.eave - z),
    top: r3(r.top - z),
    rest: r3(r.rest - z),
  };
}

type Kind = "roof" | "dormer" | "chimney";
/** Its own surfaces: the covering, the trim at its edges, and so on. */
const has =
  (kind: Kind, id: string, finishes: Record<string, Finish> | undefined) =>
  (role: Role, key: string = role, base?: string) =>
    surface(role, { kind, id, key, finishes }, undefined, base);

export function* roofPieces(r: RoofPlan): Generator<Piece> {
  const as = has("roof", r.id, r.roof.finishes);
  const item = { kind: "roof", id: r.id } as const;
  if (!r.solid) {
    // It can't be worked out: a flat lid, until it's put right.
    const lid = r.result.ok ? [] : r.result.lid;
    if (lid.length < 3) return;
    const prism: Prism = { outline: [lid.map(point)], z: [0, r.roof.thickness], slot: 0 };
    yield piece({
      id: `roof:${r.id}`,
      item,
      spec: { prisms: [prism] },
      at: [0, 0, r.bearing - r.floor - r.roof.thickness],
      angle: 0,
      surfaces: [as("roof")],
    });
    return;
  }
  const at = [0, 0, r.floor] as const;
  const { own, layers, rooms, cuts } = r.solid;
  const solid: RoofSolid = {
    own: placed(own, at),
    layers: layers.map((b) => placed(b, at)),
    rooms: rooms.map((b) => placed(b, at)),
    cuts: cuts.map((c) => ({
      outline: c.outline.map(point),
      z: [r3(c.z[0] - r.floor), r3(c.z[1] - r.floor)],
    })),
  };
  if (r.roof.kind === "glass") {
    const low = { ...solid.own, faces: solid.own.faces.map((f) => f.map((l) => l.map(lower))) };
    yield piece({
      id: `roof:${r.id}:glass`,
      item,
      spec: { prisms: [], roof: { ...solid, own: { ...low, thickness: PANE } } },
      at: [0, 0, 0],
      angle: 0,
      surfaces: [0, 1, 2].map(() => fixed(SURFACES.glass)),
      glass: true,
    });
    solid.only = bars(r).map((s) => s.map(point));
    if (!solid.only.length) return;
  }
  yield piece({
    id: `roof:${r.id}`,
    item,
    spec: { prisms: [], roof: solid },
    at: [0, 0, 0],
    angle: 0,
    surfaces: [as(r.roof.kind === "glass" ? "outTrim" : "roof"), as("outTrim"), as("outTrim")],
  });
}

/** A dormer: its roof, its three walls and their windows [ROOF-04]. */
export function* dormerPieces(r: RoofPlan, d: DormerPlan): Generator<Piece> {
  if (!d.solid || !d.body || !r.body) return;
  const item = { kind: "dormer", id: d.id } as const;
  const as = has("dormer", d.id, d.dormer.finishes);
  const at = [d.front[0], d.front[1], r.floor] as const;
  const angle = Math.atan2(d.u[1], d.u[0]);
  const base = { item, at: [at[0], at[1], 0] as [number, number, number], angle };
  const own = placed(d.body, at, angle);
  const host = placed(r.body, at, angle);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  yield piece({
    ...base,
    id: `dormer:${d.id}:roof`,
    spec: {
      prisms: [],
      roof: {
        own,
        layers: [host],
        rooms: [host],
        cuts: d.solid.cuts.map((x) => ({
          outline: x.outline.map(([x, y]) =>
            point([(x - at[0]) * c + (y - at[1]) * s, (y - at[1]) * c - (x - at[0]) * s]),
          ),
          z: [r3(x.z[0] - r.floor), r3(x.z[1] - r.floor)],
        })),
      },
    },
    surfaces: [as("roof"), as("outTrim"), as("outTrim")],
  });
  // The front is along X, and the sides run back from it.
  const half = r3(d.dormer.width / 2);
  const back = r3(d.back);
  const t = DORMER_WALL;
  const low = r3(d.base - r.floor - 2 * r.body.thickness - 24);
  const under = { roofs: [own], rises: true, keeps: false, over: host };
  const { width, height, type, grille } = d.dormer.windows;
  const sill = r3(d.sill - r.floor);
  const rect = (x0: number, x1: number, y0: number, y1: number): P2[] => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  // The three walls are one piece, so that no seam shows at the corners.
  const [front, inner]: [P2[], P2[]] = [
    [
      [-half, back],
      [-half, 0],
      [half, 0],
      [half, back],
    ],
    [
      [half - t, back],
      [half - t, t],
      [-half + t, t],
      [-half + t, back],
    ],
  ];
  const walls: Prism = {
    outline: [[...front, ...inner]],
    z: [low, low + 1],
    slot: 0,
    under,
    faces: [0, 1, 2].map((n) => ({ line: [front[n], front[n + 1]] as [P2, P2], slot: 1 })),
    cuts: d.windows.map((x) => ({
      outline: rect(r3(x - width / 2), r3(x + width / 2), -1, t + 1),
      z: [sill, sill + height] as [number, number],
      slot: 2,
    })),
  };
  yield piece({
    ...base,
    id: `dormer:${d.id}:walls`,
    spec: { prisms: [walls] },
    surfaces: [as("wall"), as("siding"), as("outTrim")],
  });
  const { solid, glass } = unitSpec({
    type,
    width,
    height,
    thickness: t,
    ...(grille ? { grille } : {}),
  });
  for (const [i, x] of d.windows.entries()) {
    const spot: [number, number, number] = [
      at[0] + d.u[0] * x + (d.w[0] * t) / 2,
      at[1] + d.u[1] * x + (d.w[1] * t) / 2,
      sill,
    ];
    const id = `dormer:${d.id}:window:${i}`;
    // Y goes into the house.
    const surfaces = [as("trim"), as("trim"), as("outTrim"), as("outTrim")];
    yield piece({ item, id, spec: solid, at: spot, angle, surfaces });
    if (glass)
      yield piece({
        item,
        id: `${id}:glass`,
        spec: glass,
        at: spot,
        angle,
        surfaces: [fixed(SURFACES.glass)],
        glass: true,
      });
  }
}

/** The part of a chimney on one level: up to the next one, or all the way with its cap. */
export function chimneyPiece(c: ChimneyPlan, floor: number, to: number | undefined, from: string) {
  const { width, depth, angle, finishes } = c.chimney;
  const as = has("chimney", c.id, finishes);
  const box = (more: number, z: [number, number], slot: number): Prism => {
    const [x, y] = [r3(width / 2 + more), r3(depth / 2 + more)];
    return {
      outline: [
        [
          [-x, -y],
          [x, -y],
          [x, y],
          [-x, y],
        ],
      ],
      z: [r3(z[0] - floor), r3(z[1] - floor)],
      slot,
    };
  };
  const { top } = c;
  const prisms =
    to !== undefined
      ? [box(0, [c.bottom, to], 0)]
      : [
          box(0, [c.bottom, top - 4], 0),
          box(2, [top - 4, top], 1),
          box(-Math.min(width, depth) / 4, [top, top + 8], 0),
        ];
  return piece({
    id: `chimney:${c.id}`,
    item: { kind: "chimney", id: c.id, level: from },
    spec: { prisms },
    at: [c.chimney.x, c.chimney.y, 0],
    angle: (angle * Math.PI) / 180,
    surfaces: [as("masonry"), as("masonry", "cap", SURFACES.cap)],
  });
}

const PANE = 0.4;
/** The panes lie in the bars, a little below their tops. */
const lower = (p: P3): P3 => [p[0], p[1], r3(p[2] - 0.8)];
const BAR = 2.5;
const BAR_SPACING = 30;

/** The bars of a glass roof: around each of its faces, and up the slopes [ROOF-05]. */
function bars(r: RoofPlan): P2[][] {
  if (!r.result.ok) return [];
  const out: P2[][] = [];
  const add = (a: P2, b: P2) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1) return;
    const [x, y] = [((b[0] - a[0]) / l) * (BAR / 2), ((b[1] - a[1]) / l) * (BAR / 2)];
    out.push([
      [a[0] - x + y, a[1] - y - x],
      [b[0] + x + y, b[1] + y - x],
      [b[0] + x - y, b[1] + y + x],
      [a[0] - x - y, a[1] - y + x],
    ]);
  };
  for (const f of r.result.roof.faces) {
    if (!f.speed) continue;
    const loops = f.loops.map((l) => l.map(([x, y]): P2 => [x, y]));
    for (const l of loops) {
      for (const [i, a] of l.entries()) add(a, l[(i + 1) % l.length] as P2);
    }
    const e = r.edges[f.edge];
    if (!e) continue;
    const long = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    const u: P2 = [(e.b[0] - e.a[0]) / long, (e.b[1] - e.a[1]) / long];
    const all = loops.flat();
    const along = all.map((p) => (p[0] - e.a[0]) * u[0] + (p[1] - e.a[1]) * u[1]);
    const up = all.map((p) => -(p[0] - e.a[0]) * u[1] + (p[1] - e.a[1]) * u[0]);
    const [t0, t1] = [Math.min(...along), Math.max(...along)];
    const [s0, s1] = [Math.min(...up) - 1, Math.max(...up) + 1];
    const n = Math.max(1, Math.round((t1 - t0) / BAR_SPACING));
    for (let i = 1; i < n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      const at = (s: number): P2 => [e.a[0] + u[0] * t - u[1] * s, e.a[1] + u[1] * t + u[0] * s];
      for (const [a, b] of clipLine([at(s0), at(s1)], loops)) add(a, b);
    }
  }
  return out;
}

/** Nothing but glass is over this point, so it has no ceiling. */
export const underGlass = (p: P2, covers: readonly RoofPlan[]) => {
  const over = covers.filter((c) =>
    inPolygon(
      p,
      c.edges.map((e) => e.a),
    ),
  );
  return over.length > 0 && over.every((c) => c.roof.kind === "glass");
};

/**
 * How a wall meets the roofs over it. Outer walls and those of vaulted rooms rise to the roof, the
 * others stay as high as they are, and everything in an attic stays under it.
 */
export function wallUnder(
  level: Level,
  wall: Wall,
  rooms: readonly (Room | undefined)[],
  covers: readonly RoofPlan[],
  /** An attic stands on this level, and its own walls close the gables. */
  below: boolean,
): { rises: boolean; keeps: boolean } | undefined {
  if (!covers.length || wall.height !== undefined || wall.kind === "half") {
    return level.attic && covers.length ? { rises: false, keeps: false } : undefined;
  }
  const vaulted = rooms.some((r) => r?.ceilingShape === "vaulted");
  const outer = wall.kind === "exterior" || wall.kind === "glazed" || rooms.some((r) => !r);
  const rises = vaulted || (outer && !below);
  if (level.attic) return { rises, keeps: false };
  return rises ? { rises, keeps: true } : undefined;
}
