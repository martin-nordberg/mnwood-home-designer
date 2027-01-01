/** Fits a floor plan on a page: to scale, or as large as it goes [OUT-01]. */

import type { ChimneyPlan } from "../derive/chimneys.ts";
import type { Headroom } from "../derive/headroom.ts";
import type { PlatformPlan } from "../derive/platforms.ts";
import type { RoofPlan } from "../derive/roofs.ts";
import type { StairPlan } from "../derive/stairs.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Level, Suite, SuiteId } from "../model/types.ts";
import { SCALES } from "./paper.ts";
import { levelPrimitives, type Prim } from "./primitives.ts";

/** Inches on paper. */
export const MARGIN = 0.5;
export const STRIP = 0.62;
export const TEXT = 0.11;
/** Kept clear around the drawing. */
const CLEAR = 0.15;

/** "standard" is the largest standard scale that fits, and "fill" uses the whole page. */
export type ScaleChoice = "standard" | "fill" | (typeof SCALES)[number];

export interface PlanSheet {
  title: string;
  subtitle: string;
  /** What's drawn: a level, or something else at a size of lettering in the building's inches. */
  level?: Level;
  draw?: (text: number) => Prim[];
  stairs?: readonly StairPlan[];
  wells?: readonly StairPlan[];
  roofs?: readonly RoofPlan[];
  chimneys?: readonly ChimneyPlan[];
  platforms?: readonly PlatformPlan[];
  headroom?: Headroom;
  /** Degrees counter-clockwise from the top of the drawing. Elevations have none. */
  north?: number;
  /** The paper, wide side first. It's turned if that suits the drawing better. */
  paper: readonly [number, number];
  scale: ScaleChoice;
  dims: boolean;
  full: boolean;
  /** To tint their rooms. */
  suites?: Record<SuiteId, Suite> | undefined;
  privacy?: boolean;
  furniture: boolean;
  date: string;
}

export interface Box {
  min: P2;
  max: P2;
}

/** The space a drawing takes, its texts included. `text` is their size in the building's inches. */
export function primsBox(prims: readonly Prim[], text: number): Box | undefined {
  const min: [number, number] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const max: [number, number] = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  const add = (x: number, y: number) => {
    min[0] = Math.min(min[0], x);
    min[1] = Math.min(min[1], y);
    max[0] = Math.max(max[0], x);
    max[1] = Math.max(max[1], y);
  };
  for (const p of prims) {
    if (p.kind === "path") {
      // Its points: the last two numbers of every part. Y runs down in a path.
      for (const [, body = ""] of p.d.matchAll(/[MLA]([^MLAZ]*)/g)) {
        const [x, y] = body.trim().split(/\s+/).slice(-2).map(Number);
        if (x !== undefined && y !== undefined) add(x, -y);
      }
      continue;
    }
    const size = text * (p.scale ?? 1);
    const [long, high] = [(p.text.length * 0.56 * size) / 2, size * 0.7];
    const shift = -(p.line ?? 0) * size;
    const a = ((p.angle ?? 0) * Math.PI) / 180;
    for (const [x, y] of [
      [-long, shift - high],
      [long, shift - high],
      [long, shift + high],
      [-long, shift + high],
    ] as const)
      add(p.x + x * Math.cos(a) - y * Math.sin(a), p.y + x * Math.sin(a) + y * Math.cos(a));
  }
  return min[0] <= max[0] ? { min, max } : undefined;
}

export interface Layout {
  size: readonly [number, number];
  /** Paper inches for each inch of the building. */
  scale: number;
  /** The standard scale it is, if it's one of them. */
  standard?: number;
  /** All of it is on the page. */
  fits: boolean;
  /** The largest standard scale that would. */
  largest?: number;
  prims: Prim[];
  /** Where the building's origin is on the page. */
  origin: P2;
}

/** Its drawing, at a size of lettering in the building's inches. */
export const drawSheet = (s: PlanSheet, text: number): Prim[] =>
  (
    s.draw?.(text) ??
    (s.level
      ? levelPrimitives(s.level, {
          text,
          dims: s.dims,
          full: s.full,
          stairs: s.stairs,
          wells: s.wells,
          roofs: s.roofs,
          chimneys: s.chimneys,
          platforms: s.platforms,
          headroom: s.headroom,
          suites: s.suites,
          ...(s.privacy ? { privacy: true } : {}),
        })
      : [])
  ).filter((p) => s.furniture || !p.id.startsWith("size:"));

export function layoutSheet(s: PlanSheet): Layout {
  const drawing = (scale: number) => {
    const text = TEXT / scale;
    const prims = drawSheet(s, text);
    return { prims, box: primsBox(prims, text) ?? { min: [0, 0], max: [120, 120] } };
  };
  const room = (size: readonly [number, number]): P2 => [
    size[0] - 2 * (MARGIN + CLEAR),
    size[1] - 2 * (MARGIN + CLEAR) - STRIP,
  ];
  const wide = s.paper;
  const upright = [wide[1], wide[0]] as const;
  /** The scale at which it just fits. The texts keep their size on paper, so it's found by trying. */
  const fill = (size: readonly [number, number]) => {
    let scale = 1 / 48;
    for (let i = 0; i < 6; i++) {
      const { min, max } = (drawing(scale) as { box: Box }).box;
      const [w, h] = room(size);
      scale = Math.min(1 / 12, w / (max[0] - min[0]), h / (max[1] - min[1]));
    }
    return scale * 0.998;
  };
  const [a, b] = [fill(wide), fill(upright)];
  const size = a >= b ? wide : upright;
  const most = Math.max(a, b);
  const largest = SCALES.findLast((k) => k / 12 <= most);
  const standard = s.scale === "standard" ? largest : s.scale === "fill" ? undefined : s.scale;
  const scale = standard === undefined ? most : standard / 12;
  const { prims, box } = drawing(scale) as { prims: Prim[]; box: Box };
  const [w, h] = room(size);
  const origin: P2 = [
    MARGIN + CLEAR + (w - (box.max[0] - box.min[0]) * scale) / 2 - box.min[0] * scale,
    MARGIN + CLEAR + (h - (box.max[1] - box.min[1]) * scale) / 2 + box.max[1] * scale,
  ];
  return {
    size,
    scale,
    ...(standard === undefined ? {} : { standard }),
    fits: scale <= most * 1.003,
    ...(largest === undefined ? {} : { largest }),
    prims,
    origin,
  };
}

const FRACTIONS: Record<number, string> = {
  0.03125: "1/32",
  0.0625: "1/16",
  0.125: "1/8",
  0.1875: "3/16",
  0.25: "1/4",
  0.375: "3/8",
  0.5: "1/2",
  1: "1",
};
/** Such as 1/4" = 1'. */
export const scaleName = (k: number) => `${FRACTIONS[k] ?? k}" = 1'`;

/** A round number of feet that's about two inches on paper. */
export function barFeet(scale: number): number {
  const about = 2.2 / (scale * 12);
  return [1, 2, 4, 8, 12, 16, 20, 40, 80, 160].findLast((n) => n <= about) ?? 1;
}
