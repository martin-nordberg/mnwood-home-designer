/**
 * Walking through the house (design §10.5) [VIEW-06, VIEW-12]: where one is, which way one looks,
 * and what a click, a drag, a key and the passing of time do to that. It knows nothing of the
 * screen.
 */

import { type Accessor, createSignal } from "solid-js";
import { isWindow } from "../data/openings.ts";
import { roomAreas } from "../derive/levelGraph.ts";
import { onWall, openingAxes, outward } from "../derive/openings.ts";
import { fromSite, toSite } from "../derive/section.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { heightAt, type Sheet, walkGrid } from "../flow/grid.ts";
import { findRoute, type Route, type Spot, spotNear, standBeyond, walk } from "../flow/route.ts";
import { floorHeights } from "../model/levels.ts";
import type { BuildingId, Level, LevelId, OpeningId, Variant } from "../model/types.ts";
import { placeIn, type Session } from "./session.ts";

/** 5′ 6″. */
export const EYE = 66;
/** Inches in a second. */
const PACE = 80;
const FAST = 170;
/** Radians in a second, with the arrow keys. */
const TURN = 1.9;
const LOOK_PER_PX = 0.0045;
const STEEPEST = 1.35;
/** Doors open from this far, and close a little farther away. */
const DOOR_NEAR = 48;
const DOOR_FAR = 62;
const DOOR_MS = 380;

export type WalkKey = "ahead" | "back" | "left" | "right" | "turnLeft" | "turnRight" | "fast";

/** Where one is, in the site. */
export interface Standing {
  x: number;
  y: number;
  /** Of the eyes. */
  z: number;
  /** Counter-clockwise from +X, and up; radians. */
  yaw: number;
  pitch: number;
  building?: BuildingId;
  level?: LevelId;
}

export interface Walker {
  /** Undefined while not walking. */
  at: Accessor<Standing | undefined>;
  start(): boolean;
  stop(): void;
  /** Drags the picture, in px. */
  look(dx: number, dy: number): void;
  /** Goes to a place in the site by the shortest way. False if there's none. */
  goTo(p: P2, z: number): boolean;
  goThrough(building: BuildingId, level: LevelId, door: OpeningId): boolean;
  /** Is there at once: a place on a level, in its building's coordinates. */
  jump(building: BuildingId, level: LevelId, p: P2): boolean;
  /** Goes back to how one stood before. */
  stand(s: Pick<Standing, "x" | "y" | "z" | "yaw" | "pitch">): boolean;
  step(inches: number): void;
  press(key: WalkKey, down: boolean): void;
  releaseKeys(): void;
  /** Time passes. True if anything looks different. */
  tick(ms: number): boolean;
  /** How far doors are open, by `building/level/opening`. */
  doors(): ReadonlyMap<string, number>;
}

/** The outside door that's most likely the front one, and the way out through it. */
export function frontDoor(level: Level): { at: P2; out: P2 } | undefined {
  const all = Object.values(level.openings).flatMap((o) => {
    const [w, out] = [openingAxes(level, o), outward(level, o)];
    if (isWindow(o.type) || !w || !out || o.sill > 0) return [];
    const rank = (o.type === "garage" ? 4 : o.type === "slidingGlass" ? 2 : 0) + (out[1] + 1);
    return [{ at: onWall(w, o.at, (w.left + w.right) / 2), out, rank }];
  });
  return all.sort((a, b) => a.rank - b.rank)[0];
}

