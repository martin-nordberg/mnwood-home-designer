/**
 * Daily routines (design §11) [FLOW-03]: named lists of stops, and the way from each to the next.
 * Stops are rooms, doors, or things like a refrigerator, so they last while the plan changes.
 */

import { APPLIANCES, SINKS } from "../data/cabinets.ts";
import { FIXTURES } from "../data/fixtures.ts";
import { isWindow } from "../data/openings.ts";
import { roomAreas } from "../derive/levelGraph.ts";
import { onWall, openingAxes, outward } from "../derive/openings.ts";
import { type Thing, thingsIn } from "../derive/roomContents.ts";
import { OUTSIDE, roomGraph } from "../derive/roomGraph.ts";
import { toSite } from "../derive/section.ts";
import { allRooms } from "../derive/suites.ts";
import { inPolygon, type P2, type RoomArea } from "../derive/wallGraph.ts";
import { floorHeights } from "../model/levels.ts";
import type {
  ApplianceType,
  Building,
  BuildingId,
  FixtureKind,
  LevelId,
  OpeningId,
  Routine,
  RoutineId,
  SinkType,
  Stop,
  Variant,
} from "../model/types.ts";
import { type Sheet, type WalkGrid, walkGrid } from "./grid.ts";
import { findRoute, type Route, type Spot, spotNear } from "./route.ts";
import { type TightSpot, tightSpots } from "./tight.ts";

/** One routine in one variant. */
export interface RoutineWay {
  /** From each stop that's there to the next; undefined where there's no way. */
  legs: (Route | undefined)[];
  /** Where each stop is; undefined for one that's gone. */
  stops: (Spot | undefined)[];
  /** Inches, of one time. */
  length: number;
  doors: Route["doors"];
  tight: TightSpot[];
  /** Two stops have no way between them. */
  blocked: boolean;
}

const thingNames = (what: string): string | undefined =>
  what.startsWith("sink:")
    ? SINKS[what.slice(5) as SinkType]?.name
    : (APPLIANCES[what as ApplianceType]?.name ?? FIXTURES[what as FixtureKind]?.name);

/** As it's shown in lists. Undefined when it's gone. */
export function stopName(v: Variant, s: Stop): string | undefined {
  if (s.kind === "thing") return placesOf(v, s).length ? thingNames(s.what) : undefined;
  const level = v.buildings[s.building]?.levels[s.level];
  if (s.kind === "room") return level?.rooms[s.id]?.name;
  const o = level?.openings[s.id];
  if (!o || isWindow(o.type)) return undefined;
  const here = `${s.building}/${s.level}/`;
  const way = roomGraph(v).ways.find(
    (w) => w.id === s.id && w.through !== "stairs" && (w.a + w.b).includes(here),
  );
  const [a, b] = [way?.a, way?.b].map((k) =>
    k?.startsWith(here) ? level?.rooms[k.slice(here.length)]?.name : undefined,
  );
  const what = o.type === "garage" ? "Garage door" : o.type === "cased" ? "Opening" : "Door";
  if (way && (way.a === OUTSIDE || way.b === OUTSIDE))
    return `${o.type === "garage" ? what : "Outside door"} of ${a ?? b ?? "a room"}`;
  return a && b ? `${what} between ${a} and ${b}` : what;
}

interface PlacedThing extends Thing {
  building: BuildingId;
  level: LevelId;
}
const allThings = (v: Variant): PlacedThing[] =>
  v.buildingOrder.flatMap((building) =>
    Object.entries(v.buildings[building]?.levels ?? {}).flatMap(([level, l]) =>
      thingsIn(l).map((t) => ({ ...t, building, level })),
    ),
  );

/** Those of its kind: in its own room, if there still are any there. */
function placesOf(v: Variant, s: Extract<Stop, { kind: "thing" }>): PlacedThing[] {
  const all = allThings(v).filter((t) => t.what === s.what);
  const { in: own } = s;
  const near = own
    ? all.filter((t) => t.building === own.building && t.level === own.level && t.room === own.id)
    : [];
  return near.length ? near : all;
}

const spotIn = (g: WalkGrid, b: Building, level: LevelId, p: P2, offset = 0): Spot | undefined =>
  spotNear(g, toSite(b.place, p), b.place.floorZ + (floorHeights(b).get(level) ?? 0) + offset);

