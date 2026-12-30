/** Roofs in 3-D (design §8.4), and what they do to the walls and ceilings under them. */

import { SURFACES } from "../data/looks.ts";
import type { Prism, RoofBody, RoofSolid } from "../geometry/solids.ts";
import type { Level, Room, Wall } from "../model/types.ts";
import { type Piece, piece, r3 } from "./pieces.ts";
import type { RoofPlan } from "./roofs.ts";
import type { P2 } from "./wallGraph.ts";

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

export function* roofPieces(r: RoofPlan): Generator<Piece> {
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
      colors: [SURFACES.roof],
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
  yield piece({
    id: `roof:${r.id}`,
    item,
    spec: { prisms: [], roof: solid },
    at: [0, 0, 0],
    angle: 0,
    colors: [SURFACES.roof, SURFACES.trim, SURFACES.trim],
  });
}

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
