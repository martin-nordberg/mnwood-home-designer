/**
 * What a level looks like in 3-D: one piece per wall segment, opening and room (design §7.4, §9,
 * §10.3) [VIEW-04]. Everything here is plain data. The worker makes the meshes.
 *
 * Every wall reaches down past its own floor's structure, so the outside is continuous from one
 * level to the next, and floors only fill the rooms.
 */

import { WALL_DEFAULTS } from "../data/defaults.ts";
import { floorRole, SURFACES } from "../data/looks.ts";
import { headRise } from "../data/openingStyles.ts";
import { isWindow } from "../data/openings.ts";
import { OUTSIDE_CASING } from "../data/profiles.ts";
import type { Prism, RoofBody, SolidSpec } from "../geometry/solids.ts";
import type { Level, Opening, Role, Room, Wall } from "../model/types.ts";
import { bayParts, bayPlace } from "./bay.ts";
import { type Beside, remember } from "./beside.ts";
import { cabinetPieces } from "./cabinetPieces.ts";
import { archRise, ceilingHeight, hasFloorAbove, longWay } from "./ceilings.ts";
import { ceilingWorkPieces } from "./ceilingWork.ts";
import { type Move, moveOf } from "./doorMoves.ts";
import { fixed, type Surface, surface } from "./finishes.ts";
import { fixturePieces } from "./fixturePieces.ts";
import { levelGraph, roomAreas } from "./levelGraph.ts";
import { openAreas, openEdges } from "./openBelow.ts";
import { onWall, openingAxes, outOf, outward } from "./openings.ts";
import { outsidePieces } from "./outsideTrim.ts";
import { POST_WIDTH, postsAlong } from "./posts.ts";
import { newel } from "./railings.ts";
import { inside } from "./regions.ts";
import {
  chimneyPiece,
  dormerPieces,
  placed,
  roofPieces,
  underGlass,
  wallUnder,
} from "./roofPieces.ts";
import type { RoofPlan } from "./roofs.ts";
import { guardPieces, stairPieces } from "./stairPieces.ts";
import { treatmentPieces } from "./treatments.ts";
import { trimOf, trimPieces } from "./trim.ts";
import { unitOf, unitSpec } from "./units.ts";
import { inPolygon, type P2, type RoomArea, type Segment } from "./wallGraph.ts";

export interface PieceItem {
  kind:
    | "wall"
    | "opening"
    | "room"
    | "stair"
    | "roof"
    | "dormer"
    | "chimney"
    | "item"
    | "feature"
    | "platform";
  id: string;
  /** If it isn't the one it's drawn with. */
  level?: string;
}

export interface Piece {
  /** Unique in the level. */
  id: string;
  /** What a click on it selects. */
  item?: PieceItem;
  key: string;
  spec: SolidSpec;
  /** Where its origin is in the level, and how it's turned, in radians. */
  at: [number, number, number];
  angle: number;
  /** What each of its surfaces is. */
  surfaces: readonly Surface[];
  glass?: boolean;
  /** The way out, of an outer wall and what's in it. */
  out?: P2;
  /** How it goes when a door opens. */
  move?: Move;
}

const remembered = remember((level: Level, beside: Beside): readonly Piece[] => [
  ...floors(level, beside),
  ...walls(level, beside),
  ...openings(level, beside),
  ...ceilings(level, beside),
  ...trimPieces(level, beside),
  ...outsidePieces(level, beside),
  ...treatmentPieces(level, beside),
  ...ceilingWorkPieces(level, beside),
  ...cabinetPieces(level, beside),
  ...fixturePieces(level),
  ...(beside.stairs ?? []).flatMap((s) => [...stairPieces(s, level)]),
  ...(beside.roofs ?? []).flatMap((r) => [
    ...roofPieces(r),
    ...r.dormers.flatMap((d) => [...dormerPieces(r, d)]),
  ]),
  ...(beside.chimneys ?? []).map((c) =>
    // Each level has its part, from its own foot up.
    chimneyPiece(
      { ...c, bottom: Math.max(c.bottom, (beside.floor ?? 0) - level.floorThickness) },
      beside.floor ?? 0,
      beside.next,
      c.chimney.from,
    ),
  ),
  ...guardPieces(beside.wells ?? [], level, beside.stairs ?? []),
]);

