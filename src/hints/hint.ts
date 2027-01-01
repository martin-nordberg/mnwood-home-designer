/**
 * Hints (design §13.1) [HINT-01]: things that make a house hard to believe or to live in. Each
 * kind is a small pure function over the design and what's derived from it.
 */

import { type Beside, besideLevel } from "../derive/beside.ts";
import { levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { type Thing, thingsIn } from "../derive/roomContents.ts";
import type { P2, RoomArea, WallGraph } from "../derive/wallGraph.ts";
import type { Building, HintSettings, Level, RoomId, Variant } from "../model/types.ts";

/** What a hint is about; the same as in a selection. */
export type HintItem = { building: string; level: string } & (
  | { kind: "level" }
  | { kind: "room" | "opening" | "wall" | "item" | "stair" | "roof" | "platform"; id: string }
);

/** In the order they're shown, with what they look for. */
export const HINT_KINDS = {
  entry: "Rooms that can't be entered",
  passage: "Tight passages, under 3′ 0″",
  stairs: "Steep stairs",
  headroom: "Low headroom, under 6′ 8″",
  door: "Doors that hit something",
  window: "Windows that something covers",
  bedroom: "Bedrooms without a window",
  span: "Long spans without support, over 20′",
  support: "Upstairs walls with nothing beneath",
  bath: "Bedrooms on a level without a bathroom",
  suite: "What suites are missing",
  guests: "Guests who have to cross a private room",
  routine: "Daily routines that squeeze, or can't get there",
  mcmansion: "“McMansion” looks: gables, windows, shutters and columns",
} as const;
export type HintKind = keyof typeof HINT_KINDS;

/** Nobody is teased without asking for it [HINT-03]. */
const OFF_AT_FIRST: readonly string[] = ["mcmansion"] satisfies HintKind[];

export const hintWanted = ({ kindsOn, kindsOff }: HintSettings, kind: string): boolean =>
  OFF_AT_FIRST.includes(kind) ? !!kindsOn?.includes(kind) : !kindsOff?.includes(kind);

/** The settings with a kind on or off. */
export function wantHint(hints: HintSettings, kind: string, on: boolean): HintSettings {
  const key = OFF_AT_FIRST.includes(kind) ? "kindsOn" : "kindsOff";
  const { [key]: before = [], ...rest } = hints;
  const others = before.filter((k) => k !== kind);
  const next = on === (key === "kindsOn") ? [...others, kind] : others;
  return next.length ? { ...rest, [key]: next } : rest;
}

export interface Hint {
  kind: HintKind;
  message: string;
  items: HintItem[];
  /** Tells hints of a kind about the same items apart. */
  about?: string;
}

/** One level, with everything the rules look at. */
export interface LevelView {
  building: string;
  b: Building;
  /** Its ID, and its place from the bottom. */
  id: string;
  n: number;
  level: Level;
  beside: Beside;
  graph: WallGraph;
  areas: Map<RoomId, RoomArea>;
  things: Thing[];
  /** Something on this level, for a hint. */
  item: (kind: "room" | "opening" | "wall" | "item" | "stair", id: string) => HintItem;
}

export function levelViews(v: Variant): LevelView[] {
  return v.buildingOrder.flatMap((building) => {
    const b = v.buildings[building];
    if (!b) return [];
    return b.levelOrder.flatMap((id, n): LevelView[] => {
      const level = b.levels[id];
      if (!level) return [];
      return [
        {
          building,
          b,
          id,
          n,
          level,
          beside: besideLevel(b, id),
          graph: levelGraph(level),
          areas: roomAreas(level),
          things: thingsIn(level),
          item: (kind, item) => ({ kind, building, level: id, id: item }),
        },
      ];
    });
  });
}

/** Looks at one level at a time, or at the whole design. */
export type LevelRule = (l: LevelView, v: Variant) => Hint[];
export type HintRule = (v: Variant) => Hint[];

/** The same for the same hint, however the design changes elsewhere. */
export const hintId = (h: Hint): string =>
  [
    h.kind,
    h.about ?? "",
    ...h.items.map((i) => ("id" in i ? i.id : `${i.building}/${i.level}`)).sort(),
  ].join(":");

/** Around some points: least and most along x and y. */
export type Box = readonly [number, number, number, number];
export function boxAround(points: readonly P2[]): Box {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}
/** Whether two are no farther apart than this. Most things are, and need no closer look. */
export const near = (a: Box, b: Box, reach = 0): boolean =>
  a[0] <= b[2] + reach && b[0] <= a[2] + reach && a[1] <= b[3] + reach && b[1] <= a[3] + reach;
