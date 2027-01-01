/** What a level gets from the rest of its building, and results remembered by both. */

import { floorHeights } from "../model/levels.ts";
import type {
  Building,
  CabinetStyle,
  Level,
  LevelId,
  OpeningId,
  OutsideTrim,
  TrimSet,
} from "../model/types.ts";
import type { ChimneyPlan } from "./chimneys.ts";
import { entryDoor } from "./outsideTrim.ts";
import { chimneysOn, levelRoofs, type RoofPlan } from "./roofs.ts";
import { levelStairs, type StairPlan } from "./stairs.ts";

export interface Beside {
  above?: Level;
  below?: Level;
  /** The stairs that start here, and those that arrive. */
  stairs?: readonly StairPlan[];
  wells?: readonly StairPlan[];
  /** The roofs that stand on it, and those that its walls and ceilings reach. */
  roofs?: readonly RoofPlan[];
  covers?: readonly RoofPlan[];
  chimneys?: readonly ChimneyPlan[];
  /** The foot of the level above, over this one's floor. */
  next?: number;
  /** The trim of the building. */
  trim?: TrimSet;
  outside?: OutsideTrim;
  /** The front door, if it's on this level and not under a porch. */
  entry?: OpeningId;
  first?: true;
  cabinets?: CabinetStyle;
  /** This level's floor, above the building's zero. */
  floor?: number;
  /** Under the first floor. */
  cellar?: true;
}

export function besideLevel(b: Building, id: LevelId): Beside {
  const at = b.levelOrder.indexOf(id);
  const level = (i: number) => {
    const key = b.levelOrder[i];
    return key === undefined ? {} : { level: b.levels[key] };
  };
  return {
    above: level(at + 1).level,
    below: level(at - 1).level,
    ...levelStairs(b, id),
    ...levelRoofs(b, id),
    ...chimneyPart(b, id),
    ...(at < b.levelOrder.indexOf(b.firstFloor) ? { cellar: true as const } : {}),
    ...(b.trim ? { trim: b.trim } : {}),
    ...(b.outside ? { outside: b.outside, ...entry(b, id) } : {}),
    ...(b.cabinets ? { cabinets: b.cabinets } : {}),
  };
}

const entry = (b: Building, id: LevelId): Partial<Beside> => {
  const door = b.outside?.entry && entryDoor(b, id);
  return {
    ...(id === b.firstFloor ? { first: true } : {}),
    ...(door ? { entry: door } : {}),
  };
};

/** Only where there are chimneys, so that nothing else is made anew when heights change. */
function chimneyPart(b: Building, id: LevelId): Partial<Beside> {
  const chimneys = chimneysOn(b, id);
  if (!chimneys.length) return {};
  const floors = floorHeights(b);
  const up = b.levelOrder[b.levelOrder.indexOf(id) + 1] as LevelId;
  const above = b.levels[up];
  const next = above && (floors.get(up) as number) - above.floorThickness;
  return { chimneys, floor: floors.get(id) as number, ...(above ? { next: next as number } : {}) };
}

/** Lists are made anew every time: what's in them counts. */
const sameValue = (a: unknown, b: unknown) =>
  a === b ||
  (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]));

const alike = (a: object, b: object) => {
  const [x, y] = [a, b] as Record<string, unknown>[];
  return [...Object.keys(a), ...Object.keys(b)].every((k) => sameValue(x?.[k], y?.[k]));
};

/** Keeps the last result for each level, for as long as nothing beside it changes either. */
export function remember<B extends object, T>(work: (level: Level, beside: B) => T) {
  const known = new WeakMap<Level, { beside: B; result: T }>();
  return (level: Level, beside: B): T => {
    const hit = known.get(level);
    if (hit && alike(hit.beside, beside)) return hit.result;
    const result = work(level, beside);
    known.set(level, { beside, result });
    return result;
  };
}
