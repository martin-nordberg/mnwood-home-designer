/** What stands and lies outdoors, as pieces for the 3-D views [SITE-04 to SITE-08]. */

import { EARTH, GROUND } from "../data/ground.ts";
import type { LandSpec } from "../geometry/land.ts";
import type { Prism } from "../geometry/solids.ts";
import { floorHeights } from "../model/levels.ts";
import type { Building, LevelId, Variant } from "../model/types.ts";
import { ccw, coverOf } from "./features.ts";
import { fencePieces, plantPiece } from "./fences.ts";
import { type Surface, surface } from "./finishes.ts";
import { groundAt, groundBy, landOf } from "./ground.ts";
import { levelGraph } from "./levelGraph.ts";
import { type Piece, piece, r3 } from "./pieces.ts";
import { platformPieces } from "./platformPieces.ts";
import { platformsOn } from "./platforms.ts";
import { toSite } from "./section.ts";
import { type Box, boxCorners, siteBox } from "./site.ts";
import type { P2 } from "./wallGraph.ts";

/** Lawn around everything, and how far the ground goes on beyond it for someone who walks. */
const YARD = 480;
const FAR = 7000;
/** Ground is made of triangles of this size near the buildings. */
const STEP = 30;
/** Into the ground, so that no light shows under anything. */
const EMBED = 6;

const looks = (look: NonNullable<Surface["look"]>): Surface => ({ base: look.color, look });

/** Where the buildings stand, all the way down. */
const footprints = (v: Variant): P2[][] =>
  Object.values(v.buildings).flatMap((b) => {
    const level = b.levels[b.levelOrder[0] as LevelId];
    return level
      ? levelGraph(level).outlines.map((o) => ccw(o.map((p) => toSite(b.place, p))))
      : [];
  });

const round = (o: readonly P2[]) => o.map(([x, y]): P2 => [r3(x), r3(y)]);

const sheet = (
  id: string,
  land: Partial<LandSpec> & Pick<LandSpec, "land" | "add">,
  look: NonNullable<Surface["look"]>,
): Piece =>
  piece({
    id,
    spec: {
      prisms: [],
      land: {
        less: [],
        lift: 0,
        step: STEP,
        ...land,
        add: land.add.map(round),
        ...(land.less ? { less: land.less.map(round) } : {}),
      },
    },
    at: [0, 0, 0],
    angle: 0,
    surfaces: [looks(look), looks({ color: EARTH })],
  });

const grow = ([x0, y0, x1, y1]: Box, by: number): Box => [x0 - by, y0 - by, x1 + by, y1 + by];

/** Stone walls where one side's ground ends in a step at a corner. */
function* retaining(v: Variant): Generator<Piece> {
  for (const [id, b] of Object.entries(v.buildings)) {
    const part = landOf(v).parts.find(
      (p) => p.x === b.place.x && p.y === b.place.y && p.angle === b.place.angle,
    );
    if (!part || !b.ground) continue;
    const corners = boxCorners(part.box);
    for (const [i, side] of part.sides.entries()) {
      const next = part.sides[(i + 1) % 4] as readonly [number, number];
      const [a, c] = [side[1], next[0]];
      const step = Math.abs(a - c);
      if (step < 8) continue;
      // Along the edge of the higher ground, straight out from the corner.
      const way = ((i + (c > a ? 1 : 0)) % 4) * 90 - 90;
      const [x, y] = corners[(i + 1) % 4] as P2;
      const turned = b.place.angle + way;
      const [px, py] = toSite(b.place, [x, y]);
      const top = landOf(v).base + Math.max(a, c) + 5;
      const foot = landOf(v).base + Math.min(a, c) - 12;
      const long = Math.min(168, Math.max(48, step * 1.5));
      // It comes down as the bank behind it does.
      const outline: P2[] = [
        [0, foot],
        [long, foot],
        [long, foot + 12 + (top - foot - 12) * 0.35],
        [long * 0.45, top],
        [0, top],
      ];
      const higher = c > a ? 1 : -1;
      const z: [number, number] = higher > 0 ? [-2, 10] : [-10, 2];
      yield piece({
        id: `retaining:${id}:${i}`,
        spec: { prisms: [{ outline: [round(outline)], z, slot: 0, upright: true }] },
        at: [r3(px), r3(py), 0],
        angle: (turned * Math.PI) / 180,
        surfaces: [looks(GROUND.stone)],
      });
    }
  }
}

const known = new WeakMap<Variant, readonly Piece[]>();

