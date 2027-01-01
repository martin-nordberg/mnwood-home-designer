/**
 * Stairs worked out (design §9.3) [STAIR-01, STAIR-02, STAIR-06]: how many steps, where each one
 * is, and the opening in the floor above. The plan, the 3-D view and picking all start from this.
 */

import { FLOOR_THICKNESS } from "../data/defaults.ts";
import { HEADROOM, STAIR_GAP, STEP_RISE } from "../data/stairs.ts";
import { floorHeights } from "../model/levels.ts";
import type { Building, Level, LevelId, Stair, StairId } from "../model/types.ts";
import { inArea, roomAreas } from "./levelGraph.ts";
import { inPolygon, type P2 } from "./wallGraph.ts";

/** Steps in one direction. Heights are above the floor of the level it starts from. */
export interface Flight {
  /** The middle of its first riser, and the way it climbs. */
  at: P2;
  u: P2;
  /** Where it starts. */
  z: number;
  /** One more than its treads: the last one reaches a landing or the floor. */
  risers: number;
}

export interface Tread {
  /** Front right, back right, back left, front left, as one climbs. */
  corners: [P2, P2, P2, P2];
  z: number;
  landing?: boolean;
}

export interface StairPlan {
  id: StairId;
  /** With the place and shape of the stair above, if it follows one. */
  stair: Stair;
  from: LevelId;
  /** None if there's no level above. */
  to?: LevelId;
  steps: number;
  rise: number;
  /** Where the first step stands, and where the last one arrives. */
  bottom: number;
  top: number;
  flights: Flight[];
  treads: Tread[];
  /** Everything it covers, in overlapping rectangles. */
  outline: P2[][];
  /** The opening in the floor above, in overlapping rectangles. */
  well: P2[][];
  /** Along its middle, from the bottom to the top. */
  path: P2[];
  /** Outdoor steps that end at the edge of a platform. */
  flush?: true;
}

/** There's room to walk beneath a step that's as high as this over the floor. */
const UNDER = 90;

/** What of a stair is in the way on the level it starts from. */
export const lowPart = (s: Pick<StairPlan, "treads">): P2[][] =>
  s.treads.filter((t) => t.z < UNDER).map((t) => t.corners);

/** A stair that follows the one above has its place and shape. */
export function resolveStair(b: Building, id: StairId): Stair | undefined {
  const own = b.stairs[id];
  let s = own;
  for (let i = 0; s?.under !== undefined && i < b.levelOrder.length; i++) {
    const next: Stair | undefined = b.stairs[s.under];
    if (!next) break;
    s = next;
  }
  if (!own || !s || s === own) return own;
  const { x, y, angle, width, tread, shape, turn } = s;
  const { split: _, ...rest } = own;
  const split = s.split === undefined ? {} : { split: s.split };
  return { ...rest, x, y, angle, width, tread, shape, turn, ...split };
}

const known = new WeakMap<Stair, { key: string; plan: StairPlan }>();

export function stairPlan(b: Building, id: StairId): StairPlan | undefined {
  const raw = b.stairs[id];
  const stair = resolveStair(b, id);
  const level = stair && b.levels[stair.from];
  if (!raw || !stair || !level) return undefined;
  const { drop } = stair;
  if (drop !== undefined) {
    const base = { id, stair, from: stair.from, bottom: -drop, top: 0, ...toPlatform(b, stair) };
    const key = JSON.stringify(base);
    const hit = known.get(raw);
    if (hit?.key === key) return hit.plan;
    const plan = layStair(base);
    known.set(raw, { key, plan });
    return plan;
  }
  const to = b.levelOrder[b.levelOrder.indexOf(stair.from) + 1];
  const above = to === undefined ? undefined : b.levels[to];
  const heights = floorHeights(b);
  const top = above
    ? (heights.get(to as LevelId) as number) - (heights.get(stair.from) as number)
    : level.ceiling + FLOOR_THICKNESS;
  const base = {
    id,
    stair,
    from: stair.from,
    ...(above ? { to: to as LevelId } : {}),
    bottom: floorAt(level, stair),
    top,
    ceiling: above ? top - above.floorThickness : undefined,
  };
  const key = JSON.stringify(base);
  const hit = known.get(raw);
  if (hit?.key === key) return hit.plan;
  const plan = layStair(base);
  known.set(raw, { key, plan });
  return plan;
}

