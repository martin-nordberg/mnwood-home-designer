/** What floors, cabinets and counters are made of [COLOR-06, COLOR-07]. The woods are Emmenwood Designer's. */

import type { Role } from "../model/types.ts";

export const PATTERNS = {
  /** Kind of lines, size of a tile or board, and width of the joint, in inches. */
  planks: [1, 48, 5, 0.12],
  strips: [1, 24, 1.75, 0.05],
  tile4: [2, 4, 4, 0.18],
  tile12: [2, 12, 12, 0.2],
  tile24: [2, 24, 12, 0.18],
  subway: [3, 6, 3, 0.14],
  brick: [3, 8, 2.6, 0.4],
  checker: [4, 12, 12, 0.08],
  hex: [5, 3, 3, 0.16],
  herringbone: [6, 5, 20, 0.12],
  /** Grains of another color: how big, and how much of it. */
  speckle: [7, 0.7, 0.32, 0],
  pile: [7, 0.35, 0.3, 0],
  veins: [8, 26, 0.12, 0],
  flags: [3, 20, 12, 0.5],
  slabs: [2, 48, 48, 0.4],
  pavers: [6, 4, 8, 0.25],
  gravel: [7, 1.6, 0.4, 0],
  grass: [7, 5, 0.45, 0],
  flowers: [7, 4, 0.3, 0],
  // Outside coverings. Their rows run level, up walls and up the slopes of roofs [ROOF-06].
  clapboard: [9, 5, 144, 0.55],
  wideLap: [9, 7.5, 144, 0.6],
  batten: [10, 16, 2.5, 0],
  seam: [10, 17, 0.9, 0],
  shingle: [11, 6, 5.5, 0.35],
  asphalt: [11, 5.6, 12, 0.3],
  slate: [11, 8, 10, 0.3],
  shake: [11, 9, 7, 0.5],
  stucco: [7, 1.3, 0.4, 0],
  fieldstone: [12, 11, 0, 0.9],
  ashlar: [13, 8, 15, 0.5],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type PatternId = keyof typeof PATTERNS;
export const PATTERN_IDS = Object.keys(PATTERNS) as PatternId[];

export const MATERIAL_GROUPS = [
  "siding",
  "roofing",
  "wood",
  "tile",
  "stone",
  "carpet",
  "counter",
] as const;
export type MaterialGroup = (typeof MATERIAL_GROUPS)[number];
export const GROUP_NAMES: Record<MaterialGroup, string> = {
  siding: "Siding",
  roofing: "Roofing",
  wood: "Wood",
  tile: "Tile and vinyl",
  stone: "Stone and concrete",
  carpet: "Carpet",
  counter: "Countertops",
};

export interface Material {
  id: string;
  name: string;
  group: MaterialGroup;
  color: string;
  /** Of the joints, the grains, or every other tile. */
  second?: string;
  pattern?: PatternId;
  /** Paint changes its color and leaves the rest as it is. */
  paint?: true;
}

/** Boards show only on floors and ceilings. */
const WOODS: [id: string, name: string, color: string][] = [
  ["cherry", "Cherry", "#b5653a"],
  ["walnut", "Walnut", "#5c3a21"],
  ["hard-maple", "Maple (hard)", "#e6cfa1"],
  ["poplar", "Poplar", "#d6cb94"],
  ["white-pine", "Pine (eastern white)", "#e8c992"],
  ["red-oak", "Red oak", "#c9945f"],
  ["white-oak", "White oak", "#c8a477"],
  ["ash", "Ash", "#e2cda5"],
  ["hickory", "Hickory", "#c9a77c"],
  ["birch", "Birch (yellow)", "#e5cfa3"],
  ["alder", "Alder (red)", "#c88a5c"],
  ["western-red-cedar", "Cedar (western red)", "#a8603a"],
  ["douglas-fir", "Douglas fir", "#d8a06a"],
  ["southern-yellow-pine", "Southern yellow pine", "#e0b070"],
  ["mahogany", "Mahogany", "#8e4a2f"],
];
const all = (
  group: MaterialGroup,
  list: [id: string, name: string, color: string, second?: string, pattern?: PatternId][],
): Material[] =>
  list.map(([id, name, color, second, pattern]) => ({
    id,
    name,
    group,
    color,
    ...(second ? { second } : {}),
    ...(pattern ? { pattern } : {}),
  }));

export const MATERIALS: readonly Material[] = [
  ...WOODS.map(([id, name, color]) => ({ id, name, color, group: "wood" as const })),
  ...all("wood", [
    ["oak-herringbone", "White oak, herringbone", "#c8a477", "#8d6f4a", "herringbone"],
    ["walnut-herringbone", "Walnut, herringbone", "#5c3a21", "#362011", "herringbone"],
  ]),
  ...all("siding", [
    ["clapboard", "Clapboard, 5 in", "#d3ccbe", undefined, "clapboard"],
    ["wide-lap", "Lap siding, 7 1/2 in", "#d3ccbe", undefined, "wideLap"],
    ["board-batten", "Board and batten", "#e4e1d8", undefined, "batten"],
    ["shingles", "Shingles, painted", "#c3bba9", undefined, "shingle"],
    ["cedar-shingles", "Shingles, cedar", "#a98159", "#5f4630", "shingle"],
    ["cedar-weathered", "Shingles, weathered", "#9a958b", "#5b5750", "shingle"],
    ["stucco", "Stucco", "#e0d6c3", "#cfc4b0", "stucco"],
    ["smooth", "Smooth", "#d3ccbe"],
  ]),
  ...all("roofing", [
    ["asphalt", "Asphalt shingles, gray", "#6e757e", "#4b5056", "asphalt"],
    ["asphalt-black", "Asphalt shingles, charcoal", "#4a4d51", "#303235", "asphalt"],
    ["asphalt-brown", "Asphalt shingles, brown", "#75665a", "#4e433a", "asphalt"],
    ["asphalt-weathered", "Asphalt shingles, weathered", "#85807a", "#5e5a55", "asphalt"],
    ["slate-roof", "Slate", "#5d6670", "#3c434a", "slate"],
    ["slate-mixed", "Slate, gray-green", "#6b746c", "#444b45", "slate"],
    ["wood-shakes", "Wood shakes", "#9b7a58", "#584330", "shake"],
    ["wood-shakes-gray", "Wood shakes, weathered", "#958f86", "#56524c", "shake"],
    ["metal-seam", "Standing seam metal", "#5a6066", undefined, "seam"],
    ["metal-black", "Standing seam, black", "#35383b", "#1f2123", "seam"],
    ["metal-copper", "Standing seam, aged copper", "#7ba394", "#557a6d", "seam"],
  ]),
  ...all("tile", [
    ["tile-white-12", "White, 12 in", "#e6e7e3", "#b5b8b5", "tile12"],
    ["tile-gray-12", "Gray, 12 in", "#cdd2d1", "#a4aaa9", "tile12"],
    ["tile-gray-24", "Gray, 12 × 24 in", "#a9aeae", "#868b8b", "tile24"],
    ["tile-beige-24", "Beige, 12 × 24 in", "#d6c8b1", "#ae9f87", "tile24"],
    ["tile-black-24", "Black, 12 × 24 in", "#3b3d3f", "#606365", "tile24"],
    ["tile-terracotta", "Terracotta", "#b9694a", "#8c7565", "tile12"],
    ["tile-hex-white", "White hexagons", "#eceeea", "#9fa5a4", "hex"],
    ["tile-hex-gray", "Gray hexagons", "#9ba6ab", "#e0e2e0", "hex"],
    ["tile-checker", "Black and white", "#efeee9", "#2f3133", "checker"],
    ["tile-checker-gray", "Gray and white", "#efeee9", "#98a3a4", "checker"],
    ["tile-small-blue", "Small blue", "#7fa0b4", "#dfe6e8", "tile4"],
    ["tile-small-green", "Small green", "#8fae9b", "#e3e9e2", "tile4"],
    ["subway-white", "White subway", "#f0f1ed", "#b9bdba", "subway"],
    ["subway-gray", "Gray subway", "#aeb8ba", "#e2e4e2", "subway"],
    ["subway-green", "Green subway", "#5f7f6d", "#d3dbd4", "subway"],
    ["vinyl-light", "Light vinyl", "#d9d2c4", "#c8c0b0", "speckle"],
  ]),
  ...all("stone", [
    ["slate", "Slate", "#5f6a70", "#444c51", "tile24"],
    ["travertine", "Travertine", "#d8c8ac", "#b6a484", "tile24"],
    ["flagstone", "Flagstone", "#9a9384", "#75705f", "flags"],
    ["marble-floor", "Marble, 12 in", "#ecebe8", "#c6c7c8", "tile12"],
    ["brick", "Brick", "#94594a", "#bcb0a2", "brick"],
    ["brick-tan", "Tan brick", "#b89a7a", "#d8cfc0", "brick"],
    ["brick-dark", "Dark brick", "#6d4338", "#9b8f82", "brick"],
    ["fieldstone", "Fieldstone", "#9a948a", "#c9c3b6", "fieldstone"],
    ["fieldstone-tan", "Fieldstone, tan", "#b5a58b", "#d9d0bf", "fieldstone"],
    ["limestone", "Cut limestone", "#cfc6b2", "#b0a68f", "ashlar"],
    ["concrete", "Concrete", "#b9b9b5"],
    ["concrete-dark", "Dark concrete", "#7f807e"],
  ]),
  ...all("carpet", [
    ["carpet-ivory", "Ivory", "#e3dccd", "#cfc7b5", "pile"],
    ["carpet-beige", "Beige", "#cbbca3", "#b5a58b", "pile"],
    ["carpet-gray", "Gray", "#a7a8a8", "#8f9091", "pile"],
    ["carpet-blue", "Blue", "#6d8296", "#596d81", "pile"],
    ["carpet-green", "Green", "#7f8d74", "#6b7961", "pile"],
    ["carpet-dark", "Charcoal", "#56585b", "#434548", "pile"],
  ]),
  ...all("counter", [
    ["marble-white", "White marble", "#f0efec", "#b4b8bb", "veins"],
    ["quartz-white", "White quartz", "#eeeeea", "#dcdcd7", "speckle"],
    ["quartz-gray", "Gray quartz", "#b8babb", "#a2a5a6", "speckle"],
    ["granite-black", "Black granite", "#2c2d2f", "#55585b", "speckle"],
    ["granite-brown", "Brown granite", "#8c7258", "#4b3d31", "speckle"],
    ["granite-gray", "Gray granite", "#a5a49f", "#5f6061", "speckle"],
    ["soapstone", "Soapstone", "#4d5557", "#737c7e", "veins"],
    ["butcher-maple", "Butcher block, maple", "#ddbf8b", "#b7945d", "strips"],
    ["butcher-walnut", "Butcher block, walnut", "#6d4629", "#452a17", "strips"],
    ["laminate-white", "White laminate", "#ecebe5"],
    ["laminate-gray", "Gray laminate", "#9c9c99"],
    ["stainless", "Stainless steel", "#b9bec2"],
  ]),
];

for (const id of [
  "clapboard",
  "wide-lap",
  "board-batten",
  "shingles",
  "stucco",
  "smooth",
  "brick",
  "asphalt",
  "metal-seam",
])
  for (const m of MATERIALS) if (m.id === id) m.paint = true;

const byId = new Map(MATERIALS.map((m) => [m.id, m]));
export const material = (id: string): Material | undefined => byId.get(id);

/** What a role is made of as a rule; the rest are painted. */
export const groupOf = (role: Role | undefined): MaterialGroup | undefined =>
  role === "siding" || role === "siding2"
    ? "siding"
    : role === "roof"
      ? "roofing"
      : role === "floor" || role === "deck"
        ? "wood"
        : role === "wetFloor" || role === "tile"
          ? "tile"
          : role === "workFloor" || role === "foundation" || role === "masonry"
            ? "stone"
            : role === "counter"
              ? "counter"
              : undefined;