/** In the site's coordinates. `far` ones are only for someone who walks. */
export function landPieces(v: Variant): readonly Piece[] {
  const hit = known.get(v);
  if (hit) return hit;
  const box = siteBox(v);
  const out: Piece[] = [];
  known.set(v, out);
  if (!box) return out;
  const land = landOf(v);
  const yard = boxCorners(grow(box, YARD));
  const holes = footprints(v);
  const lowest = Math.min(0, ...land.parts.flatMap((p) => p.sides.flat()));
  const down = land.base + lowest - 30;
  // Each leaves room for those that were drawn later.
  const covers = Object.entries(v.site.features).flatMap(([id, f]) =>
    f.type === "strip" || f.type === "area" ? [{ id, f, shapes: coverOf(f) }] : [],
  );
  const all = covers.flatMap((c) => c.shapes);
  out.push(sheet("lawn", { land, add: [yard], less: [...holes, ...all], down }, GROUND.lawn));
  for (const [i, { id, f, shapes }] of covers.entries()) {
    if (!shapes.length) continue;
    const less = [...holes, ...covers.slice(i + 1).flatMap((c) => c.shapes)];
    const lift = f.surface === "lawn" || f.surface === "bed" ? 0 : 0.4;
    const p = sheet(`feature:${id}`, { land, add: shapes, less, lift }, GROUND[f.surface]);
    out.push({ ...p, item: { kind: "feature", id } });
  }
  const ground = (p: P2) => groundAt(v, p);
  for (const [id, f] of Object.entries(v.site.features)) {
    if (f.type === "fence") out.push(...fencePieces(id, f, ground));
    if (f.type === "plant") out.push(plantPiece(id, f, ground));
  }
  const far = boxCorners(grow(box, FAR));
  // It goes a little way in over the lawn, so that no seam shows.
  const hole = boxCorners(grow(box, YARD - 3));
  out.push(sheet("far", { land, add: [far], less: [hole], lift: 0.5, step: 400 }, GROUND.lawn));
  out.push(...retaining(v));
  return out;
}

/** Without the points in the middle of a straight side. */
const corners = (o: readonly P2[]): P2[] =>
  o.filter((p, i) => {
    const [a, b] = [o.at(i - 1) as P2, o[(i + 1) % o.length] as P2];
    const cross = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
    return Math.abs(cross) > 0.01 * Math.hypot(b[0] - a[0], b[1] - a[1]);
  });

/** Walls from the ground up to something, in a level's coordinates. */
function wallsDown(
  v: Variant,
  b: Building,
  floor: number,
  name: string,
  edges: readonly (readonly [P2, P2])[],
  top: number,
): Piece[] {
  const land = landOf(v);
  return edges.flatMap(([a, c], i): Piece[] => {
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l < 1) return [];
    const n = land.parts.length ? Math.ceil(l / 48) : 1;
    const at = (t: number): P2 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
    const ground = Array.from({ length: n + 1 }, (_, k): P2 => {
      const z = groundBy(v, b, at(k / n)) - floor;
      return [r3((l * k) / n), r3(z < top - 0.1 ? z - EMBED : top)];
    });
    if (ground.every(([, z]) => z >= top)) return [];
    const prisms: Prism[] = ground.slice(1).flatMap(([x1, z1], k) => {
      const [x0, z0] = ground[k] as P2;
      if (z0 >= top && z1 >= top) return [];
      const outline: P2[] = [
        [x0, z0],
        [x1, z1],
        ...(z1 < top ? [[x1, top] as P2] : []),
        ...(z0 < top ? [[x0, top] as P2] : []),
      ];
      return [{ outline: [outline], z: [0, 8] as [number, number], slot: 0, upright: true }];
    });
    // One wall, without lines where the ground was measured.
    const loop = [...ground, [r3(l), top] as P2, [0, top] as P2];
    return [
      piece({
        id: `${name}:${i}`,
        spec: {
          prisms,
          loops: [loop.map(([x, z]) => [x, 0, z] as const)],
        },
        at: [a[0], a[1], 0],
        angle: Math.atan2(c[1] - a[1], c[0] - a[0]),
        surfaces: [surface("foundation")],
        out: [(c[1] - a[1]) / l, -(c[0] - a[0]) / l],
      }),
    ];
  });
}

const foundations = new WeakMap<Building, { key: string; pieces: readonly Piece[] }>();

/** From under the lowest floor down to the ground, in the level's coordinates [SITE-08]. */
function foundation(v: Variant, b: Building, id: LevelId): readonly Piece[] {
  const level = b.levels[id];
  if (!level || b.levelOrder[0] !== id) return [];
  const floor = floorHeights(b).get(id) ?? 0;
  const key = JSON.stringify([id, b.place, floor, landOf(v)]);
  const hit = foundations.get(b);
  if (hit?.key === key) return hit.pieces;
  const edges = levelGraph(level).outlines.flatMap((o) => {
    const ring = corners(ccw(o));
    return ring.map((a, i) => [a, ring[(i + 1) % ring.length] as P2] as const);
  });
  const pieces = wallsDown(v, b, floor, "foundation", edges, -level.floorThickness);
  foundations.set(b, { key, pieces });
  return pieces;
}

/** What a level has outdoors that depends on the ground, in its own coordinates. */
export function outdoorPieces(v: Variant, b: Building, id: LevelId): readonly Piece[] {
  const platforms = platformsOn(b, id);
  if (!platforms.length) return foundation(v, b, id);
  const floor = floorHeights(b).get(id) ?? 0;
  const state = JSON.stringify([b.place, floor, landOf(v)]);
  return [
    ...foundation(v, b, id),
    ...platforms.flatMap((p) =>
      platformPieces(
        p,
        (at) => groundBy(v, b, at) - floor,
        (name, edges, top) => wallsDown(v, b, floor, `${name}:wall`, edges, top),
        state,
      ),
    ),
  ];
}
