/** Sizes of stairs (requirements §22) [STAIR-01, DP-06], in inches. */

import type { StairShape, StairSide } from "../model/types.ts";

/** The highest a step gets. */
export const STEP_RISE = 7.75;
export const STEP_TREAD = 10;
export const STAIR_WIDTH = 36;
/** The clear height over a step. Where there's less, the floor above is open. */
export const HEADROOM = 80;
/** Between the two flights of a U. */
export const STAIR_GAP = 4;
/** A plan is cut this high. The rest of a stair is drawn dashed. */
export const STAIR_CUT = 48;

export const SIDE_NAMES: Record<StairSide, string> = {
  auto: "Automatic",
  railing: "Railing",
  closed: "Closed",
  open: "Open",
};

export const STAIR_NAMES: Record<StairShape, string> = {
  straight: "Straight",
  L: "L-shaped",
  U: "U-shaped",
};
