/** The colors that surfaces have until they're painted (sRGB), and what surfaces there are. */

import type { Role, RoomUse } from "../model/types.ts";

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
  /** Glass tops, oven doors and the like. */
  dark: "#2b2e31",
  basin: "#f4f5f3",
} as const;

const WOOD = "#c8a477";
const TILE = "#cdd2d1";
const CONCRETE = "#b9b9b5";

/** What a role is called, its usual color, and whether rooms have one of their own as a rule. */
export const ROLES: Record<Role, { name: string; base: string; byRoom?: true; material?: string }> =
  {
    wall: { name: "Walls", base: SURFACES.wall, byRoom: true },
    accent: { name: "Accent walls", base: "#8fa3a0" },
    ceiling: { name: "Ceilings", base: SURFACES.ceiling, byRoom: true },
    trim: { name: "Trim", base: SURFACES.trim },
    door: { name: "Doors", base: SURFACES.door },
    floor: { name: "Floors", base: WOOD, byRoom: true, material: "white-oak" },
    wetFloor: {
      name: "Bath and utility floors",
      base: TILE,
      byRoom: true,
      material: "tile-gray-12",
    },
    workFloor: { name: "Garage and porch floors", base: CONCRETE, byRoom: true },
    cabinet: { name: "Cabinets", base: "#eeeae0", byRoom: true },
    island: { name: "Island", base: "#5d6b72", byRoom: true },
    counter: { name: "Countertops", base: "#d8d4cb", byRoom: true },
    tile: { name: "Wall tile", base: "#f0f1ed", byRoom: true, material: "subway-white" },
    hardware: { name: "Handles and faucets", base: "#8f8a80" },
    appliance: { name: "Appliances", base: "#b4b8ba" },
    fireplace: { name: "Fireplace", base: SURFACES.brick, byRoom: true },
    beam: { name: "Beams", base: "#8d6a47", byRoom: true },
    siding: { name: "Siding", base: SURFACES.siding, material: "clapboard" },
    siding2: { name: "Second siding", base: "#e4e1d8", material: "board-batten" },
    outTrim: { name: "Outside trim", base: SURFACES.trim },
    shutter: { name: "Shutters", base: "#3f4a46" },
    frontDoor: { name: "Front door", base: SURFACES.entryDoor },
    garageDoor: { name: "Garage door", base: SURFACES.door },
    roof: { name: "Roof", base: SURFACES.roof, material: "asphalt" },
    masonry: { name: "Chimney", base: SURFACES.brick },
    foundation: { name: "Foundation and steps", base: SURFACES.slab },
    deck: { name: "Decks", base: "#a98f6f" },
  };

export const floorRole = (use: RoomUse): Role =>
  ["bath", "laundry", "mudroom", "utility", "conservatory"].includes(use)
    ? "wetFloor"
    : ["garage", "workshop", "porch", "storage"].includes(use)
      ? "workFloor"
      : "floor";