export const levelPieces = (level: Level, beside: Beside = {}) => remembered(level, beside);

const LAP = 0.03;
const CLEAR = 0.1;
/** How far what's upstairs stays off the ceiling below. */
const LIFT = 0.6;

/** To a thousandth of an inch, so that equal pieces have equal keys. */
export const r3 = (v: number) => Math.round(v * 1000) / 1000 + 0;

type Raw = Omit<Piece, "key">;
/** Doors and windows of one kind share their description, and so its text. */
const keys = new WeakMap<SolidSpec, string>();
export const piece = (p: Raw): Piece => {
  let key = keys.get(p.spec);
  if (key === undefined) {
    key = JSON.stringify(p.spec);
    keys.set(p.spec, key);
  }
  return { ...p, key };
};

/** Of its own, or up to the higher of the ceilings beside it. */
export function wallHeight(level: Level, s: Segment, beside: Beside): number {
  const w = level.walls[s.wall] as Wall;
  const own = w.height ?? WALL_DEFAULTS[w.kind].height;
  if (own !== undefined) return own;
  const { rooms } = levelGraph(level);
  return Math.max(
    level.ceiling,
    ...[s.leftRoom, s.rightRoom].map((i) => {
      const area = rooms[i];
      return area ? ceilingHeight(level, roomOf(level, area)?.room, area, beside) : 0;
    }),
  );
}

/** The room that an area is, if it has a name. */
export function roomOf(level: Level, area: RoomArea | undefined) {
  for (const [id, a] of roomAreas(level))
    if (a === area) return { id, room: level.rooms[id] as Room };
  return undefined;
}

