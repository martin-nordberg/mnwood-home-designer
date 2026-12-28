/** The usual sizes that new things get (requirements §22) [DP-06], in inches. */

import type { WallKind } from "../model/types.ts";

export const CEILING_HEIGHT = 96;
export const FLOOR_THICKNESS = 12;

/** Defaults per kind [WALL-03]. A wall's own values override them. */
export const WALL_DEFAULTS: Record<WallKind, { thickness: number; height?: number }> = {
  /** 2×6 with its finishes. */
  exterior: { thickness: 7 },
  /** 2×4 with drywall. */
  interior: { thickness: 4.5 },
  half: { thickness: 4.5, height: 42 },
  railing: { thickness: 3.5, height: 38 },
  divider: { thickness: 0 },
  glazed: { thickness: 5.5 },
};
