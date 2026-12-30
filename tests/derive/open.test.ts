/** Ceilings, floors at other heights, lofts and galleries [LEVEL-05 to LEVEL-07, LEVEL-10]. */

import { describe, expect, test } from "bun:test";
import { planProblems } from "../../src/app/planProblems.ts";
import { addLevel } from "../../src/commands/levels.ts";
import { type RoomChange, updateRoom } from "../../src/commands/roomEdits.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import { levelArea } from "../../src/derive/dimensions.ts";
import { roomAreas } from "../../src/derive/levelGraph.ts";
import { openEdges } from "../../src/derive/openBelow.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid, type SolidMesh } from "../../src/geometry/solids.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { pickPlan } from "../../src/plan/pick.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { drive } from "../tools/drive.ts";

const k = await createManifoldKernel();

/** Two stories of 40 × 28 ft. The tools draw on the upper one. */
function upstairs() {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [40, 28]);
  const { store, place, ui } = d.session;
  const building = place().buildingId as string;
  const b = () =>
    (store.current().variants[store.currentVariant()] as Variant).buildings[building] as Building;
  const first = b().firstFloor;
  store.dispatch(addLevel, { building, id: "up", name: "Second", at: "top", walls: true });
  ui.choose(building, "up");
  d.use("select");
  const level = (id: string) => b().levels[id] as Level;
  const roomAt = (id: string, x: number, y: number) => {
    const hit = pickPlan(level(id), [x * 12, y * 12], 1);
    if (hit?.kind !== "room") throw new Error(`no room at ${x}, ${y}`);
    return hit.id;
  };
  return {
    d,
    store,
    building,
    first,
    level,
    roomAt,
    change: (id: string, x: number, y: number, c: RoomChange) =>
      store.dispatch(updateRoom, { building, level: id, id: roomAt(id, x, y), ...c }),
    pieces: (id: string) => levelPieces(level(id), besideLevel(b(), id)),
    problems: () =>
      planProblems(store.current().variants[store.currentVariant()] as Variant).map(
        (p) => p.message,
      ),
  };
}

/** Square inches that face down, in plan. */
function under(m: SolidMesh): number {
  let sum = 0;
  const p = m.positions;
  for (let i = 0; i < p.length; i += 9) {
    const at = (j: number) => p[i + j] as number;
    sum -= ((at(3) - at(0)) * (at(7) - at(1)) - (at(4) - at(1)) * (at(6) - at(0))) / 2;
    expect(m.normals[i + 2]).toBeLessThan(0);
  }
  return sum;
}

function divide(h: ReturnType<typeof upstairs>, lines: [[number, number], [number, number]][]) {
  h.d.session.ui.setDrawing({ kind: "divider" });
  h.d.use("wall");
  for (const [a, b] of lines) h.d.drag(a, b);
}