function* walls(level: Level, beside: Beside): Generator<Piece> {
  const graph = levelGraph(level);
  const parts = new Map<string, number>();
  const edges = openEdges(level);
  for (const drawn of graph.segments) {
    // Along an opening in the floor, a divider is a railing.
    const edge = edges.get(drawn);
    const s = edge ?? drawn;
    const own = level.walls[s.wall];
    const wall: Wall | undefined = edge && own ? { ...own, kind: "railing" } : own;
    const n = parts.get(s.wall) ?? 0;
    parts.set(s.wall, n + 1);
    if (!wall || wall.kind === "divider" || s.polygon.length < 3) continue;
    const length = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
    const u: P2 = [(s.to[0] - s.from[0]) / length, (s.to[1] - s.from[1]) / length];
    /** The wall's own axes: along it from this segment's start, and to its left. */
    const inWall = (p: P2): P2 => {
      const [dx, dy] = [p[0] - s.from[0], p[1] - s.from[1]];
      return [r3(dx * u[0] + dy * u[1]), r3(-dx * u[1] + dy * u[0])];
    };
    // Where it goes on into the next piece, the two overlap a hair, so that no gap shows.
    const [before, after] = [
      goesOn(level, graph.segments, s, 0, beside),
      goesOn(level, graph.segments, s, 1, beside),
    ];
    const [x0, x1] = [before ? -LAP : 0, r3(length) + (after ? LAP : 0)];
    const lapped = ([x, y]: P2): P2 =>
      before && Math.abs(x) < 0.005
        ? [x0, y]
        : after && Math.abs(x - length) < 0.005
          ? [x1, y]
          : [x, y];
    const outline = s.polygon.map(inWall).map(lapped);
    const [left, right] = [s.leftFace.map(inWall), s.rightFace.map(inWall)] as [[P2, P2], [P2, P2]];
    const height = edge ? (WALL_DEFAULTS.railing.height as number) : wallHeight(level, s, beside);
    const offsets = [s.leftRoom, s.rightRoom].map(
      (i) => roomOf(level, graph.rooms[i])?.room.floorOffset ?? 0,
    );
    // Off the ceiling below, where its foot would show through.
    const lift = beside.below && s.leftRoom >= 0 && s.rightRoom >= 0 ? LIFT : 0;
    const low = -level.floorThickness + Math.min(0, ...offsets) + lift;
    const holes = Object.values(level.openings).flatMap((o) => {
      const [x0, x1] = [o.at - o.width / 2 - s.start, o.at + o.width / 2 - s.start];
      return o.host.wall === s.wall && x1 > 0.1 && x0 < length - 0.1
        ? [
            {
              x: [r3(x0), r3(x1)] as P2,
              z: [o.sill, o.sill + o.height] as P2,
              rise: r3(headRise(o)),
            },
          ]
        : [];
    });
    const out = outOf(s);
    const base = {
      item: { kind: "wall", id: s.wall } as const,
      at: [s.from[0], s.from[1], 0] as [number, number, number],
      angle: Math.atan2(u[1], u[0]),
      ...(out ? { out } : {}),
    };
    const named = [s.leftRoom, s.rightRoom].map((i) => roomOf(level, graph.rooms[i]));
    const mine = { kind: "wall", id: s.wall, finishes: wall.finishes } as const;
    const face = (side: 0 | 1) => {
      const name = side ? "right" : "left";
      const room = named[side];
      return (side ? s.rightRoom : s.leftRoom) < 0
        ? surface(beside.cellar ? "foundation" : "siding", { ...mine, key: name })
        : surface("wall", { ...mine, key: room ? `${name}/${room.id}` : name }, room);
    };
    const surfaces = [
      face(0),
      face(1),
      fixed(SURFACES.cut),
      surface("trim"),
      surface("siding", { ...mine, key: "over" }),
    ];
    const id = `wall:${s.wall}:${n}`;
    const covers = beside.covers ?? [];
    const rooms = named.map((n) => n?.room);
    const attic = !!beside.above?.attic && Object.keys(beside.above.walls).length > 0;
    const how = wallUnder(level, wall, rooms, covers, attic);
    let under: Prism["under"];
    let outside: NonNullable<Prism["outside"]> = [];
    if (how) {
      const z = covers[0]?.floor ?? 0;
      const at = [s.from[0], s.from[1], level.attic ? z + atticFloor(level, beside) : z] as const;
      const roofs = covers.map((c) => placed(c.body as RoofBody, at, base.angle));
      under = { roofs: roofs.filter((r) => near(r.walls, outline)), ...how };
      const { left: l, right: r } = { left: s.leftFace, right: s.rightFace };
      outside = [
        { room: s.leftRoom, face: l, other: r, y: left[0][1], k: 1 },
        { room: s.rightRoom, face: r, other: l, y: right[0][1], k: -1 },
      ].flatMap(({ room, face, other, y, k }) => {
        if (room < 0) return [];
        const [mine, theirs] = [roofsOver(covers, face, u, k), roofsOver(covers, other, u, -k)];
        // Under one roof on both sides, nothing of it's outdoors.
        if (!mine.length || theirs.every((c) => mine.includes(c))) return [];
        return [
          {
            y: [r3((left[0][1] + right[0][1]) / 2), r3(y + k)] as [number, number],
            roofs: mine.map((c) => placed(c.body as RoofBody, at, base.angle)),
            slot: 4,
          },
        ];
      });
    }
    if (wall.kind === "railing" || wall.kind === "glazed") {
      const { solid, glass } = openWork(wall, { outline, left, right, low, height, holes, under });
      const sides = edge ? surface("trim") : undefined;
      const rail = named.some(Boolean) ? "trim" : "outTrim";
      yield piece({
        ...base,
        id,
        spec: solid,
        surfaces: [
          surface(rail, { ...mine, key: "rail" }, undefined, SURFACES.rail),
          sides ?? face(0),
          sides ?? face(1),
        ],
      });
      if (glass.prisms.length)
        yield piece({
          ...base,
          id: `${id}:glass`,
          spec: glass,
          surfaces: [fixed(SURFACES.glass)],
          glass: true,
        });
      continue;
    }
    const [y0, y1] = [Math.min(right[0][1], left[0][1]) - 1, Math.max(right[0][1], left[0][1]) + 1];
    const prism: Prism = {
      outline: [outline],
      z: [r3(low), r3(height)],
      slot: 2,
      faces: [
        { line: left, slot: 0 },
        { line: right, slot: 1 },
      ],
      ...(holes.length
        ? {
            cuts: holes.map(({ x, z, rise }) => ({
              ...(rise ? { rise } : {}),
              outline: rect(x, [y0, y1]),
              z: [z[0], z[1]],
              slot: 3,
            })),
          }
        : {}),
    };
    if (under) prism.under = under;
    if (outside.length) prism.outside = outside;
    const seams = [...(before ? [x0] : []), ...(after ? [x1] : [])];
    yield piece({
      ...base,
      id,
      spec: { prisms: [prism], ...(seams.length ? { seams } : {}) },
      surfaces,
    });
  }
}

