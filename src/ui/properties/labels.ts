/** Names of kinds, as people say them. */

import type { BuildingKind, RoomUse, WallKind } from "../../model/types.ts";

export const WALL_NAMES: Record<WallKind, string> = {
  exterior: "Exterior wall",
  interior: "Wall",
  half: "Half wall",
  railing: "Railing",
  divider: "Divider",
  glazed: "Glazed wall",
};

export const ROOM_NAMES: Record<RoomUse, string> = {
  living: "Living room",
  dining: "Dining room",
  kitchen: "Kitchen",
  pantry: "Pantry",
  bedroom: "Bedroom",
  bath: "Bathroom",
  closet: "Closet",
  hall: "Hall",
  entry: "Entry",
  stairs: "Stairs",
  office: "Office",
  library: "Library",
  laundry: "Laundry",
  mudroom: "Mudroom",
  utility: "Utility room",
  storage: "Storage",
  garage: "Garage",
  workshop: "Workshop",
  porch: "Porch",
  conservatory: "Conservatory",
  other: "Other",
};

export const BUILDING_NAMES: Record<BuildingKind, string> = {
  house: "House",
  garage: "Garage",
  workshop: "Workshop",
  shed: "Shed",
  other: "Other",
};
