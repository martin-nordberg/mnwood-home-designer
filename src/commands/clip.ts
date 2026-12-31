/**
 * Copying (design §6.4) [FILE-05, FILE-10]. Copied items travel as JSON with their places in the
 * building's inches, so the same path works on a level, between variants and between windows.
 * Every paste makes new, independent items.
 */

import { original } from "immer";
import * as v from "valibot";
import { mirroredRun } from "../derive/cabinetRuns.ts";
import { itemCorners } from "../derive/items.ts";
import { inArea, levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { onWall, openingAxes, toWall, wallAxes } from "../derive/openings.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { item, note, num, opening, paintColor, room, wall } from "../model/schema.ts";
import type {
  DimId,
  Finish,
  Item,
  ItemId,
  Level,
  ManualDim,
  Note,
  NoteId,
  Opening,
  OpeningId,
  PaintColor,
  Room,
  RoomId,
  Wall,
  WallId,
} from "../model/types.ts";
import { defineCommand } from "./command.ts";
import { dropColors } from "./finishes.ts";
import { freeRoomName } from "./rooms.ts";
import { type At, addLine, levelIn, NO_LEVEL, plain, settle } from "./walls.ts";

const point = v.tuple([num, num]);
const { a: _a, b: _b, ...wallFields } = wall.entries;

const clipSchema = v.object({
  "mnhd-clipboard": v.literal(1),
  walls: v.array(v.object({ ...wallFields, a: point, b: point })),
  /** `at` is where its middle is, and `u` the way its wall goes. */
  openings: v.array(v.object({ item: opening, at: point, u: point })),
  /** With the room each came from, for the paint on its walls. */
  rooms: v.array(v.object({ ...room.entries, from: v.optional(v.string()) })),
  colors: v.optional(v.array(paintColor), []),
  notes: v.array(note),
  items: v.optional(v.array(item), []),
  dims: v.array(v.object({ a: point, b: point, off: num })),
});

export interface Clip {
  "mnhd-clipboard": 1;
  walls: (Omit<Wall, "a" | "b"> & { a: P2; b: P2 })[];
  openings: { item: Opening; at: P2; u: P2 }[];
  rooms: (Room & { from?: RoomId | undefined })[];
  colors: PaintColor[];
  notes: Note[];
  items: Item[];
  dims: { a: P2; b: P2; off: number }[];
}

export interface Copied {
  rooms?: readonly RoomId[];
  walls?: readonly WallId[];
  openings?: readonly OpeningId[];
  notes?: readonly NoteId[];
  items?: readonly ItemId[];
  dims?: readonly DimId[];
}

/** What's on the clipboard, if it's ours. It may come from anywhere, so all of it is checked. */
export function parseClip(text: string): Clip | undefined {
  if (!text.includes("mnhd-clipboard")) return undefined;
  try {
    const r = v.safeParse(clipSchema, JSON.parse(text));
    return r.success ? (r.output as Clip) : undefined;
  } catch {
    return undefined;
  }
}

type Own = Record<string, Finish>;
/** The finishes of a wall's sides, or of what's in it, when left and right change over. */
const overturned = (f: Own): Own =>
  Object.fromEntries(
    Object.entries(f).map(([k, v]) => [
      k.replace(/\b(left|right)\b/, (s) => other[s as "left" | "right"]),
      v,
    ]),
  );
const turnedOver = <T extends { finishes?: Own | undefined }>(x: T, turn: boolean): T =>
  turn && x.finishes ? { ...x, finishes: overturned(x.finishes) } : x;

export function copyItems(
  level: Level,
  ids: Copied,
  colors: Record<string, PaintColor> = {},
): Clip | undefined {
  const graph = levelGraph(level);
  const areas = roomAreas(level);
  /** The stretch of each wall that comes along. A room brings only what's beside it. */
  const parts = new Map<WallId, [number, number]>();
  for (const id of ids.rooms ?? [])
    for (const { segment } of areas.get(id)?.sides ?? []) {
      const s = graph.segments[segment];
      if (!s) continue;
      const [from, to] = parts.get(s.wall) ?? [s.start, s.end];
      parts.set(s.wall, [Math.min(from, s.start), Math.max(to, s.end)]);
    }
  for (const id of ids.walls ?? []) {
    const w = level.walls[id];
    const axes = w && wallAxes(level, w);
    if (axes) parts.set(id, [0, axes.length]);
  }
  const clip: Clip = {
    "mnhd-clipboard": 1,
    walls: [],
    openings: [],
    rooms: [],
    colors: [],
    notes: [],
    items: [],
    dims: [],
  };
  for (const [id, [from, to]] of parts) {
    const { a: _a, b: _b, ...rest } = level.walls[id] as Wall;
    const axes = wallAxes(level, level.walls[id] as Wall);
    if (axes) clip.walls.push({ ...rest, a: onWall(axes, from, 0), b: onWall(axes, to, 0) });
  }
  const chosen = new Set(ids.openings);
  for (const [id, o] of Object.entries(level.openings)) {
    const part = parts.get(o.host.wall);
    const inside =
      part && o.at - o.width / 2 > part[0] - 0.01 && o.at + o.width / 2 < part[1] + 0.01;
    const axes = openingAxes(level, o);
    if ((chosen.has(id) || inside) && axes)
      clip.openings.push({ item: o, at: onWall(axes, o.at, 0), u: axes.u });
  }
  for (const id of ids.rooms ?? [])
    if (level.rooms[id]) clip.rooms.push({ ...level.rooms[id], from: id });
  for (const id of ids.notes ?? []) if (level.notes[id]) clip.notes.push(level.notes[id]);
  for (const id of ids.items ?? []) if (level.items[id]) clip.items.push(level.items[id]);
  for (const id of ids.dims ?? []) {
    const d = level.dims.manual[id];
    if (d) clip.dims.push({ a: [d.a.x, d.a.y], b: [d.b.x, d.b.y], off: d.off });
  }
  // What stands in a copied room comes along.
  for (const id of ids.rooms ?? []) {
    const area = areas.get(id);
    if (!area) continue;
    for (const [n, x] of Object.entries(level.notes))
      if (!ids.notes?.includes(n) && inArea([x.x, x.y], area)) clip.notes.push(x);
    for (const [n, x] of Object.entries(level.items))
      if (!ids.items?.includes(n) && inArea([x.x, x.y], area)) clip.items.push(x);
  }
  const runs = clip.items.flatMap((i) => (i.type === "cabinets" ? [i] : []));
  const painted = [...clip.walls, ...clip.openings.map((o) => o.item), ...clip.rooms, ...runs];
  const used = painted.flatMap((x) => Object.values(x.finishes ?? {}));
  clip.colors = Object.values(colors).filter((c) =>
    used.some((f) => f.kind === "paint" && f.color === c.id),
  );
  const { walls, openings, notes, dims, items } = clip;
  const count = walls.length + openings.length + notes.length + dims.length + items.length;
  return count ? clip : undefined;
}

/** The corners of the space it takes. */
export function clipBounds(c: Clip): { min: P2; max: P2 } {
  const all: P2[] = [
    ...c.walls.flatMap((w) => [w.a, w.b]),
    ...c.openings.map((o) => o.at),
    ...c.notes.map((n): P2 => [n.x, n.y]),
    ...c.items.flatMap(itemCorners),
    ...c.dims.flatMap((d) => [d.a, d.b]),
  ];
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  return { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] };
}

