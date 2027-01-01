/** What the outdoors tool can add, and its usual sizes [SITE-04 to SITE-06]. */

import {
  FENCE_STYLES,
  type FenceStyle,
  GROUND_SURFACES,
  type GroundSurface,
  PLANT_KINDS,
  type PlantKind,
  type SiteFeature,
} from "../model/types.ts";
import { GROUND } from "./ground.ts";

export const FENCES: Record<FenceStyle, { name: string; height: number }> = {
  picket: { name: "Picket fence", height: 42 },
  privacy: { name: "Board fence", height: 72 },
  rail: { name: "Split-rail fence", height: 48 },
  iron: { name: "Iron fence", height: 48 },
  stone: { name: "Stone wall", height: 30 },
  hedge: { name: "Hedge", height: 48 },
};

/** Inches: how wide and how high, and how thick its trunk is. */
export const PLANTS: Record<
  PlantKind,
  { name: string; width: number; height: number; trunk: number; color: string }
> = {
  tree: { name: "Shade tree", width: 300, height: 360, trunk: 12, color: "#6f8f58" },
  columnar: { name: "Narrow tree", width: 96, height: 300, trunk: 7, color: "#6a8a5c" },
  evergreen: { name: "Evergreen", width: 168, height: 360, trunk: 11, color: "#4d6f54" },
  shrub: { name: "Shrub", width: 42, height: 36, trunk: 0, color: "#7c9a62" },
};

/** Widths of driveways and paths. */
export const STRIP_WIDTHS = [36, 48, 60, 96, 120, 144, 192, 240] as const;

const PAVING = ["concrete", "asphalt", "gravel", "brick", "stone", "mulch"] as const;
/** What a shape is for, and what it's of. */
export type GardenChoice =
  | `strip:${GroundSurface}`
  | `area:${GroundSurface}`
  | `fence:${FenceStyle}`
  | `plant:${PlantKind}`
  | "lot";

export const GARDEN: [string, [GardenChoice, string][]][] = [
  ["Driveway or path", PAVING.map((s) => [`strip:${s}`, GROUND[s].name])],
  [
    "Outline",
    GROUND_SURFACES.map((s) => [
      `area:${s}`,
      s === "lawn" || s === "bed" ? GROUND[s].name : `${GROUND[s].name}, by its outline`,
    ]),
  ],
  ["Fences and hedges", FENCE_STYLES.map((s) => [`fence:${s}`, FENCES[s].name])],
  ["Trees and shrubs", PLANT_KINDS.map((k) => [`plant:${k}`, PLANTS[k].name])],
  ["Property", [["lot", "Lot outline"]]],
];

/** What it's called at first. */
export function featureName(f: SiteFeature | GardenChoice): string {
  const [type, of] =
    typeof f === "string"
      ? (f.split(":") as [string, string])
      : [
          f.type,
          f.type === "fence"
            ? f.style
            : f.type === "plant"
              ? f.kind
              : f.type === "lot"
                ? ""
                : f.surface,
        ];
  if (type === "fence") return FENCES[of as FenceStyle].name;
  if (type === "plant") return PLANTS[of as PlantKind].name;
  if (type === "lot") return "Lot";
  const { name } = GROUND[of as GroundSurface];
  return type === "strip" ? `${name} path` : name;
}
