/**
 * The height of the ground (design §9.7) [SITE-08]. Around each building it's given along the sides
 * of its rectangle; everywhere else it goes smoothly from one to the next. Plain data, as the
 * worker needs it too.
 */

import type { Vec2 } from "./kernel/interface.ts";

export interface LandPart {
  x: number;
  y: number;
  /** Degrees. */
  angle: number;
  /** The rectangle, in the building's own coordinates: x0, y0, x1, y1. */
  box: readonly [number, number, number, number];
  /**
   * Heights over the base at the start and the end of each side, all the way round
   * counter-clockwise from the front left corner.
   */
  sides: readonly (readonly [number, number])[];
}

export interface Land {
  base: number;
  /** None where all of it is flat. */
  parts: LandPart[];
}

/** From this far out, a step between two sides has become a bank all around the corner. */
const MELT = 240;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (t: number) => Math.min(1, Math.max(0, t));

/** Over the base, and how far it is from the building. */
function partAt(p: LandPart, x: number, y: number): [height: number, away: number] {
  const a = (p.angle * Math.PI) / 180;
  const [dx, dy] = [x - p.x, y - p.y];
  const [u, v] = [dx * Math.cos(a) + dy * Math.sin(a), dy * Math.cos(a) - dx * Math.sin(a)];
  const [x0, y0, x1, y1] = p.box;
  const [front, right, back, left] = p.sides as [Vec2, Vec2, Vec2, Vec2];
  const [s, t] = [clamp((u - x0) / (x1 - x0)), clamp((v - y0) / (y1 - y0))];
  const along = [
    mix(front[0], front[1], s),
    mix(right[0], right[1], t),
    mix(back[0], back[1], 1 - s),
    mix(left[0], left[1], 1 - t),
  ] as const;
  // How far out in front of each side.
  const out = [y0 - v, u - x1, v - y1, x0 - u] as const;
  if (out.every((d) => d <= 0)) {
    // Inside, nearer sides count for more.
    let [sum, weights] = [0, 0];
    for (const [i, d] of out.entries()) {
      const w = 1 / Math.max(1e-6, -d);
      sum += w * (along[i] as number);
      weights += w;
    }
    return [sum / weights, 0];
  }
  for (const i of [0, 1, 2, 3] as const) {
    const j = ((i + 1) % 4) as 0 | 1 | 2 | 3;
    const [a, b] = [out[i], out[j]];
    if (a <= 0 || b <= 0) continue;
    // Beyond a corner, from the side before it to the one after.
    const [from, to] = [(p.sides[i] as Vec2)[1], (p.sides[j] as Vec2)[0]];
    const away = Math.hypot(a, b);
    const turn = Math.atan2(b, a) / (Math.PI / 2);
    // The lower ground goes all the way to the edge of the higher, where the step is.
    const up = to > from ? turn : 1 - turn;
    const width = Math.max(1e-6, clamp(away / MELT));
    return [mix(Math.min(from, to), Math.max(from, to), clamp((up - 1 + width) / width)), away];
  }
  const i = out.findIndex((d) => d > 0);
  return [along[i] as number, out[i] as number];
}

export function landHeight(land: Land, x: number, y: number): number {
  let [sum, weights] = [0, 0];
  for (const p of land.parts) {
    const [height, away] = partAt(p, x, y);
    const w = 1 / Math.max(0.01, away) ** 2;
    sum += w * height;
    weights += w;
  }
  return land.base + (weights ? sum / weights : 0);
}

/** Part of the ground's surface, or what's laid on it. */
export interface LandSpec {
  land: Land;
  /** Counter-clockwise outlines that count together, and what's left out of them. */
  add: Vec2[][];
  less: Vec2[][];
  /** Over the ground. */
  lift: number;
  /** Filled with earth down to this height, and not only a surface. Its sides have slot 1. */
  down?: number;
  /** The longest side of a triangle, where it isn't flat. */
  step: number;
}
