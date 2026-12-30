import { describe, expect, test } from "bun:test";
import { addLevel } from "../../src/commands/levels.ts";
import { moveWall, resizeRoom } from "../../src/commands/moveWall.ts";
import { levelGraph } from "../../src/derive/levelGraph.ts";
import { matchingWalls } from "../../src/derive/matching.ts";
import type { Building, Level, Variant, WallId } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

/** Two stories, 40 × 28 ft. */
function twoStories() {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [40, 28]);
  const { store, place, ui } = d.session;
  const building = place().buildingId as string;
  const b = () =>
    (store.current().variants[store.currentVariant()] as Variant).buildings[building] as Building;
  const first = b().firstFloor;
  store.dispatch(addLevel, { building, id: "up", name: "Second", at: "top", walls: true });
  const level = (id: string) => b().levels[id] as Level;
  /** The wall with both ends at this x, or this y, in feet. */
  const wallAt = (id: string, axis: "x" | "y", v: number) =>
    Object.entries(level(id).walls).find(([, w]) =>
      [w.a, w.b].every((n) => Math.abs((level(id).nodes[n]?.[axis] ?? 1e9) - v * 12) < 0.01),
    )?.[0] as WallId;
  const width = (id: string) => {
    const xs = levelGraph(level(id))
      .outlines.flat()
      .map((p) => p[0] / 12);
    return Math.max(...xs) - Math.min(...xs);
  };
  /** How far a wall must go to its left to go right by some feet. */
  const right = (id: string, wall: WallId, feet: number) => {
    const w = level(id).walls[wall] as Level["walls"][string];
    const [p, q] = [level(id).nodes[w.a], level(id).nodes[w.b]];
    return ((q?.y ?? 0) > (p?.y ?? 0) ? -1 : 1) * feet * 12;
  };
  return { d, store, ui, building, first, b, level, wallAt, width, right };
}

describe("matching outer walls [LEVEL-09]", () => {
  test("move together on all levels, in one step", () => {
    const h = twoStories();
    const id = h.wallAt(h.first, "x", 40);
    const at = { building: h.building, level: h.first };
    h.store.dispatch(moveWall, { ...at, id, by: h.right(h.first, id, 4) });
    expect(h.width(h.first)).toBeCloseTo(44);
    expect(h.width("up")).toBeCloseTo(44);
    expect(Object.keys(h.level("up").rooms)).toHaveLength(1);
    h.store.undo();
    expect(h.width("up")).toBeCloseTo(40);
    expect(h.width(h.first)).toBeCloseTo(40);
  });

  test("with Ctrl only the one moves, and then they don't match anymore", () => {
    const h = twoStories();
    const id = h.wallAt("up", "x", 40);
    const at = { building: h.building, level: "up" };
    h.store.dispatch(moveWall, { ...at, id, by: h.right("up", id, -6), alone: true });
    expect(h.width("up")).toBeCloseTo(34);
    expect(h.width(h.first)).toBeCloseTo(40);
    h.store.dispatch(moveWall, { ...at, id, by: h.right("up", id, 2) });
    expect(h.width("up")).toBeCloseTo(36);
    expect(h.width(h.first)).toBeCloseTo(40);
  });

  test("interior walls move alone", () => {
    const h = twoStories();
    h.d.use("wall");
    h.d.drag([20, 0], [20, 28]);
    h.d.session.ui.choose(h.building, "up");
    h.d.use("select");
    h.d.use("wall");
    h.d.drag([20, 0], [20, 28]);
    const id = h.wallAt("up", "x", 20);
    const at = { building: h.building, level: "up" };
    h.store.dispatch(moveWall, { ...at, id, by: 24 });
    expect(h.wallAt(h.first, "x", 20)).toBeDefined();
    expect(h.wallAt("up", "x", 20)).toBeUndefined();
  });

  test("none goes farther than all can", () => {
    const h = twoStories();
    h.d.session.ui.choose(h.building, "up");
    h.d.use("wall");
    h.d.drag([30, 0], [30, 28]);
    const id = h.wallAt(h.first, "x", 40);
    const at = { building: h.building, level: h.first };
    // Upstairs there's a wall 10 ft in.
    h.store.dispatch(moveWall, { ...at, id, by: h.right(h.first, id, -20) });
    expect(h.width(h.first)).toBeGreaterThan(29.9);
    expect(h.width("up")).toBeCloseTo(h.width(h.first));
  });

  test("the wall right above is the match", () => {
    const h = twoStories();
    const below = h.level(h.first);
    const front = h.wallAt(h.first, "y", 0);
    const found = matchingWalls(h.b(), h.first, new Set([front]), (_, w) => new Set(w));
    expect([...(found.get("up") ?? [])]).toEqual([h.wallAt("up", "y", 0)]);
    expect(Object.keys(below.walls)).toHaveLength(4);
  });

  test("typing a room's width keeps the upper floor over it", () => {
    const h = twoStories();
    const [room] = Object.keys(h.level(h.first).rooms) as [string];
    const at = { building: h.building, level: h.first };
    const size = 44 * 12 - 14;
    h.store.dispatch(resizeRoom, { ...at, id: room, side: "right", size });
    expect(h.width(h.first)).toBeCloseTo(44);
    expect(h.width("up")).toBeCloseTo(44);
  });
});
