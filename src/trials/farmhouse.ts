/** A house with a wing, dormers, a porch and a chimney: Phase 0's roof-joining trial (task 0.4). */

import type { JoinInput, PlacedRoof, PlacedWall } from "../geometry/roofs/join.ts";
import {
  buildRoof,
  type P2,
  type RoofEdgeSpec,
  type RoofSpec,
  type RoofStyle,
  styleEdges,
} from "../geometry/roofs/roof.ts";

export interface FarmhouseOptions {
  mainStyle: RoofStyle;
  mainPitch: number;
  wingStyle: RoofStyle;
  /** Feet. */
  wingWidth: number;
  wingPitch: number;
  dormerStyle: "gable" | "hip" | "shed";
  /** Feet from the left end of the house to the dormer's middle. */
  dormerAlong: number;
  /** Feet from the front wall. */
  dormerBack: number;
  chimney: boolean;
}

export const FARMHOUSE: FarmhouseOptions = {
  mainStyle: "gable",
  mainPitch: 10,
  wingStyle: "gable",
  wingWidth: 20,
  wingPitch: 10,
  dormerStyle: "gable",
  dormerAlong: 12,
  dormerBack: 3,
  chimney: true,
};

const T = 6;
/** Height of the main walls, and of the attic floor. */
export const PLATE = 216;
export const DEEP = 28 * 12;
export const WIDE = 44 * 12;
const THICK = 9;

export const box = (x0: number, y0: number, x1: number, y1: number): P2[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

function place(spec: RoofSpec, rest: number, open = false): PlacedRoof {
  const r = buildRoof(spec);
  if (!r.ok) throw new Error(r.message);
  return { ...r.roof, walls: spec.outline, rest, thickness: THICK, open };
}

export function farmhouse(o: FarmhouseOptions): JoinInput {
  const none = (e: RoofEdgeSpec): RoofEdgeSpec => ({ ...e, kind: "none" });
  const main = box(0, 0, WIDE, DEEP);
  const roofs = [
    place(
      {
        outline: main,
        edges: styleEdges(main, o.mainStyle, { pitch: o.mainPitch }),
        bearing: PLATE,
      },
      0,
    ),
  ];

  // The wing runs back from the house. Its roof carries on to the middle of the main one.
  const wx0 = 22 * 12;
  const wx1 = wx0 + o.wingWidth * 12;
  const wy1 = DEEP + 18 * 12;
  const wing = box(wx0, DEEP / 2, wx1, wy1);
  const slope = (pitch: number, overhang = 12): RoofEdgeSpec => ({
    kind: "slope",
    pitch,
    overhang,
  });
  const gable: RoofEdgeSpec = { kind: "gable", pitch: 6, overhang: 12 };
  roofs.push(
    place(
      {
        outline: wing,
        edges: [
          none(gable),
          slope(o.wingPitch),
          o.wingStyle === "hip" ? slope(o.wingPitch) : gable,
          slope(o.wingPitch),
        ],
        bearing: PLATE,
      },
      0,
    ),
  );

  // The dormer also reaches back to the ridge; the main roof cuts it off where it goes in.
  const dw = 4.5 * 12;
  const dx = o.dormerAlong * 12;
  const dy = o.dormerBack * 12;
  const dormer = box(dx - dw, dy, dx + dw, DEEP / 2);
  const surface = PLATE + (dy * o.mainPitch) / 12;
  const small: RoofEdgeSpec = { ...gable, overhang: 8 };
  const dormerEdges: RoofEdgeSpec[] =
    o.dormerStyle === "shed"
      ? [slope(3, 8), small, none(gable), small]
      : [o.dormerStyle === "hip" ? slope(8, 8) : small, slope(8, 8), none(gable), slope(8, 8)];
  roofs.push(place({ outline: dormer, edges: dormerEdges, bearing: surface + 56 }, 0));

  // A porch along the front, one floor up, against the taller wall.
  const porch = box(4 * 12, -8 * 12, WIDE - 4 * 12, 0);
  roofs.push(
    place(
      {
        outline: porch,
        edges: [slope(3), slope(3), none(gable), slope(3)],
        bearing: 100,
      },
      0,
      true,
    ),
  );

  const outer = (x0: number, y0: number, x1: number, y1: number): PlacedWall => ({
    outline: box(x0, y0, x1, y1),
    base: 0,
    top: PLATE,
    rises: true,
  });
  const walls: PlacedWall[] = [
    outer(0, 0, WIDE, T),
    outer(0, T, T, DEEP - T),
    outer(WIDE - T, T, WIDE, DEEP - T),
    outer(0, DEEP - T, wx0 + T, DEEP),
    // Between the house and the wing the wall is an inner one, and stops at the attic floor.
    { ...outer(wx0 + T, DEEP - T, wx1 - T, DEEP), rises: false },
    outer(wx1 - T, DEEP - T, WIDE, DEEP),
    outer(wx0, DEEP, wx0 + T, wy1),
    outer(wx1 - T, DEEP, wx1, wy1),
    outer(wx0 + T, wy1 - T, wx1 - T, wy1),
    { ...outer(dx - dw, dy, dx + dw, dy + T), base: PLATE, on: 0 },
    { ...outer(dx - dw, dy + T, dx - dw + T, DEEP / 2), base: PLATE, on: 0 },
    { ...outer(dx + dw - T, dy + T, dx + dw, DEEP / 2), base: PLATE, on: 0 },
  ];
  for (const x of [4 * 12, 16 * 12, 28 * 12, WIDE - 4 * 12 - 6])
    walls.push({ outline: box(x, -8 * 12, x + 6, -8 * 12 + 6), base: 0, top: 100, rises: true });
  const through = o.chimney
    ? [{ outline: box(20, DEEP / 2 - 18, 56, DEEP / 2 + 18), base: 0, top: 420 }]
    : [];
  return { roofs, walls, through };
}
