/**
 * Railings with their newels and balusters [STAIR-03]: the same parts on stairs, around their
 * openings, and along walls that are railings. X runs along the railing and Y is across it.
 */

import type { Prism } from "../geometry/solids.ts";
import { POST_WIDTH, postsAlong } from "./posts.ts";
import type { P2 } from "./wallGraph.ts";

/** Above a floor, and above the line along the front of the steps. */
export const GUARD_HEIGHT = 38;
export const RAIL_HEIGHT = 35;
/** Balusters are an inch thick, with less than 4 in between them. */
const EVERY = 4.9;

const r3 = (v: number) => Math.round(v * 1000) / 1000 + 0;
const block = (x: P2, y: P2, z: P2): Prism => ({
  outline: [
    [
      [r3(x[0]), y[0]],
      [r3(x[1]), y[0]],
      [r3(x[1]), y[1]],
      [r3(x[0]), y[1]],
    ],
  ],
  z: [r3(z[0]), r3(z[1])],
  slot: 0,
});

/** A square post with a cap on top. */
export function newel(x: number, z0: number, z1: number, y = 0): Prism[] {
  const h = POST_WIDTH / 2;
  return [
    block([x - h, x + h], [y - h, y + h], [z0, z1 - 1]),
    block([x - h - 0.5, x + h + 0.5], [y - h - 0.5, y + h + 0.5], [z1 - 1, z1]),
  ];
}

/** Along a floor or a landing, with a post at each end. */
export function levelRail(length: number): Prism[] {
  const out: Prism[] = [];
  const posts = postsAlong(length);
  for (const x of posts) out.push(...newel(x, 0, GUARD_HEIGHT));
  posts.slice(1).forEach((x, i) => {
    const from = (posts[i] as number) + POST_WIDTH / 2;
    const to = x - POST_WIDTH / 2;
    out.push(block([from, to], [-1.25, 1.25], [GUARD_HEIGHT - 4, GUARD_HEIGHT - 2]));
    out.push(block([from, to], [-0.75, 0.75], [3, 4.5]));
    const n = Math.max(1, Math.ceil((to - from) / EVERY));
    for (let j = 1; j < n; j++) {
      const at = from + ((to - from) * j) / n;
      out.push(block([at - 0.5, at + 0.5], [-0.5, 0.5], [4.5, GUARD_HEIGHT - 4]));
    }
  });
  return out;
}

/** The same without posts, from one thing to another. */
export function railBetween(length: number): Prism[] {
  const out = [
    block([0, length], [-1.25, 1.25], [GUARD_HEIGHT - 4, GUARD_HEIGHT - 2]),
    block([0, length], [-0.75, 0.75], [3, 4.5]),
  ];
  const n = Math.max(1, Math.ceil(length / EVERY));
  for (let j = 1; j < n; j++) {
    const at = (length * j) / n;
    out.push(block([at - 0.5, at + 0.5], [-0.5, 0.5], [4.5, GUARD_HEIGHT - 4]));
  }
  return out;
}

/** Up a flight, between two distances along it. Heights are above the flight's start. */
export function slopingRail(x0: number, x1: number, rise: number, tread: number): Prism[] {
  const h = POST_WIDTH / 2;
  /** The line along the front of the steps, and the step under a place. */
  const nose = (x: number) => (x / tread + 1) * rise;
  const step = (x: number) => (Math.floor(x / tread + 1e-6) + 1) * rise;
  const [a, b] = [x0 + h, x1 - h];
  const out = [
    ...newel(a, step(a), nose(a) + RAIL_HEIGHT + 4),
    ...newel(b, step(b), nose(b) + RAIL_HEIGHT + 4),
  ];
  const [from, to] = [a + h, b - h];
  if (to - from < 1) return out;
  const low = (x: number) => nose(x) + RAIL_HEIGHT - 2;
  out.push({
    outline: [
      [
        [r3(from), r3(low(from))],
        [r3(to), r3(low(to))],
        [r3(to), r3(low(to) + 2)],
        [r3(from), r3(low(from) + 2)],
      ],
    ],
    z: [-1.25, 1.25],
    slot: 0,
    upright: true,
  });
  // The same places on every step.
  const each = Math.ceil(tread / EVERY);
  for (let i = 0; i * (tread / each) < x1; i++) {
    const x = (i + 0.5) * (tread / each);
    if (x - 1 > from && x + 1 < to)
      out.push(block([x - 0.5, x + 0.5], [-0.5, 0.5], [step(x), low(x)]));
  }
  return out;
}
