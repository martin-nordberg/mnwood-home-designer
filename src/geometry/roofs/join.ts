/**
 * Several roofs, dormers and walls together (design §8.4) [ROOF-03, ROOF-04, ROOF-05].
 *
 * Each roof gives a layer (its surface with thickness) and the room under it. All layers joined,
 * minus all rooms under them, minus the levels above, is the building's roof. Valleys, dormer
 * openings and porch roofs ending at a wall all follow from that; there are no special cases.
 */

import { withArena } from "../kernel/arena.ts";
import type { Kernel, Solid } from "../kernel/interface.ts";
import { belowRoof } from "./mesh.ts";
import type { P2, RoofFace } from "./solve.ts";

export interface PlacedRoof {
  faces: readonly RoofFace[];
  eave: number;
  top: number;
  /** The outside faces of the walls under it. */
  walls: readonly P2[];
  /**
   * The room under the roof reaches down to the foot of its walls. Stopping at the attic floor
   * would leave the overhang of a crossing roof hanging in the rooms below. For a dormer, it's
   * the same height as for the roof it stands on.
   */
  rest: number;
  /** Measured straight down, so that hips and valleys line up on both sides. */
  thickness: number;
  /** An open roof, such as a porch, has no room under it to clear. */
  open?: boolean;
}

export interface PlacedWall {
  outline: readonly P2[];
  base: number;
  /** Its height where no roof is above it. Not used for a dormer's walls. */
  top: number;
  /** Outer walls rise to the underside of the roof above them. */
  rises: boolean;
  /** For a dormer's walls: the roof (by index) they stand on. They end at its underside. */
  on?: number;
}

export interface JoinInput {
  roofs: readonly PlacedRoof[];
  walls: readonly PlacedWall[];
  /** Outside outlines of taller parts, cut out of the roofs next to them. */
  above?: readonly { outline: readonly P2[]; base: number; top: number }[];
  /** Chimneys. */
  through?: readonly { outline: readonly P2[]; base: number; top: number }[];
}

export interface Joined {
  roof: Solid;
  /** One per wall, in order. */
  walls: Solid[];
}

/** Walls reach this far into the roof, so that no light shows between them. */
const EMBED = 0.25;
const FAR = 1000;

/** Tags on the joined roof's triangles: the roof's number plus one of these. */
export const ROOF_TOP = 1;
export const ROOF_UNDER = 1001;
export const ROOF_CUT = 2001;

/** Everything under roof `i`'s inner surface, inside its walls. The caller frees it. */
export function roomUnder(k: Kernel, r: PlacedRoof): Solid {
  return withArena(k, (a) => {
    const below = a.own(under(k, r, r.thickness));
    return k.intersect(below, a.own(prism(k, r.walls, r.rest, r.top + 1)));
  });
}

const under = (k: Kernel, r: PlacedRoof, down: number) =>
  withArena(k, (a) =>
    k.translate(a.own(belowRoof(k, r.faces, r.eave - FAR + down)), [0, 0, -down]),
  );

const prism = (k: Kernel, outline: readonly P2[], base: number, top: number) =>
  withArena(k, (a) => k.translate(a.own(k.extrude([outline], top - base)), [0, 0, base]));

export function joinRoofs(k: Kernel, input: JoinInput): Joined {
  return withArena(k, (a) => {
    const { roofs } = input;
    const layers = roofs.map((r, i) => {
      const body = a.own(k.tag(a.own(under(k, r, 0)), ROOF_TOP + i));
      // Deeper than the body, so that the layer is open at the bottom.
      const inner = a.own(
        k.translate(a.own(belowRoof(k, r.faces, r.eave - 2 * FAR)), [0, 0, -r.thickness]),
      );
      return a.own(k.subtract(body, [a.own(k.tag(inner, ROOF_UNDER + i))]));
    });
    const cuts = roofs.flatMap((r, i) =>
      r.open ? [] : [a.own(k.tag(a.own(roomUnder(k, r)), ROOF_CUT + i))],
    );
    for (const p of [...(input.above ?? []), ...(input.through ?? [])])
      cuts.push(a.own(prism(k, p.outline, p.base, p.top)));
    const all = a.own(k.union(layers));
    const roof = k.subtract(all, cuts);

    const undersides = roofs.map((r) => a.own(under(k, r, r.thickness - EMBED)));
    const highest = Math.max(0, ...roofs.map((r) => r.top)) + 1;
    // Walls rise to a roof they stand under, not to the overhang of the one next door.
    const spaces = undersides.map((u, i) => {
      const r = roofs[i] as PlacedRoof;
      return a.own(k.intersect(u, a.own(prism(k, r.walls, r.eave - FAR / 2, r.top + 1))));
    });
    const walls = input.walls.map((w) => {
      const tall = a.own(prism(k, w.outline, w.base, Math.max(highest, w.top)));
      const covered = spaces.map((s) => a.own(k.intersect(tall, s)));
      const host = w.on === undefined ? undefined : undersides[w.on];
      if (!host) {
        // At the eaves the wall's full height would touch the top of the roof: keep it out.
        const nominal = a.own(prism(k, w.outline, w.base, w.top));
        const clear = k.subtract(nominal, [roof]);
        return w.rises ? k.union([a.own(clear), ...covered]) : clear;
      }
      const own = covered.filter((_, i) => i !== w.on);
      return k.subtract(a.own(k.union(own)), [host]);
    });
    return { roof, walls };
  });
}
