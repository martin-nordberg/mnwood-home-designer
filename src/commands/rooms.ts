/** Rooms keep their names and settings while walls change (design §7.2) [WALL-05, WALL-13]. */

import { inArea, levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { type P2, polygonArea, type RoomArea } from "../derive/wallGraph.ts";
import type { Level, Room, RoomId, RoomUse } from "../model/types.ts";
import { edgeDistance } from "../plan/pick.ts";
import type { CommandCtx } from "./command.ts";

/** Smaller areas than this (square inches) are gaps between walls, not rooms. */
const LEAST = 144;
/** Points across an area, each way, to compare areas by. */
const GRID = 24;

function* samples(a: RoomArea): Generator<P2> {
  const [xs, ys] = [a.polygon.map((p) => p[0]), a.polygon.map((p) => p[1])];
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  for (let i = 0; i < GRID; i++)
    for (let j = 0; j < GRID; j++) {
      const p: P2 = [x0 + ((i + 0.5) / GRID) * w, y0 + ((j + 0.5) / GRID) * h];
      if (inArea(p, a)) yield p;
    }
}

const clearance = (p: P2, a: RoomArea) =>
  Math.min(edgeDistance(p, a.polygon), ...a.holes.map((h) => edgeDistance(p, h)));

/** The middle of an area, or its roomiest place if the middle is tight or outside it. */
export function middleOf(a: RoomArea): P2 {
  let [cx, cy] = [0, 0];
  const p = a.polygon;
  for (let i = 0; i < p.length; i++) {
    const [u, v] = [p[i] as P2, p[(i + 1) % p.length] as P2];
    const k = u[0] * v[1] - v[0] * u[1];
    cx += (u[0] + v[0]) * k;
    cy += (u[1] + v[1]) * k;
  }
  const area = 6 * polygonArea(p);
  const center: P2 = [cx / area, cy / area];
  const inside = inArea(center, a) ? clearance(center, a) : 0;
  let best = center;
  let most = inside / 0.7; // the middle looks best, unless there's much more room elsewhere
  for (const s of samples(a)) {
    const c = clearance(s, a);
    if (c > most) {
      most = c;
      best = s;
    }
  }
  return best;
}

const samePolygon = (a: RoomArea, b: RoomArea) => {
  const same = (p: readonly P2[], q: readonly P2[]) =>
    p.length === q.length &&
    p.every((x, i) => Math.abs(x[0] - (q[i] as P2)[0]) + Math.abs(x[1] - (q[i] as P2)[1]) < 1e-6);
  return (
    same(a.polygon, b.polygon) &&
    a.holes.length === b.holes.length &&
    a.holes.every((h, i) => same(h, b.holes[i] as P2[]))
  );
};

export function newRoom(seed: P2, name: string, use: RoomUse = "other"): Room {
  return {
    seed: { x: seed[0], y: seed[1] },
    name,
    use,
    ceilingShape: "flat",
    floorOffset: 0,
    openToBelow: false,
  };
}

/** "Room", "Room 2" and so on. Its own name, `except`, is free. */
export function freeRoomName(level: Level, base = "Room", except?: RoomId): string {
  const taken = new Set(
    Object.entries(level.rooms).flatMap(([id, r]) => (id === except ? [] : [r.name])),
  );
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/**
 * Gives each area its room record again. `next` is the changed level, without its new rooms;
 * `write` receives them. The room and the area that overlap most belong together. What's left
 * of a split room gets a new name and the same settings.
 */
export function matchRooms(before: Level, next: Level, ctx: CommandCtx): Record<RoomId, Room> {
  const old = [...roomAreas(before)].map(([id, area]) => ({ id, area }));
  const areas = levelGraph(next).rooms.filter((a) => a.area >= LEAST);
  const out: Record<RoomId, Room> = {};
  const done = new Set<RoomId>();
  const open: RoomArea[] = [];
  for (const a of areas) {
    const hit = old.find((o) => !done.has(o.id) && samePolygon(o.area, a));
    const room = hit && before.rooms[hit.id];
    if (!hit || !room) {
      open.push(a);
      continue;
    }
    done.add(hit.id);
    out[hit.id] = room;
  }
  const left = old.filter((o) => !done.has(o.id));
  // How much of each changed area was each of the old rooms.
  const shares = open.map((a) => {
    const share = new Map<RoomId, number>();
    let all = 0;
    for (const p of samples(a)) {
      all++;
      const o = left.find((x) => inArea(p, x.area));
      if (o) share.set(o.id, (share.get(o.id) ?? 0) + 1);
    }
    const whole = a.area;
    for (const [id, n] of share) share.set(id, (n / all) * whole);
    return share;
  });
  const most = <K>(list: Iterable<[K, number]>) =>
    [...list].reduce<[K, number] | undefined>(
      (m, x) => (m && m[1] >= x[1] ? m : x),
      undefined,
    )?.[0];
  const homeOf = new Map(
    left.map((o) => [o.id, most(shares.map((s, i): [number, number] => [i, s.get(o.id) ?? 0]))]),
  );
  const names: Level = { ...next, rooms: { ...out } };
  const fresh: { area: RoomArea; source?: Room }[] = [];
  open.forEach((area, i) => {
    const source = most(shares[i] ?? []);
    const room = source === undefined ? undefined : before.rooms[source];
    if (room && source !== undefined && homeOf.get(source) === i) {
      const [x, y] = middleOf(area);
      out[source] = { ...room, seed: { x, y } };
      names.rooms[source] = room;
    } else fresh.push({ area, source: room });
  });
  for (const { area, source } of fresh) {
    const id = ctx.newId();
    const room = newRoom(middleOf(area), freeRoomName(names));
    out[id] = source
      ? { ...source, seed: room.seed, name: room.name, use: "other", openToBelow: false }
      : room;
    names.rooms[id] = out[id];
  }
  return out;
}