/** The roofs over what's beside a wall, two feet away from the middle of its face. */
function roofsOver(covers: readonly RoofPlan[], [a, b]: readonly [P2, P2], u: P2, k: number) {
  const p: P2 = [(a[0] + b[0]) / 2 - u[1] * 24 * k, (a[1] + b[1]) / 2 + u[0] * 24 * k];
  return covers.filter((c) => c.body && inPolygon(p, c.body.walls));
}

const rect = ([x0, x1]: P2, [y0, y1]: P2): P2[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

const same = (a: P2, b: P2) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;

/** Does the same wall, or one just like it, carry on straight from this end? */
function goesOn(
  level: Level,
  all: readonly Segment[],
  s: Segment,
  end: 0 | 1,
  beside: Beside,
): boolean {
  const at = end ? s.to : s.from;
  return all.some((o) => {
    const wall = level.walls[o.wall];
    if (o === s || !wall || wall.kind === "divider") return false;
    if (["railing", "glazed"].includes(wall.kind)) return false;
    // It has to start where this one stops, with a face in the same place, and go the same way.
    for (const back of [false, true]) {
      const [from, to] = back ? [o.to, o.from] : [o.from, o.to];
      if (!same(from, at)) continue;
      if (wallHeight(level, o, beside) !== wallHeight(level, s, beside)) return false;
      const k = end ? 1 : -1;
      const [ax, ay] = [(s.to[0] - s.from[0]) * k, (s.to[1] - s.from[1]) * k];
      const [bx, by] = [to[0] - from[0], to[1] - from[1]];
      const straight = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by));
      if (straight < 0.99999) continue;
      const theirs = [o.leftFace, o.rightFace].map((f) => f[back ? 1 : 0]);
      if ([s.leftFace, s.rightFace].some((f) => theirs.some((p) => same(p, f[end])))) return true;
    }
    return false;
  });
}