/** Where most of a room's free floor is around one. */
function middleOf(s: Sheet, area: RoomArea): P2 | undefined {
  const xs = area.polygon.map((p) => p[0]);
  const ys = area.polygon.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  let best: P2 | undefined;
  let most = Number.NEGATIVE_INFINITY;
  const of = (v: number, from: number, n: number) =>
    Math.min(n, Math.max(0, Math.round((v - from) / s.cell)));
  for (let r = of(y0, s.y, s.rows); r < of(y1, s.y, s.rows); r++)
    for (let c = of(x0, s.x, s.cols); c < of(x1, s.x, s.cols); c++) {
      const i = r * s.cols + c;
      if (Number.isNaN(s.floor[i])) continue;
      const p: P2 = [s.x + (c + 0.5) * s.cell, s.y + (r + 0.5) * s.cell];
      // In a long room, its middle rather than an end.
      const off = Math.hypot(p[0] - (x0 + x1) / 2, p[1] - (y0 + y1) / 2);
      const room = (s.clear[i] as number) - off * 0.1;
      if (room <= most || !inPolygon(p, area.polygon)) continue;
      if (area.holes.some((h) => inPolygon(p, h))) continue;
      most = room;
      best = p;
    }
  return best;
}

/** Everywhere a stop can be: only things can be in several places. */
function spotsOf(v: Variant, g: WalkGrid, stop: Stop): Spot[] {
  const one = (s: Spot | undefined) => (s ? [s] : []);
  if (stop.kind === "thing")
    return placesOf(v, stop).flatMap((t) => {
      const b = v.buildings[t.building];
      const offset = t.room ? b?.levels[t.level]?.rooms[t.room]?.floorOffset : 0;
      return b ? one(spotIn(g, b, t.level, t.at, offset)) : [];
    });
  const b = v.buildings[stop.building];
  const level = b?.levels[stop.level];
  if (!b || !level) return [];
  if (stop.kind === "room") {
    const area = roomAreas(level).get(stop.id);
    const s = g.sheets.find(
      (x) => x.kind === "level" && x.building === stop.building && x.level === stop.level,
    );
    const at = area && s && middleOf(s, area);
    return at ? one(spotIn(g, b, stop.level, at, level.rooms[stop.id]?.floorOffset)) : [];
  }
  const o = level.openings[stop.id];
  const w = o && !isWindow(o.type) ? openingAxes(level, o) : undefined;
  return o && w ? one(spotIn(g, b, stop.level, onWall(w, o.at, (w.left + w.right) / 2))) : [];
}

const found = new WeakMap<WalkGrid, Map<string, Route | undefined>>();

/** The same legs are in several routines, and there again after most changes to one. */
function leg(g: WalkGrid, from: Spot, to: Spot): Route | undefined {
  const all = found.get(g) ?? new Map<string, Route | undefined>();
  found.set(g, all);
  const key = [from.sheet, from.x, from.y, to.sheet, to.x, to.y].join();
  if (!all.has(key)) all.set(key, findRoute(g, from, to));
  return all.get(key);
}

/** So many of a kind are tried, to find the one that's nearest to walk to. */
const TRIED = 6;

export function stopsWay(v: Variant, stops: readonly Stop[]): RoutineWay {
  const g = walkGrid(v);
  const out: RoutineWay = { legs: [], stops: [], length: 0, doors: [], tight: [], blocked: false };
  const places = stops.map((s) => spotsOf(v, g, s));
  let from: Spot | undefined;
  for (const [n, all] of places.entries()) {
    if (!all.length) {
      out.stops.push(undefined);
      continue;
    }
    if (!from) {
      // The first is the one nearest to the next stop.
      const next = places.slice(n + 1).find((p) => p.length)?.[0];
      const apart = (p: Spot) =>
        next ? Math.hypot(p.x - next.x, p.y - next.y) + (p.sheet === next.sheet ? 0 : 1000) : 0;
      from = [...all].sort((a, b) => apart(a) - apart(b))[0];
      out.stops.push(from);
      continue;
    }
    let best: { to: Spot; route: Route } | undefined;
    for (const to of all.slice(0, TRIED)) {
      const route = leg(g, from, to);
      if (route && (!best || route.length < best.route.length)) best = { to, route };
    }
    const to = best?.to ?? (all[0] as Spot);
    out.stops.push(to);
    out.legs.push(best?.route);
    if (best) {
      out.length += best.route.length;
      out.doors.push(...best.route.doors);
      for (const t of tightSpots(g, best.route))
        if (!out.tight.some((o) => o.sheet === t.sheet && Math.hypot(o.x - t.x, o.y - t.y) < 24))
          out.tight.push(t);
    } else out.blocked = true;
    from = to;
  }
  return out;
}