/** Outdoor steps that end at a porch or a deck go up to it, without a step of their own on top. */
function toPlatform(b: Building, s: Stair): { top?: number; flush?: true } {
  const a = (s.angle * Math.PI) / 180;
  for (const p of Object.values(b.platforms)) {
    if (p.level !== s.from || p.z <= -(s.drop ?? 0)) continue;
    const run = (stepsUp(p.z + (s.drop ?? 0)) - 1) * s.tread + 3;
    const end: P2 = [s.x + Math.cos(a) * run, s.y + Math.sin(a) * run];
    const before: P2 = [end[0] - Math.cos(a) * 9, end[1] - Math.sin(a) * 9];
    const outline = p.points.map((q): P2 => [q.x, q.y]);
    if (inPolygon(end, outline) && !inPolygon(before, outline)) return { top: p.z, flush: true };
  }
  return {};
}

/** How many steps it takes outdoors. */
export const stepsUp = (height: number) => Math.max(1, Math.ceil(height / STEP_RISE - 1e-6));

/** The floor under its first step, which can be sunken. */
function floorAt(level: Level, s: Stair): number {
  const a = (s.angle * Math.PI) / 180;
  const p: P2 = [s.x + Math.cos(a) * 3, s.y + Math.sin(a) * 3];
  for (const [id, area] of roomAreas(level))
    if (inArea(p, area)) return level.rooms[id]?.floorOffset ?? 0;
  return 0;
}

interface Base {
  id: StairId;
  stair: Stair;
  from: LevelId;
  to?: LevelId;
  bottom: number;
  top: number;
  ceiling?: number;
  flush?: true;
}

export function layStair({ ceiling, ...base }: Base): StairPlan {
  const { stair, bottom, top } = base;
  const { width: w, tread } = stair;
  const outdoors = stair.drop !== undefined;
  const steps = Math.max(outdoors ? 1 : 2, Math.ceil((top - bottom) / STEP_RISE - 1e-6));
  const rise = (top - bottom) / steps;
  const a = (stair.angle * Math.PI) / 180;
  const tidy = (n: number) => (Math.abs(n) < 1e-12 ? 0 : n);
  const u: P2 = [tidy(Math.cos(a)), tidy(Math.sin(a))];
  const k = stair.turn === "left" ? 1 : -1;
  /** From the first flight's own axes: along it, and to the side it turns to. */
  const at = (x: number, y: number): P2 => [
    stair.x + u[0] * x - u[1] * y * k,
    stair.y + u[1] * x + u[0] * y * k,
  ];
  const straight = outdoors || stair.shape === "straight";
  // The last outdoor step is level with the floor, in front of the door.
  const split = straight
    ? steps + (outdoors && !base.flush ? 1 : 0)
    : Math.min(steps - 1, Math.max(1, Math.round(stair.split ?? steps / 2)));
  const l1 = (split - 1) * tread;
  const flights: Flight[] = [{ at: at(0, 0), u, z: bottom, risers: split }];
  const path: P2[] = [at(0, 0)];
  let landing: P2[] | undefined;
  /** How far the landing goes sideways. */
  const far = stair.shape === "U" ? w * 1.5 + STAIR_GAP : w / 2;
  if (!straight) {
    const rest = (steps - split - 1) * tread;
    const z = bottom + split * rise;
    landing = [at(l1, -w / 2), at(l1 + w, -w / 2), at(l1 + w, far), at(l1, far)];
    const middle = l1 + w / 2;
    if (stair.shape === "L") {
      const side: P2 = [tidy(-u[1] * k), tidy(u[0] * k)];
      flights.push({ at: at(middle, w / 2), u: side, z, risers: steps - split });
      path.push(at(middle, 0), at(middle, w / 2 + rest));
    } else {
      const over = w + STAIR_GAP;
      flights.push({ at: at(l1, over), u: [-u[0] || 0, -u[1] || 0], z, risers: steps - split });
      path.push(at(middle, 0), at(middle, over), at(l1 - rest, over));
    }
  } else path.push(at(l1, 0));

  const treads: Tread[] = [];
  const outline: P2[][] = [];
  const well: P2[][] = [];
  const open = (z: number) => ceiling !== undefined && z + HEADROOM > ceiling + 1e-6;
  const landed = !!landing && open(bottom + split * rise);
  flights.forEach((f, n) => {
    const length = (f.risers - 1) * tread;
    const box = (x0: number, x1: number) => flightBox(f, w, x0, x1);
    let from: number | undefined;
    for (let i = 1; i < f.risers; i++) {
      const z = f.z + i * rise;
      treads.push({ corners: box((i - 1) * tread, i * tread), z });
      if (from === undefined && open(z)) from = (i - 1) * tread;
    }
    if (length > 0) outline.push(box(0, length));
    if (!n && landing) {
      treads.push({
        corners: landing as Tread["corners"],
        z: bottom + split * rise,
        landing: true,
      });
      outline.push(landing);
    }
    // Over the landing too, so that the parts of the opening overlap.
    const [x0, x1] = n ? [landed ? -w : from, length] : [from, landed ? length + w : length];
    if (x0 !== undefined && x1 - x0 > 0.01) well.push(box(x0, x1));
    else if (!n && landed && landing) well.push(landing);
  });
  if (landed && stair.shape === "U") {
    const back = (steps - split - 1) * tread;
    const x = Math.max(0, Math.min(l1, l1 - back));
    well.push([
      at(x, w / 2 - 0.1),
      at(l1 + w, w / 2 - 0.1),
      at(l1 + w, w / 2 + STAIR_GAP + 0.1),
      at(x, w / 2 + STAIR_GAP + 0.1),
    ]);
  }
  // Turned to the right, the side axis points the other way: keep them counter-clockwise.
  const ccw = (p: P2[]) => (signed(p) < 0 ? [...p].reverse() : p);
  return {
    ...base,
    steps,
    rise,
    flights,
    treads,
    outline: outline.map(ccw),
    well: well.map(ccw),
    path,
  };
}