/** Railings, and walls of glass with their posts [WALL-07, WALL-12]. */
function openWork(
  wall: Wall,
  g: {
    outline: P2[];
    left: [P2, P2];
    right: [P2, P2];
    low: number;
    height: number;
    holes: { x: P2; z: P2 }[];
    under?: Prism["under"];
  },
): { solid: SolidSpec; glass: SolidSpec } {
  const { outline, left, right, low, height, holes } = g;
  const start = Math.max(left[0][0], right[0][0]);
  const end = Math.min(left[1][0], right[1][0]);
  const across: P2 = [Math.min(left[0][1], right[0][1]), Math.max(left[0][1], right[0][1])];
  const [y0, y1] = across;
  const middle = (y0 + y1) / 2;
  const solid: Prism[] = [
    {
      outline: [outline],
      z: [r3(low), 0],
      slot: 0,
      faces: [
        { line: left, slot: 1 },
        { line: right, slot: 2 },
      ],
    },
  ];
  const glass: Prism[] = [];
  const add = (x: P2, y: P2, z: P2, to = solid) => {
    if (x[1] - x[0] > 0.05 && z[1] - z[0] > 0.05)
      to.push({
        outline: [rect(x, y).map(([a, b]): P2 => [r3(a), r3(b)])],
        z: [r3(z[0]), r3(z[1])],
        slot: 0,
      });
  };
  if (end - start < 0.1) {
    solid.push({ outline: [outline], z: [0, r3(height)], slot: 0 });
    return { solid: { prisms: solid }, glass: { prisms: glass } };
  }
  // The corners, beyond where the faces run side by side, are posts.
  solid.push({
    outline: [outline],
    z: [0, r3(height)],
    slot: 0,
    cuts: [{ outline: rect([start, end], [y0 - 1, y1 + 1]), z: [-1, r3(height + 1)], slot: 0 }],
  });
  const inHole = (x: number, half = 0) => holes.some((h) => x + half > h.x[0] && x - half < h.x[1]);
  /** The stretches beside the doors, at a height. */
  const clear = (z: number): P2[] => {
    let spans: P2[] = [[start, end]];
    for (const h of holes)
      if (z > h.z[0] && z < h.z[1])
        spans = spans.flatMap(([a, b]): P2[] => [
          [a, Math.min(b, h.x[0])],
          [Math.max(a, h.x[1]), b],
        ]);
    return spans.filter(([a, b]) => b - a > 0.05);
  };
  const posts = postsAlong(end - start)
    .map((x) => start + x)
    .filter((x) => !inHole(x, POST_WIDTH / 2));
  for (const h of holes) posts.push(h.x[0] - POST_WIDTH / 2, h.x[1] + POST_WIDTH / 2);
  const inside = posts.filter(
    (x) => x - POST_WIDTH / 2 > start - 0.1 && x + POST_WIDTH / 2 < end + 0.1,
  );
  if (wall.kind === "railing") {
    for (const x of inside) solid.push(...newel(r3(x), 0, r3(height), r3(middle)));
    for (const [z0, z1] of [
      [height - 4, height - 2],
      [3, 4.5],
    ] as const)
      for (const span of clear((z0 + z1) / 2)) add(span, [middle - 1.25, middle + 1.25], [z0, z1]);
    // Balusters no more than 4 in apart.
    for (const [a, b] of clear(height / 2)) {
      const n = Math.max(1, Math.ceil((b - a) / 4.5));
      for (let i = 1; i < n; i++) {
        const x = a + ((b - a) * i) / n;
        add([x - 0.5, x + 0.5], [middle - 0.5, middle + 0.5], [4.5, height - 4]);
      }
    }
    return { solid: { prisms: solid }, glass: { prisms: glass } };
  }
  for (const x of inside) add([x - POST_WIDTH / 2, x + POST_WIDTH / 2], across, [0, height]);
  const rail = 3.5;
  for (const [z0, z1] of [
    [0, rail],
    [height - rail, height],
  ] as const)
    for (const span of clear((z0 + z1) / 2)) add(span, across, [z0, z1]);
  const pane: P2 = [middle - 0.15, middle + 0.15];
  const heads = [...new Set(holes.flatMap((h) => h.z))].filter(
    (z) => z > rail && z < height - rail,
  );
  const steps = [rail, ...heads.sort((a, b) => a - b), height - rail];
  steps.slice(1).forEach((z1, i) => {
    const z0 = steps[i] as number;
    for (const span of clear((z0 + z1) / 2)) add(span, pane, [z0, z1], glass);
  });
  // Up to the roof, where it's higher.
  if (g.under?.rises) {
    const under = { ...g.under, keeps: false };
    const z: [number, number] = [r3(height), r3(height + 0.1)];
    const up = (x: P2, y: P2, to: Prism[]) => {
      const outline = [rect(x, y).map(([a, b]): P2 => [r3(a), r3(b)])];
      to.push({ outline, z, slot: 0, under });
    };
    for (const x of inside) up([x - POST_WIDTH / 2, x + POST_WIDTH / 2], across, solid);
    up([start, end], pane, glass);
  }
  // A bar across the top of each door.
  for (const h of holes)
    if (h.z[1] < height - rail) add([h.x[0], h.x[1]], across, [h.z[1], h.z[1] + 1.5]);
  return { solid: { prisms: solid }, glass: { prisms: glass } };
}