export interface Placing {
  dx: number;
  dy: number;
  /** Left and right changed over. */
  mirror?: boolean;
  /** Quarter turns, counter-clockwise. They come after the mirror. */
  turns?: number;
}

const other = { left: "right", right: "left", center: "center" } as const;

/** The same items elsewhere: mirrored and turned about their middle, then moved. */
export function placeClip(c: Clip, { dx, dy, mirror = false, turns = 0 }: Placing): Clip {
  const { min, max } = clipBounds(c);
  const [cx, cy] = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2];
  const spin = (x: number, y: number): P2 => {
    let p: P2 = [mirror ? -x : x, y];
    for (let i = 0; i < ((turns % 4) + 4) % 4; i++) p = [-p[1], p[0]];
    return p;
  };
  const go = (p: P2): P2 => {
    const [x, y] = spin(p[0] - cx, p[1] - cy);
    return [cx + x + dx, cy + y + dy];
  };
  const at = <T extends { x: number; y: number }>(q: T): T => {
    const [x, y] = go([q.x, q.y]);
    return { ...q, x, y };
  };
  return {
    "mnhd-clipboard": 1,
    colors: c.colors,
    walls: c.walls.map((w) => ({
      ...turnedOver(w, mirror),
      a: go(w.a),
      b: go(w.b),
      line: mirror ? other[w.line] : w.line,
    })),
    openings: c.openings.map((o) => ({
      item: mirror ? { ...turnedOver(o.item, true), swing: other[o.item.swing] } : o.item,
      at: go(o.at),
      u: spin(...o.u),
    })),
    rooms: c.rooms.map((r) => ({ ...r, seed: at(r.seed) })),
    notes: c.notes.map(at),
    items: c.items.map((i) => ({
      ...at(mirror && i.type === "cabinets" ? mirroredRun(i) : i),
      angle: ((((mirror ? -i.angle : i.angle) + turns * 90) % 360) + 360) % 360,
    })),
    dims: c.dims.map((d) => ({ a: go(d.a), b: go(d.b), off: mirror ? -d.off : d.off })),
  };
}