const signed = (p: readonly P2[]) =>
  p.reduce((sum, a, i) => {
    const b = p[(i + 1) % p.length] as P2;
    return sum + a[0] * b[1] - a[1] * b[0];
  }, 0);

/** Part of a flight, from one distance along it to another. */
export function flightBox(f: Flight, width: number, x0: number, x1: number): [P2, P2, P2, P2] {
  const at = (x: number, y: number): P2 => [
    f.at[0] + f.u[0] * x - f.u[1] * y,
    f.at[1] + f.u[1] * x + f.u[0] * y,
  ];
  const h = width / 2;
  return [at(x0, -h), at(x1, -h), at(x1, h), at(x0, h)];
}

/** The stairs that start on a level, and those that arrive there. */
export function levelStairs(b: Building, id: LevelId): { stairs: StairPlan[]; wells: StairPlan[] } {
  const all = Object.keys(b.stairs).flatMap((s) => stairPlan(b, s) ?? []);
  return { stairs: all.filter((s) => s.from === id), wells: all.filter((s) => s.to === id) };
}

export const inStair = (p: P2, parts: readonly P2[][]) => parts.some((o) => inPolygon(p, o));

/** The stair under a point of a level. One that arrives there is only met in its opening. */
export const stairAt = (
  p: P2,
  { stairs = [], wells = [] }: { stairs?: readonly StairPlan[]; wells?: readonly StairPlan[] },
): StairPlan | undefined =>
  stairs.find((s) => inStair(p, s.outline)) ?? wells.find((s) => inStair(p, s.well));

/** Its box in its own directions: the middle, how far along, and how far across. */
export function stairBox(s: StairPlan) {
  const { u, at } = s.flights[0] as Flight;
  const all = s.outline.flat();
  const x = all.map((p) => (p[0] - at[0]) * u[0] + (p[1] - at[1]) * u[1]);
  const y = all.map((p) => -(p[0] - at[0]) * u[1] + (p[1] - at[1]) * u[0]);
  const [x0, x1] = [Math.min(...x), Math.max(...x)];
  const [y0, y1] = [Math.min(...y), Math.max(...y)];
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return {
    x: at[0] + u[0] * cx - u[1] * cy,
    y: at[1] + u[1] * cx + u[0] * cy,
    angle: s.stair.angle,
    width: x1 - x0,
    depth: y1 - y0,
  };
}
