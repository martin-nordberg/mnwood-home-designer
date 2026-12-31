/**
 * Hints (design §13.1) [HINT-01]: things that make a house hard to believe or to live in. Each
 * kind is a pure function over the design and what's derived from it.
 */

import type { Variant } from "../model/types.ts";

/** What a hint is about; the same as in a selection. */
export type HintItem =
  | { kind: "level"; building: string; level: string }
  | {
      kind: "room" | "opening" | "wall" | "item";
      building: string;
      level: string;
      id: string;
    }
  | { kind: "stair"; building: string; level: string; id: string };

export type HintKind = "suite";

export interface Hint {
  kind: HintKind;
  message: string;
  items: HintItem[];
  /** Tells hints of a kind about the same items apart. */
  about?: string;
}

export type HintRule = (v: Variant) => Hint[];

/** The same for the same hint, however the design changes elsewhere. */
export const hintId = (h: Hint): string =>
  [h.kind, h.about ?? "", ...h.items.map((i) => ("id" in i ? i.id : i.level)).sort()].join(":");
