/** How the leaves of doors move as they open [VIEW-12]. */

import type { Opening } from "../model/types.ts";
import type { Leaf } from "./units.ts";

/** In the opening's own axes: along the wall, to its left, and up. All of it is for wide open. */
export interface Move {
  /** Where it's hinged. */
  x: number;
  y: number;
  /** Radians. */
  turn: number;
  slide: number;
  /** It hangs on another leaf this wide, toward its hinge. */
  fold: number;
  /** How high its top is, when it rolls up. */
  roll?: number;
}

const WIDE = (86 * Math.PI) / 180;
const FOLDED = (78 * Math.PI) / 180;

export function moveOf(
  o: Opening,
  leaves: readonly Pick<Leaf, "x">[],
  i: number,
  /** Half of the wall's thickness. */
  half: number,
  /** Whether the outdoors is on the wall's left. */
  outLeft: boolean,
): Move {
  const x = (leaves[i] as Leaf).x;
  const wide = x[1] - x[0];
  const still: Move = { x: 0, y: 0, turn: 0, slide: 0, fold: 0 };
  const count = leaves.length;
  const garage = o.type === "garage";
  // Garage doors open outward, whatever they say.
  const side = (garage ? outLeft : o.swing === "left") ? 1 : -1;
  /** On the hinge at the start of the wall. */
  const first =
    count === 1
      ? o.hinge === "start"
      : count === 2 && o.type === "bifold"
        ? o.hinge === "start"
        : i < count / 2;
  if (garage && count === 1) return { ...still, roll: o.height };
  if (o.type === "pocket") return { ...still, slide: first ? -wide : wide };
  if (o.type === "slidingGlass") return { ...still, slide: -wide + 1 };
  const hinge = first ? x[0] : x[1];
  const turn = first ? side : -side;
  if (o.type === "bifold" || count > 2) {
    const outer = first ? i % 2 === 0 : (count - 1 - i) % 2 === 0;
    return outer
      ? { ...still, x: hinge, turn: turn * FOLDED }
      : { ...still, x: hinge, turn: -turn * FOLDED, fold: first ? wide : -wide };
  }
  return { ...still, x: hinge, y: side * half, turn: turn * WIDE };
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  turn: number;
  /** How high it is, for one that rolls up. */
  high: number;
}

/** Where a leaf is when its door is open this far, from 0 to 1. */
export function posed(m: Move | undefined, open: number): Pose {
  if (!m || !open) return { x: 0, y: 0, z: 0, turn: 0, high: 1 };
  const turn = m.turn * open;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const high = m.roll ? 1 - 0.94 * open : 1;
  return {
    x: m.x - (m.x * c - m.y * s) + m.slide * open - m.fold * (1 - c),
    y: m.y - (m.x * s + m.y * c) - m.fold * s,
    z: (m.roll ?? 0) * (1 - high),
    turn,
    high,
  };
}