function* openings(level: Level, beside: Beside): Generator<Piece> {
  for (const [id, o] of Object.entries(level.openings)) {
    const w = openingAxes(level, o);
    const wall = level.walls[o.host.wall];
    if (!w || !wall || wall.kind === "divider") continue;
    const middle = (w.left + w.right) / 2;
    const [x, y] = onWall(w, o.at, middle);
    const { solid, glass, leaves } = unitSpec(
      unitOf(o, w.left - w.right, casings(level, o, beside)),
    );
    const out = outward(level, o);
    const base = {
      item: { kind: "opening", id } as const,
      at: [x, y, o.sill] as [number, number, number],
      angle: Math.atan2(w.u[1], w.u[0]),
      ...(out ? { out } : {}),
    };
    const surfaces = openingSurfaces(level, id, o, wall);
    yield piece({
      ...base,
      id: `opening:${id}`,
      spec: solid,
      surfaces,
    });
    if (o.type === "bay") {
      const place = bayPlace(w, o);
      const angle = base.angle + (o.swing === "left" ? 0 : Math.PI);
      for (const p of bayParts(o, r3(w.left - w.right), level.floorThickness, (role) => {
        const side = o.swing === "left" ? "right" : "left";
        const key = role === "trim" ? `trim/${side}` : `bay/${role}`;
        return surface(
          role,
          { kind: "opening", id, key, finishes: o.finishes },
          role in INDOORS ? roomBeside(level, o, side) : undefined,
        );
      })) {
        const [x, y] = place([p.at[0], p.at[1]]);
        yield piece({
          item: base.item,
          id: `opening:${id}:${p.part}`,
          spec: p.spec,
          at: [x, y, o.sill + p.at[2]],
          angle: angle + p.angle,
          surfaces: p.surfaces,
          ...(p.glass ? { glass: true } : {}),
          ...(out ? { out } : {}),
        });
      }
    }
    if (glass)
      yield piece({
        ...base,
        id: `opening:${id}:glass`,
        spec: glass,
        surfaces: [fixed(SURFACES.glass)],
        glass: true,
      });
    const left = out ? out[1] * w.u[0] - out[0] * w.u[1] > 0 : false;
    for (const [i, leaf] of leaves.entries()) {
      const move = moveOf(o, leaves, i, (w.left - w.right) / 2, left);
      yield piece({
        ...base,
        id: `opening:${id}:leaf${i}`,
        spec: leaf.solid,
        surfaces,
        move,
      });
      if (leaf.glass)
        yield piece({
          ...base,
          id: `opening:${id}:leaf${i}:glass`,
          spec: leaf.glass,
          surfaces: [fixed(SURFACES.glass)],
          glass: true,
          move,
        });
    }
  }
}

const INDOORS = { wall: true, trim: true };

/** The room on one side of a door or window. */
function roomBeside(level: Level, o: Opening, side: "left" | "right") {
  const g = levelGraph(level);
  const s = g.segments.find((x) => x.wall === o.host.wall && o.at >= x.start && o.at <= x.end);
  return s && roomOf(level, g.rooms[side === "left" ? s.leftRoom : s.rightRoom]);
}

/** The trim around it, on the wall's left and right. */
function casings(level: Level, o: Opening, { trim, outside }: Beside) {
  const g = levelGraph(level);
  const s = g.segments.find((x) => x.wall === o.host.wall && o.at >= x.start && o.at <= x.end);
  return [s?.leftRoom ?? -1, s?.rightRoom ?? -1].map((i) =>
    i < 0
      ? (outside?.casing ?? OUTSIDE_CASING)
      : trimOf("casing", roomOf(level, g.rooms[i])?.room, trim),
  );
}

