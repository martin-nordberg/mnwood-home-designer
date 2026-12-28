/** Names of kinds, as people say them. */

import type { BuildingKind, WallKind } from "../../model/types.ts";

export const WALL_NAMES: Record<WallKind, string> = {
  exterior: "Exterior wall",
  interior: "Wall",
  half: "Half wall",
  railing: "Railing",
  divider: "Divider",
  glazed: "Glazed wall",
};

export const BUILDING_NAMES: Record<BuildingKind, string> = {
  house: "House",
  garage: "Garage",
  workshop: "Workshop",
  shed: "Shed",
  other: "Other",
};
