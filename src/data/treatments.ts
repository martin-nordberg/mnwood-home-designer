/** What walls and ceilings can have on them [TRIM-04, TRIM-05]. Inches. */

import type { WallTreatmentKind } from "../model/types.ts";

export const WALL_TREATMENTS: Record<
  WallTreatmentKind,
  { name: string; height: number; limits: readonly [number, number] }
> = {
  chair: { name: "Chair rail", height: 34, limits: [24, 60] },
  wainscot: { name: "Wainscoting, raised panels", height: 36, limits: [24, 84] },
  shaker: { name: "Wainscoting, flat panels", height: 36, limits: [24, 84] },
  board: { name: "Board and batten", height: 54, limits: [30, 144] },
  bead: { name: "Beadboard", height: 42, limits: [24, 144] },
  tile: { name: "Tile", height: 48, limits: [4, 144] },
  picture: { name: "Picture rail", height: 84, limits: [60, 132] },
};
