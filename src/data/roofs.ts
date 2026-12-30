/** Usual roofs (requirements §22) [ROOF-01, DP-06], in inches and in 12ths of rise. */

import type { RoofStyle } from "../geometry/roofs/roof.ts";
import type { RoofEdge } from "../model/types.ts";

export const ROOF_PITCH = 6;
export const ROOF_OVERHANG = 12;
/** Measured straight down. */
export const ROOF_THICKNESS = 9;
export const GLASS_THICKNESS = 3;

export const ROOF_STYLES: Record<RoofStyle, string> = {
  gable: "Gable",
  hip: "Hip",
  shed: "Shed",
  flat: "Flat",
  gambrel: "Gambrel",
  mansard: "Mansard",
};

export const EDGE_NAMES: Record<NonNullable<RoofEdge["type"]>, string> = {
  slope: "Slope (hip or eave)",
  gable: "Gable",
  none: "Against a wall",
};
