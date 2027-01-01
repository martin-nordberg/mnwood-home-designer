/** Trim on the outside of a house [TRIM-06], in inches. */

import type { OutsideTrim, ShutterStyle, SurroundStyle } from "../model/types.ts";

export const SHUTTER_NAMES: Record<ShutterStyle, string> = {
  louvered: "Louvered",
  paneled: "Paneled",
  board: "Boards with battens",
};

export const SURROUND_NAMES: Record<SurroundStyle, string> = {
  entablature: "Pilasters and a cornice",
  pediment: "Pilasters and a pediment",
  arched: "Pilasters and a curved pediment",
};

/** A shutter is half as wide as its window, so that it could close. Wider windows have none. */
export const SHUTTER_MOST = 27;
export const SHUTTER_LEAST = 8;
/** Between the casing and the shutter. */
export const SHUTTER_GAP = 0.5;

export const PILASTER = 6.5;

/** What each starts with when it's switched on. */
export const OUTSIDE_START = {
  corners: 5,
  base: 9,
  belt: 9,
  frieze: { size: 9, molding: "classic" },
  shutters: "louvered",
  entry: "pediment",
} as const satisfies OutsideTrim;

export const OUTSIDE_LIMITS = {
  corners: [2, 14],
  base: [4, 12],
  belt: [3, 12],
  frieze: [4, 24],
} as const;
