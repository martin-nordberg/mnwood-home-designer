/** Styles of doors and windows [OPEN-05], and the shapes of their tops [OPEN-06]. */

import type {
  DoorStyle,
  GarageStyle,
  Grille,
  Opening,
  OpeningHead,
  OpeningType,
  Sidelights,
} from "../model/types.ts";

export const DOOR_STYLE_NAMES: Record<DoorStyle, string> = {
  flush: "Flush",
  panel2: "Two-panel",
  panel5: "Five-panel",
  panel6: "Six-panel",
  french: "French, all glass",
  halfGlass: "Half glass",
  craftsman: "Craftsman",
};

export const GARAGE_STYLE_NAMES: Record<GarageStyle, string> = {
  ribbed: "Ribbed",
  paneled: "Paneled",
  carriage: "Carriage house",
};

export const GRILLE_NAMES: Record<Grille, string> = {
  "2/2": "Two over two",
  "6/6": "Six over six",
  "9/9": "Nine over nine",
  diamond: "Diamond",
  prairie: "Prairie",
};

export const HEAD_NAMES: Record<OpeningHead, string> = {
  arched: "Round arch",
  segmental: "Shallow arch",
};

export const SIDELIGHT_NAMES: Record<Sidelights, string> = {
  both: "On both sides",
  hinge: "On the hinge side",
  latch: "On the latch side",
};

/** Panes in each sash of a double-hung window: across and up. */
export const GRILLE_PANES: Partial<Record<Grille, readonly [number, number]>> = {
  "2/2": [2, 1],
  "6/6": [3, 2],
  "9/9": [3, 3],
};

const LEAVES: readonly OpeningType[] = ["hinged", "double", "pocket", "bifold"];

/** The styles that a type comes in. */
export function stylesOf(type: OpeningType): Record<string, string> | undefined {
  if (type === "garage") return GARAGE_STYLE_NAMES;
  return LEAVES.includes(type) ? DOOR_STYLE_NAMES : undefined;
}

export const takesGrille = (type: OpeningType) =>
  ["doubleHung", "casement", "fixed", "slider", "slidingGlass", "bay"].includes(type);

/** Sidelights and a transom go with doors to the outside, wherever they are. */
export const takesLights = (type: OpeningType) => type === "hinged" || type === "double";

/** A bay has a flat roof line of its own. */
export const takesHead = (type: OpeningType) => type !== "bay";

/** What a new one is like. */
export const usualStyle = (type: OpeningType): Opening["style"] =>
  type === "garage" ? "paneled" : LEAVES.includes(type) ? "panel6" : undefined;

/** One sidelight, or a transom, with the bar beside it. */
export const LIGHT = 14;
export const BAR = 2;

/** How much of an opening's height its arch takes. */
export function headRise(o: Pick<Opening, "head" | "width" | "height">): number {
  if (!o.head) return 0;
  const most = o.height * 0.75;
  return Math.min(most, o.head === "arched" ? o.width / 2 : Math.max(3, o.width * 0.15));
}

/** Where the door itself is, between its sidelights, from the jamb on the hinge side. */
export function doorSpan(
  o: Pick<Opening, "width" | "sidelights" | "type">,
): readonly [from: number, to: number] {
  if (!o.sidelights || !takesLights(o.type)) return [0, o.width];
  const side = LIGHT + BAR;
  return [o.sidelights === "latch" ? 0 : side, o.width - (o.sidelights === "hinge" ? 0 : side)];
}
