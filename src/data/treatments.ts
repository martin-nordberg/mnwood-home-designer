/** What walls and ceilings can have on them [TRIM-04, TRIM-05]. Inches. */

import type { CeilingTreatmentKind, WallTreatmentKind } from "../model/types.ts";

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

/** How far they come down, and how far apart they are; a tray's edge is that wide. */
export const CEILING_TREATMENTS: Record<
  CeilingTreatmentKind,
  {
    name: string;
    depth: number;
    depths: readonly [number, number];
    spacing: number;
    spacings: readonly [number, number];
    spacingName: string;
  }
> = {
  beams: {
    name: "Beams",
    depth: 8,
    depths: [3, 16],
    spacing: 48,
    spacings: [18, 144],
    spacingName: "Apart",
  },
  coffers: {
    name: "Coffers",
    depth: 5,
    depths: [2, 12],
    spacing: 48,
    spacings: [24, 96],
    spacingName: "Apart",
  },
  tray: {
    name: "Tray",
    depth: 7,
    depths: [3, 18],
    spacing: 20,
    spacings: [8, 48],
    spacingName: "Edge",
  },
};
