/**
 * Doors, windows and cased openings: their names, usual sizes and the sizes to pick from
 * (requirements §22) [OPEN-02 to OPEN-04, DP-06]. In inches.
 */

import type { DoorType, OpeningType, WallKind, WindowType } from "../model/types.ts";

/** Where the tops of doors and windows line up. */
export const HEAD_HEIGHT = 80;

interface Kind {
  name: string;
  width: number;
  height: number;
  /** Usual widths. */
  widths: readonly number[];
}

const PASSAGE = [18, 24, 28, 30, 32, 36] as const;

export const DOORS: Record<DoorType, Kind> = {
  hinged: { name: "Hinged door", width: 32, height: 80, widths: PASSAGE },
  double: { name: "Double door", width: 60, height: 80, widths: [48, 60, 64, 72] },
  pocket: { name: "Pocket door", width: 32, height: 80, widths: [24, 28, 30, 32, 36] },
  bifold: { name: "Bifold door", width: 48, height: 80, widths: [24, 30, 36, 48, 60, 72] },
  slidingGlass: { name: "Sliding glass door", width: 72, height: 80, widths: [60, 72, 96, 144] },
  garage: { name: "Garage door", width: 108, height: 84, widths: [96, 108, 120, 192, 216] },
};

export const WINDOWS: Record<WindowType, Kind> = {
  doubleHung: { name: "Double-hung window", width: 36, height: 48, widths: [24, 28, 32, 36, 40] },
  casement: { name: "Casement window", width: 28, height: 48, widths: [20, 24, 28, 32, 36] },
  fixed: { name: "Fixed window", width: 48, height: 48, widths: [24, 36, 48, 60, 72] },
  slider: { name: "Sliding window", width: 48, height: 36, widths: [36, 48, 60, 72] },
  // On a seat, 18" above the floor.
  bay: { name: "Bay window", width: 96, height: 62, widths: [72, 84, 96, 108, 120] },
};

export const CASED: Kind = {
  name: "Cased opening",
  width: 48,
  height: 80,
  widths: [32, 36, 48, 60, 72, 96],
};

/** Usual heights: of the opening itself. */
export const HEIGHTS = { door: [80, 84, 96], window: [24, 36, 48, 54, 60, 72] } as const;

/** A usual bay window: how far out, and the angle of its sides. */
export const BAY = { depth: 24, angle: 45 } as const;
export const BAY_ANGLES = [30, 45, 60, 90] as const;

/** Front doors are wider than the ones inside. */
export const ENTRY_WIDTH = 36;

export const isDoor = (t: OpeningType): t is DoorType => t in DOORS;
export const isWindow = (t: OpeningType): t is WindowType => t in WINDOWS;

export const openingKind = (t: OpeningType): Kind =>
  isDoor(t) ? DOORS[t] : isWindow(t) ? WINDOWS[t] : CASED;

/** What a new one measures in this kind of wall. */
export function usualSize(type: OpeningType, wall: WallKind) {
  const { width, height } = openingKind(type);
  return {
    width: type === "hinged" && wall === "exterior" ? ENTRY_WIDTH : width,
    height,
    sill: isWindow(type) ? HEAD_HEIGHT - height : 0,
  };
}