/** Its trim and what fills it, on the wall's left and then on its right. */
function openingSurfaces(level: Level, id: string, o: Opening, wall: Wall): Surface[] {
  const out = outward(level, o);
  const w = openingAxes(level, o);
  const outer = out && w ? (w.u[0] * out[1] - w.u[1] * out[0] > 0 ? "left" : "right") : undefined;
  return (["left", "right"] as const).flatMap((side) => {
    const room = roomBeside(level, o, side);
    const outside = side === outer;
    const of = (part: string, role: Role, base?: string) =>
      surface(
        role,
        { kind: "opening", id, key: `${part}/${side}`, finishes: o.finishes },
        room,
        base,
      );
    const trim = outside ? "outTrim" : "trim";
    return [
      of("trim", trim),
      isWindow(o.type) || o.type === "slidingGlass"
        ? of("fill", trim, SURFACES.sash)
        : of(
            "fill",
            !outside
              ? "door"
              : o.type === "garage"
                ? "garageDoor"
                : wall.kind === "exterior"
                  ? "frontDoor"
                  : "door",
          ),
    ];
  });
}

/** A slab in every room, at its own height. One that's open to below has none [LEVEL-06, LEVEL-10]. */
function* floors(level: Level, beside: Beside): Generator<Piece> {
  const { wells = [], covers = [] } = beside;
  const graph = levelGraph(level);
  const names = new Map([...roomAreas(level)].map(([id, a]) => [a, id]));
  const roomAt = (i: number) => {
    const area = graph.rooms[i];
    const id = area && names.get(area);
    return id === undefined ? undefined : level.rooms[id];
  };
  for (const [i, area] of graph.rooms.entries()) {
    const id = names.get(area);
    const room = roomAt(i);
    if (room?.openToBelow) continue;
    const [x0, y0] = [
      Math.min(...area.polygon.map((p) => p[0])),
      Math.min(...area.polygon.map((p) => p[1])),
    ];
    const z = room?.floorOffset ?? 0;
    // Down past a lower floor beside it, where no wall stands between the two.
    let low = z;
    for (const { segment } of area.sides) {
      const s = graph.segments[segment];
      if (!s || level.walls[s.wall]?.kind !== "divider") continue;
      for (const j of [s.leftRoom, s.rightRoom])
        if (!roomAt(j)?.openToBelow) low = Math.min(low, roomAt(j)?.floorOffset ?? 0);
    }
    const ring = (ps: P2[]) => ps.map(([x, y]): P2 => [r3(x - x0), r3(y - y0)]);
    const outline = [area.polygon, ...area.holes].map(ring);
    const [x1, y1] = [
      Math.max(...area.polygon.map((p) => p[0])),
      Math.max(...area.polygon.map((p) => p[1])),
    ];
    const bottom = r3(low - z - level.floorThickness + (beside.below ? LIFT : 0));
    const cuts = wells
      .flatMap((s) => s.well.map(ring))
      .filter((o) => overlap(o, x1 - x0, y1 - y0))
      .map((o) => ({ outline: o, z: [bottom - 1, 1] as [number, number], slot: 2 }));
    // An attic's floor ends at the slopes.
    const up = (covers[0]?.floor ?? 0) + atticFloor(level, beside) + z;
    const roofs = level.attic ? covers.map((c) => placed(c.body as RoofBody, [x0, y0, up])) : [];
    const under = roofs.length ? { under: { roofs, rises: false, keeps: false } } : {};
    yield piece({
      id: `room:${id ?? `#${i}`}`,
      ...(id === undefined ? {} : { item: { kind: "room", id } as const }),
      spec: {
        prisms: [
          { outline, z: [bottom, 0], slot: 1, top: 0, ...under, ...(cuts.length ? { cuts } : {}) },
        ],
      },
      at: [x0, y0, z],
      angle: 0,
      surfaces: [
        surface(floorRole(room?.use ?? "other"), undefined, id && room ? { id, room } : undefined),
        fixed(SURFACES.slab),
        surface("trim"),
      ],
    });
  }
}

