/**
 * The rooms of a building as bubbles, in rows by how deep they lie from the front door, with
 * lines for the doors, openings and stairs between them (design §11) [FLOW-05].
 */

import type { BuildingId, LevelId, Room, RoomId, Variant } from "../model/types.ts";
import { roomAreas } from "./levelGraph.ts";
import { frontDoor } from "./privacy.ts";
import { OUTSIDE, type RoomKey, roomGraph, roomKey, type Way } from "./roomGraph.ts";
import { allRooms } from "./suites.ts";

export interface Bubble {
  key: RoomKey;
  level: LevelId;
  id: RoomId;
  room: Room;
  /** Rooms to go through from the outdoors: 1 is where the front door leads. Undefined: no way. */
  depth?: number;
  x: number;
  y: number;
  r: number;
}
export interface BubbleGraph {
  bubbles: Bubble[];
  links: { a: Bubble; b: Bubble; through: Way["through"]; n: number }[];
  /** The rows from the top, with what they're called. */
  rows: { y: number; name: string }[];
  width: number;
  height: number;
}

const ROW = 132;
const GAP = 22;
const SIDE = 120;

export function bubbleGraph(v: Variant, building: BuildingId): BubbleGraph {
  const rooms = allRooms(v).filter((r) => r.building === building);
  const mine = new Set(rooms.map((r) => r.key));
  const graph = roomGraph(v);
  const links = new Map<string, { a: RoomKey; b: RoomKey; through: Way["through"]; n: number }>();
  for (const w of graph.ways) {
    if (!mine.has(w.a) || !mine.has(w.b)) continue;
    const key = [w.a, w.b].sort().join("|");
    const old = links.get(key);
    if (old) old.n++;
    else links.set(key, { a: w.a, b: w.b, through: w.through, n: 1 });
  }
  const beside = new Map<RoomKey, RoomKey[]>();
  for (const { a, b } of links.values()) {
    beside.set(a, [...(beside.get(a) ?? []), b]);
    beside.set(b, [...(beside.get(b) ?? []), a]);
  }
  // Any outside door will do for a building without a front one.
  const door = frontDoor(v);
  const front = door?.building === building ? door : undefined;
  const outer = graph.ways.filter(
    (w) =>
      (w.a === OUTSIDE || w.b === OUTSIDE) &&
      mine.has(w.a === OUTSIDE ? w.b : w.a) &&
      (!front || (w.id === front.id && (w.a + w.b).includes(roomKey(building, front.level, "")))),
  );
  const depth = new Map<RoomKey, number>();
  let ring = [...new Set(outer.map((w) => (w.a === OUTSIDE ? w.b : w.a)))];
  for (let d = 1; ring.length; d++) {
    for (const k of ring) depth.set(k, d);
    ring = [...new Set(ring.flatMap((k) => beside.get(k) ?? []))].filter((k) => !depth.has(k));
  }
  const deepest = Math.max(0, ...depth.values());
  const made = new Map<RoomKey, Bubble>();
  const rows: Bubble[][] = Array.from({ length: deepest + 1 }, () => []);
  for (const { key, level, id, room, b } of rooms) {
    const l = b.levels[level];
    const feet = (l ? (roomAreas(l).get(id)?.area ?? 0) : 0) / 144;
    const d = depth.get(key);
    const bubble: Bubble = {
      key,
      level,
      id,
      room,
      ...(d === undefined ? {} : { depth: d }),
      x: 0,
      y: 0,
      r: Math.min(56, Math.max(24, 3.1 * Math.sqrt(feet))),
    };
    made.set(key, bubble);
    // Those that can't be reached come last.
    rows[d === undefined ? deepest : d - 1]?.push(bubble);
  }
  const shown = rows.filter((r) => r.length);
  const near = (b: Bubble) =>
    (beside.get(b.key) ?? []).flatMap((k) => {
      const o = made.get(k);
      return o ? [o.x] : [];
    });
  /** Side by side around the middle, in the order they're in. */
  const spread = (row: Bubble[]) => {
    const wide = row.reduce((sum, b) => sum + 2 * b.r, 0) + GAP * (row.length - 1);
    let x = -wide / 2;
    for (const b of row) {
      b.x = x + b.r;
      x += 2 * b.r + GAP;
    }
  };
  for (const row of shown) spread(row);
  const mean = (of: number[], usual: number) =>
    of.length ? of.reduce((a, b) => a + b, 0) / of.length : usual;
  // Each over those it's joined to, so that few lines cross.
  for (let pass = 0; pass < 12; pass++)
    for (const row of pass % 2 ? shown.toReversed() : shown) {
      const want = new Map(row.map((b) => [b, mean(near(b), b.x)]));
      row.sort((p, q) => (want.get(p) as number) - (want.get(q) as number));
      spread(row);
    }
  // Then nearer to them, as far as the others leave room.
  for (let pass = 0; pass < 30; pass++)
    for (const row of shown) {
      for (const b of row) b.x += (mean(near(b), b.x) - b.x) * 0.4;
      const before = mean(
        row.map((b) => b.x),
        0,
      );
      row.forEach((b, i) => {
        const p = row[i - 1];
        if (p) b.x = Math.max(b.x, p.x + p.r + GAP + b.r);
      });
      // Pushed to the right, the row goes back as a whole.
      const by =
        mean(
          row.map((b) => b.x),
          0,
        ) - before;
      for (const b of row) b.x -= by;
    }
  const all = [...made.values()];
  const left = Math.min(0, ...all.map((b) => b.x - b.r)) - SIDE;
  shown.forEach((row, i) => {
    for (const b of row) {
      b.x -= left;
      b.y = 70 + i * ROW;
    }
  });
  const name = (row: Bubble[]) => {
    const d = row[0]?.depth;
    if (d === undefined) return "No way in";
    return d === 1
      ? front
        ? "Front door"
        : "Outside doors"
      : `${d - 1} ${d === 2 ? "door" : "doors"} in`;
  };
  return {
    bubbles: all,
    links: [...links.values()].flatMap((l) => {
      const [a, b] = [made.get(l.a), made.get(l.b)];
      return a && b ? [{ ...l, a, b }] : [];
    }),
    rows: shown.map((row, i) => ({ y: 70 + i * ROW, name: name(row) })),
    width: Math.max(SIDE, ...all.map((b) => b.x + b.r)) + 20,
    height: 70 + Math.max(0, shown.length - 1) * ROW + 74,
  };
}
