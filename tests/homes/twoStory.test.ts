/** The two-story house, drawn with the tools as a person would (requirements §1.5). */

import { expect, test } from "bun:test";
import { addLevel } from "../../src/commands/levels.ts";
import { moveWall } from "../../src/commands/moveWall.ts";
import { updateRoof, updateRoofEdge } from "../../src/commands/roofs.ts";
import { levelGraph } from "../../src/derive/levelGraph.ts";
import { stairPlan } from "../../src/derive/stairs.ts";
import { drive } from "../tools/drive.ts";
import { home } from "./home.ts";

const UP = "up";

export function drawTwoStory() {
  const h = home(drive());
  const { d, building, store } = h;
  const { ui } = d.session;
  const first = h.b().firstFloor;
  d.use("room");
  d.drag([0, 0], [36, 28]);
  d.use("wall");
  d.drag([14, 0], [14, 28]);
  d.drag([22, 0], [22, 28]);
  d.drag([22, 14], [36, 14]);
  store.dispatch(addLevel, { building, id: UP, name: "Second floor", at: "top", walls: true });
  h.go(first);
  h.clicks("door", [
    [16.5, 0.3],
    [22, 4],
    [22, 23],
  ]);
  h.clicks("opening", [[14, 7]]);
  h.clicks("window", [
    [4, 0],
    [10, 0],
    [29, 0],
    [36, 7],
    [36, 21],
    [29, 28],
    [7, 28],
    [0, 14],
  ]);
  h.room([7, 20], { name: "Living room" });
  h.room([18, 24], { name: "Hall" });
  h.room([29, 10], { name: "Dining room" });
  h.room([29, 24], { name: "Kitchen" });
  ui.setDrawing({ stair: "straight" });
  d.use("stairs");
  d.click([20, 7]);

  h.go(UP);
  d.use("wall");
  d.drag([14, 0], [14, 28]);
  d.drag([22, 0], [22, 28]);
  d.drag([0, 14], [14, 14]);
  d.drag([22, 18], [36, 18]);
  h.clicks("door", [
    [14, 4],
    [14, 24],
    [22, 3.5],
    [22, 23],
  ]);
  h.clicks("window", [
    [7, 0],
    [18, 0],
    [29, 0],
    [36, 9],
    [29, 28],
    [7, 28],
  ]);
  h.room([7, 10], { name: "Bedroom 2" });
  h.room([7, 24], { name: "Bedroom 3" });
  h.room([16, 24], { name: "Landing" });
  h.room([29, 14], { name: "Main bedroom" });
  h.room([29, 25], { name: "Bath" });

  // A gabled roof, then made one's own: steeper, a hipped right end, a dormer and a chimney.
  d.use("roof");
  d.click([18, 14]);
  const { id } = h.roof();
  store.dispatch(updateRoof, { building, id, change: { pitch: 8 } });
  store.dispatch(updateRoofEdge, {
    building,
    id,
    edge: h.rightEdge()?.keys[0] as string,
    change: { type: "slope", pitch: 12, overhang: 8 },
  });
  ui.setDrawing({ roofPart: "gable" });
  d.click([10, 5]);
  ui.setDrawing({ roofPart: "chimney" });
  d.click([1.5, 18]);
  ui.setDrawing({ roofPart: "roof", stair: "outdoor" });
  h.go(first);
  d.use("stairs");
  d.click([16.5, -1]);
  return { ...h, first };
}

const names = (l: { rooms: Record<string, { name: string }> }) =>
  Object.values(l.rooms)
    .map((r) => r.name)
    .sort();

test("the two-story house: complete outside, and walkable to every room", async () => {
  const h = drawTwoStory();
  expect(names(h.level(h.first))).toEqual(["Dining room", "Hall", "Kitchen", "Living room"]);
  expect(names(h.level(UP))).toEqual(["Bath", "Bedroom 2", "Bedroom 3", "Landing", "Main bedroom"]);
  expect(h.problems()).toEqual([]);
  expect(h.roof().result.ok).toBe(true);
  expect(h.roof().dormers).toHaveLength(1);
  expect(h.extent().hi[2]).toBeGreaterThan(108 + 96 + 100);

  for (const to of [
    [7, 20],
    [29, 10],
    [29, 24],
  ] as [number, number][])
    expect(h.walkTo(to)).toBeLessThan(70);
  for (const to of [
    [7, 5],
    [7, 24],
    [29, 9],
    [29, 23],
  ] as [number, number][]) {
    expect(h.walkTo(to, 108)).toBeGreaterThan(25);
    expect(h.walkTo(to, 108)).toBeLessThan(90);
  }
  expect(await h.saved()).toEqual(h.store.current().variants);
});

for (const by of [4, -3])
  test(`${by > 0 ? "wider" : "narrower"}: the upper floor, stairs and roof stay as they were`, async () => {
    const h = drawTwoStory();
    const before = h.b();
    const stairs = Object.keys(before.stairs).map((id) => stairPlan(before, id)?.path);
    const was = { roof: h.roof(), extent: h.extent() };
    const own = h.rightEdge()?.keys[0] as string;
    const width = (id: string) => {
      const xs = levelGraph(h.level(id))
        .outlines.flat()
        .map((p) => p[0]);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect([width(h.first), width(UP)]).toEqual([36 * 12, 36 * 12]);

    const right = levelGraph(h.level(h.first)).segments.sort(
      (p, q) => q.from[0] + q.to[0] - p.from[0] - p.to[0],
    )[0];
    const id = right?.wall as string;
    const w = h.level(h.first).walls[id];
    const { nodes } = h.level(h.first);
    const up = (nodes[w?.b as string]?.y ?? 0) > (nodes[w?.a as string]?.y ?? 0);
    const r = h.store.dispatch(moveWall, {
      building: h.building,
      level: h.first,
      id,
      by: by * 12 * (up ? -1 : 1),
    });
    expect(r.ok).toBe(true);

    // Both floors, with the same rooms, doors and windows.
    expect([width(h.first), width(UP)]).toEqual([(36 + by) * 12, (36 + by) * 12]);
    for (const l of [h.first, UP]) {
      expect(names(h.level(l))).toEqual(names(before.levels[l] as never));
      expect(Object.keys(h.level(l).openings)).toEqual(
        Object.keys(before.levels[l]?.openings ?? {}),
      );
    }
    expect(Object.keys(h.b().stairs).map((s) => stairPlan(h.b(), s)?.path)).toEqual(stairs);
    // The roof reaches as far as the walls, and keeps what was set by hand.
    const roof = h.roof();
    expect(roof.result.ok).toBe(true);
    expect(roof.roof.pitch).toBe(8);
    expect(roof.roof.lost ?? {}).toEqual({});
    expect(h.rightEdge()?.keys).toContain(own);
    expect(roof.roof.edges[own]).toEqual(was.roof.roof.edges[own] as never);
    expect(h.b().dormers).toEqual(before.dormers);
    expect(h.b().chimneys).toEqual(before.chimneys);
    const now = h.extent();
    expect((now.hi[0] as number) - (was.extent.hi[0] as number)).toBeCloseTo(by * 12, 1);
    expect(now.lo[0]).toBeCloseTo(was.extent.lo[0] as number, 1);
    expect(now.hi[2]).toBeCloseTo(was.extent.hi[2] as number, 1);
    expect(h.problems()).toEqual([]);
    expect(h.walkTo([29, 9], 108)).toBeLessThan(90);

    h.store.undo();
    expect(h.b()).toEqual(before);
  });