/** The surface over every room, less what's open to the level above [LEVEL-05 to LEVEL-07]. */
function* ceilings(level: Level, beside: Beside): Generator<Piece> {
  const holes: Pick<RoomArea, "polygon" | "holes">[] = [
    ...(beside.above ? openAreas(beside.above) : []),
    ...(beside.stairs ?? []).flatMap((s) => s.well.map((polygon) => ({ polygon, holes: [] }))),
  ];
  for (const [i, area] of levelGraph(level).rooms.entries()) {
    if (underGlass(inside(area.polygon), beside.covers ?? [])) continue;
    const named = roomOf(level, area);
    const z = ceilingHeight(level, named?.room, area, beside);
    const { u, box } = longWay(area);
    // Along its longer side, from its lower left corner.
    const at = (p: P2): P2 => [
      r3(p[0] * u[0] + p[1] * u[1] - box[0][0]),
      r3(-p[0] * u[1] + p[1] * u[0] - box[0][1]),
    ];
    const width = r3(box[1][1] - box[0][1]);
    const open = holes.filter((h) => overlap(h.polygon.map(at), r3(box[1][0] - box[0][0]), width));
    const shape = named?.room.ceilingShape;
    const vaulted = shape === "vaulted" && !hasFloorAbove(area, beside.above);
    const origin: P2 = [
      r3(box[0][0] * u[0] - box[0][1] * u[1]),
      r3(box[0][0] * u[1] + box[0][1] * u[0]),
    ];
    const covers = vaulted || level.attic || z > level.ceiling ? (beside.covers ?? []) : [];
    const up = covers[0]?.floor ?? 0;
    const height = level.attic ? up + atticFloor(level, beside) : up;
    const inner = [area.polygon.map(at)];
    const roofs = covers
      .flatMap((c) => [c.body as RoofBody, ...c.dormers.flatMap((d) => d.body ?? [])])
      .map((body) => placed(body, [...origin, height], Math.atan2(u[1], u[0])))
      .filter((r) => near(r.walls, inner[0] as P2[]));
    yield piece({
      id: `ceiling:${named?.id ?? `#${i}`}`,
      ...(named ? { item: { kind: "room", id: named.id } as const } : {}),
      spec: {
        prisms: [],
        ceiling: {
          outline: [area.polygon, ...area.holes].map((ring) => ring.map(at)),
          z: r3(z),
          ...(named?.room.ceilingShape === "arched"
            ? { arch: { y: [0, width], rise: r3(archRise(width, z)) } }
            : {}),
          ...(open.length
            ? { less: open.map((h) => [h.polygon, ...h.holes].map((ring) => ring.map(at))) }
            : {}),
          ...(roofs.length ? { under: { roofs, vaulted, keeps: !level.attic && vaulted } } : {}),
        },
      },
      // A hair below what's over it, so that the two don't flicker.
      at: [...origin, -CLEAR],
      angle: Math.atan2(u[1], u[0]),
      surfaces: [surface("ceiling", undefined, named)],
    });
  }
}

/** An attic's floor, above the floor of the level that its roof stands on. */
export const atticFloor = (level: Level, { below }: Beside) =>
  (below?.ceiling ?? 0) + level.floorThickness;

/** Do two outlines' boxes have something in common? */
const near = (a: readonly P2[], b: readonly P2[]) =>
  [0, 1].every((i) => {
    const [p, q] = [a.map((c) => c[i] as number), b.map((c) => c[i] as number)];
    return Math.min(...p) < Math.max(...q) + 0.1 && Math.max(...p) > Math.min(...q) - 0.1;
  });

/** Could these points' box and the one from the corner have something in common? */
const overlap = (ps: readonly P2[], w: number, d: number) =>
  Math.min(...ps.map((p) => p[0])) < w &&
  Math.max(...ps.map((p) => p[0])) > 0 &&
  Math.min(...ps.map((p) => p[1])) < d &&
  Math.max(...ps.map((p) => p[1])) > 0;