describe("open to below [LEVEL-06]", () => {
  test("a loft: a railing along its edge, and one room below as high as both levels", () => {
    const h = upstairs();
    divide(h, [
      [
        [20, 0],
        [20, 28],
      ],
    ]);
    const floor = levelArea(h.level("up"), roomAreas(h.level("up"))).rooms;
    expect(openEdges(h.level("up")).size).toBe(0);
    h.change("up", 10, 14, { openToBelow: true });
    const up = h.level("up");
    const open = roomAreas(up).get(h.roomAt("up", 10, 14))?.area as number;
    expect(levelArea(up, roomAreas(up)).rooms).toBeCloseTo(floor - open);
    expect(openEdges(up).size).toBe(1);
    const pieces = h.pieces("up");
    expect(pieces.filter((p) => p.id.startsWith("room:"))).toHaveLength(1);
    const [railing] = [...openEdges(up).keys()];
    const rail = pieces.find((p) => p.id === `wall:${railing?.wall}:0`);
    const mesh = buildSolid(k, rail?.spec ?? { prisms: [] });
    expect(Math.max(...mesh.positions.filter((_, i) => i % 3 === 2))).toBeCloseTo(38);
    // The ceiling below ends where the floor above does.
    const [below] = h.pieces(h.first).filter((p) => p.id.startsWith("ceiling:"));
    const room = [...roomAreas(h.level(h.first)).values()][0]?.area as number;
    expect(under(buildSolid(k, below?.spec ?? { prisms: [] }))).toBeCloseTo(room - open, 0);
    expect(h.problems()).toEqual([]);
    h.store.undo();
    expect(openEdges(h.level("up")).size).toBe(0);
  });

  test("a gallery: an opening in the middle of a room, with a railing all around", () => {
    const h = upstairs();
    divide(h, [
      [
        [14, 8],
        [26, 8],
      ],
      [
        [26, 8],
        [26, 20],
      ],
      [
        [26, 20],
        [14, 20],
      ],
      [
        [14, 20],
        [14, 8],
      ],
    ]);
    const before = levelArea(h.level("up"), roomAreas(h.level("up")));
    // An opening within a room doesn't add to the outside.
    expect(before.outside / 144).toBeCloseTo(40 * 28);
    h.change("up", 20, 14, { openToBelow: true });
    const up = h.level("up");
    const edges = [...openEdges(up).values()];
    expect(edges).toHaveLength(4);
    // Each reaches around its corners, so that posts stand in them.
    for (const e of edges)
      expect(
        Math.hypot(e.leftFace[1][0] - e.leftFace[0][0], e.leftFace[1][1] - e.leftFace[0][1]),
      ).toBeCloseTo(144 + 3.5);
    const now = levelArea(up, roomAreas(up));
    expect(before.rooms - now.rooms).toBeCloseTo(144 * 144);
    const [below] = h.pieces(h.first).filter((p) => p.id.startsWith("ceiling:"));
    const room = [...roomAreas(h.level(h.first)).values()][0]?.area as number;
    expect(under(buildSolid(k, below?.spec ?? { prisms: [] }))).toBeCloseTo(room - 144 * 144, 0);
    const prims = levelPrimitives(up);
    expect(prims.some((p) => p.id.endsWith(":open"))).toBe(true);
    expect(prims.filter((p) => p.id.endsWith(":rail"))).toHaveLength(4);
    expect(prims.some((p) => p.kind === "text" && p.text === "Open to below")).toBe(true);
  });

  test("a hint says when it's over two rooms, or over nothing", () => {
    const h = upstairs();
    h.change("up", 10, 14, { openToBelow: true });
    expect(h.problems()).toEqual([]);
    h.d.session.ui.choose(h.building, h.first);
    h.d.use("select");
    h.d.session.ui.setDrawing({ kind: "auto" });
    h.d.use("wall");
    h.d.drag([20, 0], [20, 28]);
    expect(h.problems()).toEqual(["Room: open to more than one room below"]);
    h.change(h.first, 10, 14, { openToBelow: true });
    expect(h.problems()).toContain("Room: open to below, but no level is under it");
  });
});

describe("ceilings [LEVEL-05, LEVEL-07]", () => {
  test("each room has its own height; a floor above limits it", () => {
    const h = upstairs();
    const z = (id: string) =>
      h.pieces(id).find((p) => p.id.startsWith("ceiling:"))?.spec.ceiling?.z;
    h.change(h.first, 10, 10, { ceiling: 90 });
    expect(z(h.first)).toBe(90);
    h.change(h.first, 10, 10, { ceiling: 120 });
    expect(z(h.first)).toBe(96);
    expect(h.problems()).toEqual(["Room: its ceiling is higher than the floor above allows"]);
    // On top there's room for it, and the walls go up with it.
    h.change("up", 10, 10, { ceiling: 120 });
    expect(z("up")).toBe(120);
    const walls = h.pieces("up").filter((p) => p.item?.kind === "wall");
    expect(walls.every((p) => p.spec.prisms[0]?.z[1] === 120)).toBe(true);
    h.change("up", 10, 10, { ceiling: null });
    expect(z("up")).toBe(96);
  });

  test("an arched one is highest in the middle, along the longer way", () => {
    const h = upstairs();
    h.change("up", 10, 10, { ceilingShape: "arched", ceiling: 108 });
    const p = h.pieces("up").find((x) => x.id.startsWith("ceiling:"));
    expect(p?.angle).toBeCloseTo(0);
    const m = buildSolid(k, p?.spec ?? { prisms: [] });
    const heights = m.positions.filter((_, i) => i % 3 === 2);
    expect(Math.max(...heights)).toBeCloseTo(108, 1);
    expect(Math.min(...heights)).toBeCloseTo(84, 1);
    const area = [...roomAreas(h.level("up")).values()][0]?.area as number;
    expect(under(m)).toBeCloseTo(area, 0);
  });
});

test("beside a lower floor, a slab reaches down past it [LEVEL-10]", () => {
  const h = upstairs();
  h.d.session.ui.choose(h.building, h.first);
  h.d.use("select");
  divide(h, [
    [
      [20, 0],
      [20, 28],
    ],
  ]);
  h.change(h.first, 10, 14, { floorOffset: -18 });
  const slab = (x: number) =>
    h.pieces(h.first).find((p) => p.id === `room:${h.roomAt(h.first, x, 14)}`);
  expect(slab(10)?.at[2]).toBe(-18);
  expect(slab(10)?.spec.prisms[0]?.z).toEqual([-12, 0]);
  expect(slab(30)?.spec.prisms[0]?.z).toEqual([-30, 0]);
});
