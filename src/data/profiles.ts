/** Trim: its outlines and usual sizes (design §9.4) [TRIM-01]. All in inches. */

import type { TrimChoice, TrimPart } from "../model/types.ts";

/** Out from the wall, and up. From the bottom to the top; its back is on the wall. */
export type Outline = [out: number, up: number][];

export interface Profile {
  name: string;
  outline: (size: number) => Outline;
}

/** From one point to another in an S, or in a quarter round. */
const curve = (
  [x0, z0]: [number, number],
  [x1, z1]: [number, number],
  shape: (t: number) => number,
  n = 7,
): Outline =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [x0 + (x1 - x0) * shape(t), z0 + (z1 - z0) * t];
  });
const ogee = (t: number) => t - 0.15 * Math.sin(2 * Math.PI * t);
const hollow = (t: number) => 1 - Math.sqrt(1 - t * t);
const round = (t: number) => Math.sqrt(1 - (1 - t) ** 2);

export const BASES: Record<string, Profile> = {
  flat: {
    name: "Flat",
    outline: (h) => [
      [0.625, 0],
      [0.625, h],
    ],
  },
  eased: {
    name: "Eased",
    outline: (h) => [
      [0.625, 0],
      [0.625, h - 0.4],
      [0.5, h - 0.12],
      [0.2, h],
    ],
  },
  classic: {
    name: "Classic",
    outline: (h) => [
      [0.625, 0],
      [0.625, h - 1.4],
      [0.5, h - 1.3],
      ...curve([0.5, h - 1.1], [0.2, h - 0.1], ogee),
      [0.2, h],
    ],
  },
  craftsman: {
    name: "Craftsman, with a cap",
    outline: (h) => [
      [0.75, 0],
      [0.75, h - 0.75],
      [1.15, h - 0.75],
      [1.15, h],
    ],
  },
  farmhouse: {
    name: "Farmhouse, stepped",
    outline: (h) => [
      [0.75, 0],
      [0.75, h - 1],
      [0.45, h - 1],
      [0.45, h],
    ],
  },
  french: {
    name: "French, with a shoe",
    outline: (h) => [
      ...curve([1.4, 0], [0.8, 0.9], round, 5),
      [0.7, h - 2],
      [0.95, h - 2],
      [0.95, h - 1.7],
      ...curve([0.7, h - 1.6], [0.25, h - 0.15], ogee),
      [0.25, h],
    ],
  },
};

/** From the ceiling down: the top is at 0. */
export const CROWNS: Record<string, Profile> = {
  cove: {
    name: "Cove",
    outline: (h) => [
      [0.35, -h],
      [0.35, -h + 0.35],
      ...curve([0.45, -h + 0.35], [h * 0.8, -0.35], hollow),
      [h * 0.85, -0.35],
      [h * 0.85, 0],
    ],
  },
  classic: {
    name: "Classic",
    outline: (h) => [
      [0.35, -h],
      [0.5, -h + 0.4],
      [0.75, -h + 0.45],
      ...curve([0.75, -h + 0.6], [h * 0.75, -0.6], ogee),
      [h * 0.8, -0.5],
      [h * 0.8, 0],
    ],
  },
  angled: {
    name: "Angled",
    outline: (h) => [
      [0.5, -h],
      [0.5, -h + 0.4],
      [h * 0.7, -0.4],
      [h * 0.7, 0],
    ],
  },
  craftsman: {
    name: "Craftsman, flat with a cap",
    outline: (h) => [
      [0.75, -h],
      [0.75, -1],
      [1.75, -1],
      [1.75, 0],
    ],
  },
  layered: {
    name: "Layered",
    outline: (h) => [
      [0.75, -h],
      [0.75, -h * 0.62],
      [1.1, -h * 0.62],
      [1.1, -h * 0.55],
      ...curve([1.2, -h * 0.55], [1 + h * 0.45, -0.5], ogee),
      [1.1 + h * 0.45, -0.5],
      [1.1 + h * 0.45, 0],
    ],
  },
};

export interface CasingLook {
  name: string;
  /** From the opening outward, in shares of its width, and how far each stands out. */
  rings: [from: number, to: number, proud: number][];
  /** A board across the top, this much wider than the sides, with a cap. */
  head?: { size: number; proud: number; cap: number };
  /** Windows stand on a sill board, with an apron under it. */
  stool?: true;
}

export const CASINGS: Record<string, CasingLook> = {
  flat: { name: "Flat", rings: [[0, 1, 0.75]] },
  classic: {
    name: "Classic",
    rings: [
      [0, 0.2, 0.45],
      [0.2, 0.75, 0.6],
      [0.75, 1, 0.95],
    ],
    stool: true,
  },
  craftsman: {
    name: "Craftsman, with a header",
    rings: [[0, 1, 0.75]],
    head: { size: 1.5, proud: 1, cap: 1 },
    stool: true,
  },
  farmhouse: {
    name: "Farmhouse, with a plain header",
    rings: [[0, 1, 0.75]],
    head: { size: 1.3, proud: 0.9, cap: 0 },
    stool: true,
  },
  french: {
    name: "French, molded",
    rings: [
      [0, 0.14, 0.9],
      [0.14, 0.62, 0.5],
      [0.62, 0.78, 0.8],
      [0.78, 1, 1.2],
    ],
    stool: true,
  },
};

/** What a home has until it's given something else. Outside, casings are flat. */
export const TRIM_DEFAULT: Record<TrimPart, TrimChoice> = {
  base: { profile: "classic", size: 5.25 },
  casing: { profile: "classic", size: 3.5 },
  crown: { profile: "none", size: 4.5 },
};
export const OUTSIDE_CASING: TrimChoice = { profile: "flat", size: 3.25 };

export const TRIM_LIMITS: Record<TrimPart, readonly [number, number]> = {
  base: [3, 12],
  casing: [2, 8],
  crown: [2.5, 12],
};
export const TRIM_NAMES: Record<TrimPart, string> = {
  base: "Baseboard",
  casing: "Casings",
  crown: "Crown",
};
export const PROFILES: Record<TrimPart, Record<string, { name: string }>> = {
  base: BASES,
  casing: CASINGS,
  crown: CROWNS,
};
