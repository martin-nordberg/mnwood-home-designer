/** The colors that surfaces have until they're painted (sRGB). */

import type { RoomUse } from "../model/types.ts";

export const SURFACES = {
  siding: "#d3ccbe",
  wall: "#ece8df",
  ceiling: "#f6f4ee",
  /** The tops and ends of walls. */
  cut: "#b3ada1",
  trim: "#f7f5f0",
  tread: "#b98a5a",
  roof: "#6e757e",
  brick: "#94594a",
  cap: "#a9a59d",
  door: "#e4dccd",
  entryDoor: "#7d4f3c",
  sash: "#fbfaf7",
  rail: "#f3f0ea",
  glass: "#a9cbdc",
  slab: "#a9a49a",
} as const;

const WOOD = "#c8a47a";
const TILE = "#cdd2d1";
const CONCRETE = "#b9b9b5";

export const floorColor = (use: RoomUse): string =>
  ["bath", "laundry", "mudroom", "utility", "conservatory"].includes(use)
    ? TILE
    : ["garage", "workshop", "porch", "storage"].includes(use)
      ? CONCRETE
      : WOOD;
