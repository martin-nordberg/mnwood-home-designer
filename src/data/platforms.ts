/** Porches, decks and balconies as they're first drawn [SITE-07], in inches. */

import type { ColumnStyle, Platform, PlatformKind } from "../model/types.ts";

export const PLATFORMS: Record<
  PlatformKind,
  {
    name: string;
    thickness: number;
    railing: boolean;
    columns: NonNullable<Platform["columns"]>;
  }
> = {
  porch: {
    name: "Porch",
    thickness: 8,
    railing: false,
    columns: { style: "square", width: 10, spacing: 102 },
  },
  deck: {
    name: "Deck",
    thickness: 10,
    railing: true,
    columns: { style: "post", width: 6, spacing: 96 },
  },
  balcony: {
    name: "Balcony",
    thickness: 10,
    railing: true,
    columns: { style: "post", width: 6, spacing: 96 },
  },
};

export const COLUMNS: Record<ColumnStyle, { name: string; width: number }> = {
  post: { name: "Post", width: 6 },
  square: { name: "Square column", width: 10 },
  round: { name: "Round column", width: 10 },
  craftsman: { name: "Tapered, on a pier", width: 14 },
};

/** What lies on top of the columns. */
export const BEAM = 10;
/** Posts under a deck. */
export const SUPPORT = { width: 5.5, spacing: 96 };
/** Piers of tapered columns: how high, and how much wider than the column. */
export const PIER = { height: 34, width: 1.45 };

/** Half of a column's greatest width where the railing meets it. */
export const halfAtRail = (c: NonNullable<Platform["columns"]>) =>
  (c.width * (c.style === "craftsman" ? PIER.width : 1)) / 2;