export function createWalker(session: Session): Walker {
  const [at, setAt] = createSignal<Standing | undefined>(undefined, { ownedWrite: true });
  let now: Standing | undefined;
  let spot: Spot | undefined;
  /** What the spot's grid was made for. */
  let of: Variant | undefined;
  let route: { route: Route; done: number; turning: boolean } | undefined;
  const keys = new Set<WalkKey>();
  let doors: ReadonlyMap<string, number> = new Map();
  let changed = false;

  const { place, ui } = session;
  /** The grid of the design as it is; after an edit one stands as near as one can. */
  const grid = () => {
    const { variant } = place();
    const g = walkGrid(variant);
    if (of !== variant) {
      of = variant;
      route = undefined;
      if (now) spot = spotNear(g, [now.x, now.y], now.z - EYE, 240);
    }
    return g;
  };
  const sheet = () => (spot ? grid().sheets[spot.sheet] : undefined);
  const floor = () => {
    const s = sheet();
    return s && spot ? heightAt(s, [spot.x, spot.y]) : Number.NaN;
  };

  /** Takes on a spot, and tells which level that is. */
  const settle = (next: Spot, more: Partial<Standing> = {}) => {
    spot = next;
    const s = grid().sheets[next.sheet] as Sheet;
    const { building: _, level: __, ...rest } = now as Standing;
    let level = s.level;
    // Halfway up the stairs is the next level.
    const b = s.building ? place().variant.buildings[s.building] : undefined;
    if (s.kind === "stair" && b && s.level) {
      const floors = floorHeights(b);
      const up = b.levelOrder[b.levelOrder.indexOf(s.level) + 1];
      const z = heightAt(s, [next.x, next.y]) - s.place.floorZ;
      if (
        up &&
        z - (floors.get(s.level) ?? 0) > ((floors.get(up) ?? 0) - (floors.get(s.level) ?? 0)) / 2
      )
        level = up;
    }
    now = {
      ...rest,
      x: next.x,
      y: next.y,
      ...(s.building && level ? { building: s.building, level } : {}),
      ...more,
    };
    changed = true;
  };
  const publish = () => {
    const before = at();
    setAt(() => now);
    if (now?.building && (now.building !== before?.building || now.level !== before?.level))
      ui.choose(now.building, now.level);
  };
  const begin = (s: Spot, yaw: number, pitch = 0) => {
    now = { x: s.x, y: s.y, z: 0, yaw, pitch };
    settle(s);
    now.z = (Number.isNaN(floor()) ? 0 : floor()) + EYE;
    route = undefined;
    publish();
  };

  /** Just inside the front door, or in the middle of the largest room. */
  const entrance = (): { p: P2; z: number; yaw: number } | undefined => {
    const now = place();
    const {
      building: b,
      buildingId,
      level,
      levelId,
    } = now.building ? now : placeIn(session.store.current(), now.variantId, {});
    if (!b || !level || !buildingId || !levelId) return undefined;
    const z = b.place.floorZ + (floorHeights(b).get(levelId) ?? 0);
    const turn = (b.place.angle * Math.PI) / 180;
    if (levelId === b.firstFloor) {
      const door = frontDoor(level);
      if (door) {
        const { at, out } = door;
        const p = toSite(b.place, [at[0] - out[0] * 54, at[1] - out[1] * 54]);
        return { p, z, yaw: Math.atan2(-out[1], -out[0]) + turn };
      }
    }
    const largest = [...roomAreas(level).values()].sort((a, c) => c.area - a.area)[0];
    if (!largest) return undefined;
    const middle = (k: 0 | 1) => {
      const v = largest.polygon.map((p) => p[k]);
      return (Math.min(...v) + Math.max(...v)) / 2;
    };
    return { p: toSite(b.place, [middle(0), middle(1)]), z, yaw: turn + Math.PI / 2 };
  };

  const goTo = (p: P2, z: number): boolean => {
    const g = grid();
    if (!spot) return false;
    const goal = spotNear(g, p, z);
    const found = goal && findRoute(g, spot, goal);
    if (!found) return false;
    route = { route: found, done: 0, turning: true };
    return true;
  };

  /** Moves along the route, and says which way it goes on. */
  const follow = (inches: number): number | undefined => {
    if (!route) return undefined;
    const { points } = route.route;
    route.done += inches;
    const pointAt = (d: number): Spot => {
      let left = d;
      for (let i = 0; i + 1 < points.length; i++) {
        const [a, b] = [points[i] as Spot, points[i + 1] as Spot];
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        if (left <= l && l > 0) {
          const k = left / l;
          return { sheet: a.sheet, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
        }
        left -= l;
      }
      return points.at(-1) as Spot;
    };
    const total = points.reduce((sum, p, i) => {
      const q = points[i + 1];
      return q ? sum + Math.hypot(q.x - p.x, q.y - p.y) : sum;
    }, 0);
    const here = pointAt(route.done);
    const ahead = pointAt(route.done + 40);
    settle(here);
    if (route.done >= total) {
      route = undefined;
      return undefined;
    }
    const [dx, dy] = [ahead.x - here.x, ahead.y - here.y];
    return route.turning && Math.hypot(dx, dy) > 6 ? Math.atan2(dy, dx) : undefined;
  };

  const swing = (ms: number) => {
    const { variant } = place();
    const next = new Map<string, number>();
    let moved = false;
    for (const s of grid().sheets) {
      if (s.kind !== "level" || !s.building || !s.level || !now) continue;
      const b = variant.buildings[s.building];
      const z = b ? b.place.floorZ + (floorHeights(b).get(s.level) ?? 0) : 0;
      const near = Math.abs(now.z - EYE - z) < 40;
      const [x, y] = fromSite(s.place, [now.x, now.y]);
      for (const d of s.doors) {
        if (d.type === "cased") continue;
        const key = `${s.building}/${s.level}/${d.id}`;
        const old = doors.get(key) ?? 0;
        const mid = [0, 1].map(
          (k) => d.outline.reduce((sum, p) => sum + (p[k] as number), 0) / d.outline.length,
        ) as [number, number];
        const wide = Math.hypot(
          (d.outline[1]?.[0] ?? 0) - (d.outline[0]?.[0] ?? 0),
          (d.outline[1]?.[1] ?? 0) - (d.outline[0]?.[1] ?? 0),
        );
        // To a wide door's nearest part.
        const far = Math.max(0, Math.hypot(x - mid[0], y - mid[1]) - Math.max(0, wide - 36) / 2);
        const open = near && far < (old ? DOOR_FAR : DOOR_NEAR) + (d.type === "garage" ? 48 : 0);
        const v = Math.min(1, Math.max(0, old + ((open ? 1 : -1) * ms) / DOOR_MS));
        if (v !== old) moved = true;
        if (v > 0) next.set(key, v);
      }
    }
    if (moved || next.size !== doors.size) {
      doors = next;
      return true;
    }
    return false;
  };

  const self: Walker = {
    at,
    doors: () => doors,
    start() {
      if (now) return true;
      const e = entrance();
      const s = e && spotNear(grid(), e.p, e.z, 160);
      if (!e || !s) return false;
      begin(s, e.yaw);
      return true;
    },
    stop() {
      now = spot = route = undefined;
      keys.clear();
      doors = new Map();
      setAt(() => undefined);
    },
    look(dx, dy) {
      if (!now) return;
      if (route) route.turning = false;
      now = {
        ...now,
        yaw: now.yaw + dx * LOOK_PER_PX,
        pitch: Math.min(STEEPEST, Math.max(-STEEPEST, now.pitch + dy * LOOK_PER_PX)),
      };
      changed = true;
    },
    goTo,
    goThrough(building, level, door) {
      const b = place().variant.buildings[building];
      const l = b?.levels[level];
      const o = l?.openings[door];
      const w = o && openingAxes(l, o);
      if (!b || !now || !w) return false;
      const z = b.place.floorZ + (floorHeights(b).get(level) ?? 0);
      const g = grid();
      const n = g.sheets.findIndex(
        (s) => s.kind === "level" && s.building === building && s.level === level,
      );
      const own = g.sheets[n];
      if (!own || !spot) return false;
      const site = (across: number) => toSite(b.place, onWall(w, o.at, across));
      const middle = (w.left + w.right) / 2;
      const [here, left] = [site(middle), site(middle + 1)];
      const u: P2 = [left[0] - here[0], left[1] - here[1]];
      const from = now;
      const thick = (w.left - w.right) / 2;
      const sides = [1, -1].map((k) => {
        const way: P2 = [u[0] * k, u[1] * k];
        const face: P2 = [here[0] + way[0] * thick, here[1] + way[1] * thick];
        const mine = (from.x - here[0]) * way[0] + (from.y - here[1]) * way[1] > 0;
        return { mine, p: standBeyond(own, face, way, 32) };
      });
      const beyond = sides.find((s) => !s.mine)?.p;
      const near = sides.find((s) => s.mine)?.p;
      const goal = beyond && { sheet: n, x: beyond[0], y: beyond[1] };
      const found = goal && findRoute(g, spot, goal);
      // Only through this door: another way round isn't what was asked for.
      if (found && (found.doors.some((d) => d.id === door && d.level === level) || !near)) {
        route = { route: found, done: 0, turning: true };
        return true;
      }
      if (near) goTo(near, z);
      return false;
    },
    jump(building, level, p) {
      const b = place().variant.buildings[building];
      if (!b) return false;
      const z = b.place.floorZ + (floorHeights(b).get(level) ?? 0);
      const s = spotNear(grid(), toSite(b.place, p), z);
      if (!s) return false;
      begin(s, now?.yaw ?? Math.PI / 2, 0);
      return true;
    },
    stand({ x, y, z, yaw, pitch }) {
      const s = spotNear(grid(), [x, y], z - EYE, 160);
      if (!s) return false;
      begin(s, yaw, pitch);
      return true;
    },
    step(inches) {
      if (!now || !spot) return;
      route = undefined;
      const g = grid();
      const n = Math.ceil(Math.abs(inches) / 2);
      for (let i = 0; i < n && spot; i++)
        settle(walk(g, spot, (Math.cos(now.yaw) * inches) / n, (Math.sin(now.yaw) * inches) / n));
    },
    press(key, down) {
      if (down) keys.add(key);
      else keys.delete(key);
      if (down && key !== "fast") route = undefined;
    },
    releaseKeys: () => keys.clear(),
    tick(ms) {
      if (!now) return false;
      grid();
      const s = Math.min(ms, 100) / 1000;
      const on = (k: WalkKey) => (keys.has(k) ? 1 : 0);
      const turn = on("turnLeft") - on("turnRight");
      if (turn) {
        now = { ...now, yaw: now.yaw + turn * TURN * s };
        changed = true;
      }
      const [ahead, side] = [on("ahead") - on("back"), on("left") - on("right")];
      if ((ahead || side) && spot) {
        const l = ((keys.has("fast") ? FAST : PACE) * s) / Math.hypot(ahead, side);
        const [c, n] = [Math.cos(now.yaw), Math.sin(now.yaw)];
        const [dx, dy] = [(c * ahead - n * side) * l, (n * ahead + c * side) * l];
        const g = grid();
        // In short steps, so as not to pass through anything.
        const parts = Math.ceil(l / 3);
        for (let i = 0; i < parts; i++) settle(walk(g, spot, dx / parts, dy / parts));
      } else if (route) {
        // A long way doesn't take long.
        const way = follow(Math.max(110, route.route.length / 5) * s);
        if (way !== undefined) {
          const by = Math.atan2(Math.sin(way - now.yaw), Math.cos(way - now.yaw));
          const k = 1 - Math.exp(-4.5 * s);
          now = { ...now, yaw: now.yaw + by * k, pitch: now.pitch * (1 - k) };
        }
      }
      // The eyes don't jump at a step.
      const z = floor() + EYE;
      if (!Number.isNaN(z) && Math.abs(z - now.z) > 0.02) {
        now = { ...now, z: now.z + (z - now.z) * (1 - Math.exp(-11 * s)) };
        changed = true;
      }
      const swung = swing(ms);
      if (changed) publish();
      const any = changed || swung;
      changed = false;
      return any;
    },
  };
  return self;
}
