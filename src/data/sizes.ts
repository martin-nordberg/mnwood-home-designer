/**
 * Common sizes of furniture, for size rectangles in the plan [FIX-07]. Width is along the wall
 * it usually stands against, and depth is out from it. Inches.
 */

import type { ItemColor } from "../model/types.ts";

export interface SizePreset {
  id: string;
  group: string;
  name: string;
  width: number;
  depth: number;
  color: ItemColor;
}

const group = (name: string, color: ItemColor, list: [string, number, number][]): SizePreset[] =>
  list.map(([item, width, depth]) => ({
    id: item.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    group: name,
    name: item,
    width,
    depth,
    color,
  }));

export const SIZE_PRESETS: readonly SizePreset[] = [
  ...group("Bedroom", "blue", [
    ["King bed", 76, 80],
    ["California king bed", 72, 84],
    ["Queen bed", 60, 80],
    ["Full bed", 54, 75],
    ["Twin bed", 38, 75],
    ["Crib", 54, 30],
    ["Nightstand", 24, 18],
    ["Dresser", 60, 20],
  ]),
  ...group("Living", "green", [
    ["Sofa", 84, 38],
    ["Loveseat", 60, 38],
    ["Armchair", 34, 36],
    ["Recliner", 36, 40],
    ["Coffee table", 48, 24],
    ["TV stand", 60, 18],
    ["Bookcase", 36, 12],
    ["Upright piano", 60, 26],
    ["Baby grand piano", 60, 65],
  ]),
  ...group("Dining", "amber", [
    ["Table for 4", 48, 36],
    ["Table for 6", 72, 36],
    ["Table for 8", 96, 42],
    ["Sideboard", 60, 20],
  ]),
  ...group("Office", "violet", [
    ["Desk", 60, 30],
    ["File cabinet", 15, 26],
  ]),
  ...group("Garage and other", "gray", [
    ["Car", 74, 192],
    ["Pickup truck", 80, 232],
    ["Workbench", 72, 24],
    ["Freezer chest", 48, 28],
    ["Storage shelves", 48, 18],
    ["Pool table", 100, 56],
  ]),
];

export const sizePreset = (id: string): SizePreset =>
  SIZE_PRESETS.find((p) => p.id === id) ?? (SIZE_PRESETS[0] as SizePreset);

export const COLOR_NAMES: Record<ItemColor, string> = {
  blue: "Blue",
  green: "Green",
  amber: "Amber",
  rose: "Rose",
  violet: "Violet",
  gray: "Gray",
};