export const pasteClip = defineCommand<At & { clip: Clip; label?: string }>({
  id: "clip.paste",
  label: (a) => a.label ?? "Paste",
  apply(draft, { clip, ...a }, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    const was = original(level) as Level;
    for (const w of clip.walls) addLine(level, w, ctx);
    for (const n of clip.notes) level.notes[ctx.newId()] = { ...n };
    for (const i of clip.items) level.items[ctx.newId()] = { ...i };
    for (const d of clip.dims) {
      const dim: ManualDim = {
        a: { x: d.a[0], y: d.a[1] },
        b: { x: d.b[0], y: d.b[1] },
        off: d.off,
      };
      level.dims.manual[ctx.newId()] = dim;
    }
    if (clip.walls.length) settle(level, was, ctx);
    let homeless = 0;
    for (const { item, at, u } of clip.openings) {
      const host = Object.entries(level.walls).find(([, w]) => {
        const axes = w.kind === "divider" ? undefined : wallAxes(level, w);
        if (!axes) return false;
        const [along, left] = toWall(axes, at);
        const parallel = Math.abs(axes.u[0] * u[1] - axes.u[1] * u[0]) < 0.01;
        return parallel && Math.abs(left) < 0.1 && along > 0 && along < axes.length;
      });
      const axes = host && wallAxes(level, host[1]);
      if (!host || !axes) {
        homeless++;
        continue;
      }
      const [along] = toWall(axes, at);
      // One that's there already stays.
      const taken = Object.values(level.openings).some(
        (o) => o.host.wall === host[0] && Math.abs(o.at - along) < (o.width + item.width) / 2,
      );
      if (taken) continue;
      const turned = axes.u[0] * u[0] + axes.u[1] * u[1] < 0;
      level.openings[ctx.newId()] = {
        ...turnedOver(item, turned),
        host: { wall: host[0] },
        at: along,
        hinge: turned ? (item.hinge === "start" ? "end" : "start") : item.hinge,
        swing: turned ? other[item.swing] : item.swing,
      };
    }
    const alone = clip.openings.length && !clip.walls.length;
    if (alone && homeless) return { error: "Doors and windows need a wall to go into." };
    // Rooms the paste made get the settings of the ones copied.
    const areas = roomAreas(plain(level) as Level);
    const became = new Map<RoomId, RoomId>();
    for (const r of clip.rooms) {
      const hit = [...areas].find(([, area]) => inArea([r.seed.x, r.seed.y], area))?.[0];
      const now = hit === undefined ? undefined : level.rooms[hit];
      if (!now || hit === undefined || was.rooms[hit]) continue;
      const { seed: _, from, ...settings } = r;
      if (from) became.set(from, hit);
      Object.assign(now, settings, { name: freeRoomName(level, r.name || "Room", hit) });
    }
    for (const c of clip.colors) draft.colors[c.id] ??= { ...c };
    // And its walls their paint, on the sides that face the same rooms.
    for (const w of clip.walls) {
      if (!w.finishes && !w.treatments) continue;
      const middle: P2 = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
      for (const [id, now] of Object.entries(level.walls)) {
        const axes = was.walls[id] ? undefined : wallAxes(level, now);
        if (!axes) continue;
        const [along, left] = toWall(axes, middle);
        if (Math.abs(left) > 0.1 || along < 0 || along > axes.length) continue;
        const u = [w.b[0] - w.a[0], w.b[1] - w.a[1]] as const;
        const back = axes.u[0] * u[0] + axes.u[1] * u[1];
        if (Math.abs(axes.u[0] * u[1] - axes.u[1] * u[0]) > 0.01) continue;
        const kept = Object.entries(turnedOver(w, back < 0).finishes ?? {}).flatMap(([k, f]) => {
          const [side, room] = k.split("/");
          const to = room && became.get(room);
          return room && !to ? [] : [[to ? `${side}/${to}` : k, { ...f }] as const];
        });
        for (const [room, t] of Object.entries(w.treatments ?? {})) {
          const to = became.get(room);
          if (to) now.treatments = { ...now.treatments, [to]: { ...t } };
        }
        if (kept.length) now.finishes = { ...now.finishes, ...Object.fromEntries(kept) };
      }
    }
    dropColors(draft);
  },
});

/** Walls that no other room touches: what goes when a room is deleted. */
export function ownWalls(level: Level, id: RoomId): WallId[] {
  const graph = levelGraph(level);
  const area = roomAreas(level).get(id);
  if (!area) return [];
  const mine = graph.rooms.indexOf(area);
  const around = new Set(area.sides.map((s) => graph.segments[s.segment]?.wall));
  for (const s of graph.segments)
    if ([s.leftRoom, s.rightRoom].some((r) => r >= 0 && r !== mine)) around.delete(s.wall);
  return [...around].filter((w) => w !== undefined);
}