export const routineWays = (v: Variant): Map<RoutineId, RoutineWay> =>
  new Map(Object.entries(v.routines ?? {}).map(([id, r]) => [id, stopsWay(v, r.stops)]));

/** All that one can add as a stop. */
export function allStops(v: Variant): { group: string; stops: Stop[] }[] {
  const outer: Stop[] = [];
  for (const [building, b] of Object.entries(v.buildings))
    for (const [level, l] of Object.entries(b.levels))
      for (const [id, o] of Object.entries(l.openings))
        if (!isWindow(o.type) && outward(l, o)) outer.push({ kind: "door", building, level, id });
  const kinds = [...new Set(allThings(v).map((t) => t.what))];
  return [
    {
      group: "Rooms",
      stops: allRooms(v).map(({ building, level, id }) => ({ kind: "room", building, level, id })),
    },
    { group: "Things", stops: kinds.map((what) => ({ kind: "thing", what })) },
    { group: "Outside doors", stops: outer },
  ].filter((g) => g.stops.length) as { group: string; stops: Stop[] }[];
}

/** The outside door that's most likely the front one. */
function frontDoor(v: Variant): Stop | undefined {
  const building = v.buildingOrder.find((b) => v.buildings[b]?.kind === "house");
  const b = building ? v.buildings[building] : undefined;
  const level = b?.levels[b.firstFloor];
  if (!building || !b || !level) return undefined;
  const all = Object.entries(level.openings).flatMap(([id, o]): { id: OpeningId; n: number }[] => {
    const out =
      isWindow(o.type) || o.type === "garage" || o.sill > 0 ? undefined : outward(level, o);
    return out ? [{ id, n: out[1] + (o.type === "slidingGlass" ? 2 : 0) }] : [];
  });
  const id = all.sort((p, q) => p.n - q.n)[0]?.id;
  return id ? { kind: "door", building, level: b.firstFloor, id } : undefined;
}

/** What most households do, as far as the home has the rooms for it. */
export function usualRoutines(v: Variant): Routine[] {
  const rooms = allRooms(v);
  const things = new Set<string>(allThings(v).map((t) => t.what));
  const as = ({ building, level, id }: (typeof rooms)[number]): Stop => ({
    kind: "room",
    building,
    level,
    id,
  });
  const room = (...uses: string[]) => {
    for (const use of uses) {
      const r = rooms.find((x) => x.room.use === use);
      if (r) return as(r);
    }
    return undefined;
  };
  const thing = (what: string): Stop | undefined =>
    things.has(what) ? { kind: "thing", what } : undefined;
  const door = frontDoor(v);
  const beds = rooms.filter((r) => r.room.use === "bedroom");
  const main = beds.find((r) => /main|primary|owner/i.test(r.room.name)) ?? beds[0];
  const bed = main && as(main);
  const baths = rooms.filter((r) => r.room.use === "bath");
  // A bath by the bedrooms, and another for guests.
  const own = baths.find((r) => r.building === main?.building && r.level === main.level);
  const first = (r: (typeof rooms)[number]) => r.level === r.b.firstFloor;
  const powder = baths.find((r) => first(r) && /powder|half|guest/i.test(r.room.name));
  const guests = powder ?? baths.find(first);
  const kitchen = thing("refrigerator") ?? room("kitchen");
  const make = (name: string, times: number, stops: (Stop | undefined)[]): Routine[] => {
    const there = stops.filter((s) => s !== undefined);
    return there.length > 1 ? [{ name, times, stops: there }] : [];
  };
  const laundry = thing("washer") ?? room("laundry");
  return [
    ...make("Getting up", 7, [bed, own && as(own), room("kitchen")]),
    ...make("Groceries", 2, [room("garage") ?? door, room("mudroom"), room("pantry"), kitchen]),
    ...(laundry
      ? make("Laundry", 3, [
          ...beds
            .filter((b) => b !== main)
            .slice(0, 3)
            .map(as),
          bed,
          laundry,
          bed,
        ])
      : []),
    ...make("Guests", 1, [door, room("living"), guests && as(guests), room("dining")]),
  ];
}
