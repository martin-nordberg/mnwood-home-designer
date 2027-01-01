/** What was found at the end of Phase 2, and put right. */

import { describe, expect, test } from "bun:test";
import { planProblems } from "../../src/app/planProblems.ts";
import { addLevel } from "../../src/commands/levels.ts";
import { updateOpening } from "../../src/commands/openings.ts";
import { updateRoom } from "../../src/commands/roomEdits.ts";
import { SURFACES } from "../../src/data/looks.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import { levelArea } from "../../src/derive/dimensions.ts";
import { roomFloor } from "../../src/derive/floorArea.ts";
import { groundOf, sunken } from "../../src/derive/ground.ts";
import { roomAreas } from "../../src/derive/levelGraph.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { roofHeight } from "../../src/derive/roofLines.ts";
import { roofPlans } from "../../src/derive/roofs.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { labelBox } from "../../src/plan/labels.ts";
import { labelAt } from "../../src/plan/pick.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { groundLines } from "../../src/render/groundGrid.ts";
import { RUN } from "../../src/render/surfaces.ts";
import { drive } from "../tools/drive.ts";

const k = await createManifoldKernel();

function house() {
  const d = drive();
  const { store, place } = d.session;
  const building = place().buildingId as string;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const b = () => variant().buildings[building] as Building;
  return {
    d,
    store,
    building,
    variant,
    b,
    first: b().firstFloor,
    beside: (id = b().firstFloor) => besideLevel(b(), id),
    problems: () => planProblems(variant()).map((p) => p.message),
    one: () => Object.keys(d.level().openings)[0] as string,
    change(change: object) {
      const { buildingId, levelId } = place();
      store.dispatch(updateOpening, {
        building: buildingId as string,
        level: levelId as string,
        ids: [Object.keys(d.level().openings)[0] as string],
        change,
      });
    },
  };
}

test("a gable over a lower roof is sided there, and nowhere inside", () => {
  const h = house();
  h.d.use("room");
  h.d.drag([0, 0], [30, 20]);
  h.d.drag([30, 4], [44, 16]);
  h.d.use("roof");
  h.d.session.ui.setDrawing({ roof: "gable" });
  // The wing stands at a gable of the main part. It's narrower, and so lower.
  h.d.drag([0, 0], [30, 20]);
  h.d.drag([30, 4], [44, 16]);
  const plans = [...roofPlans(h.b()).values()];
  expect(plans.map((p) => p.result.ok)).toEqual([true, true]);
  const level = h.b().levels[h.first] as Level;
  let sided = 0;
  for (const p of levelPieces(level, h.beside())) {
    // Each has its place in the table of colors.
    expect(p.surfaces.length).toBeLessThanOrEqual(RUN);
    if (p.item?.kind !== "wall" || p.out) continue;
    const m = buildSolid(k, p.spec);
    for (let i = 0; i < m.slots.length; i += 3) {
      const color = p.surfaces[m.slots[i] as number]?.base;
      const at = [0, 1, 2].map(
        (x) => [0, 1, 2].reduce((s, j) => s + (m.positions[(i + j) * 3 + x] as number), 0) / 3,
      ) as [number, number, number];
      const [c, s] = [Math.cos(p.angle), Math.sin(p.angle)];
      const x = p.at[0] + at[0] * c - at[1] * s;
      const y = p.at[1] + at[0] * s + at[1] * c;
      if (color !== SURFACES.siding) continue;
      sided++;
      const wing = plans[1];
      if (!wing) throw new Error("no wing");
      // Only above the wing's roof, on its side of the wall.
      expect(at[2]).toBeGreaterThan((roofHeight(wing, [x + 3, y]) ?? 1e9) - wing.floor - 1);
      expect(x).toBeGreaterThan(29 * 12);
    }
  }
  expect(plans[0]?.body?.top).not.toBe(plans[1]?.body?.top);
  expect(sided).toBeGreaterThan(0);
});

describe("a door or window that's too tall for its wall", () => {
  test("a transom that reaches the ceiling is pointed out", () => {
    const h = house();
    h.d.use("room");
    h.d.drag([0, 0], [20, 12]);
    h.d.use("door");
    h.d.click([10, 0.3]);
    expect(h.problems()).toEqual([]);
    h.change({ transom: true });
    expect(h.d.level().openings[h.one()]?.height).toBe(96);
    expect(h.problems()).toEqual(["Hinged door: too tall for its wall"]);
    h.store.undo();
    expect(h.problems()).toEqual([]);
  });

  test("high in a gable there's more room", () => {
    const h = house();
    h.d.use("room");
    h.d.drag([0, 0], [30, 24]);
    h.d.use("window");
    h.d.click([30, 12]);
    h.change({ sill: 84, height: 48, width: 36 });
    expect(h.problems()).toHaveLength(1);
    h.d.use("roof");
    h.d.click([15, 12]);
    expect(h.problems()).toEqual([]);
    h.change({ height: 96 });
    expect(h.problems()).toHaveLength(1);
  });
});

test("a bay's floor belongs to its room, but a seat isn't floor", () => {
  const h = house();
  h.d.use("room");
  h.d.drag([0, 0], [20, 12]);
  h.d.session.ui.setDrawing({ window: "bay" });
  h.d.use("window");
  h.d.click([10, 0]);
  const level = () => h.d.level();
  const [id, area] = [...roomAreas(level())][0] ?? [];
  if (!id || !area) throw new Error("no room");
  h.change({ sill: 18, height: 60 });
  expect(roomFloor(level(), id)).toBe(area.area);
  const outside = levelArea(level(), roomAreas(level())).outside;
  h.change({ sill: 0, height: 80, width: 72, bay: { depth: 29, angle: 90 } });
  // 6 ft wide: through the wall, and 2 ft beyond it.
  const more = roomFloor(level(), id) - area.area;
  expect(more).toBeGreaterThan(72 * 24);
  expect(more).toBeLessThan(72 * (24 + 10));
  const now = levelArea(level(), roomAreas(level()));
  expect(now.rooms).toBeCloseTo(area.area + more);
  expect(now.outside - outside).toBeGreaterThan(72 * 24);
  const text = levelPrimitives(level(), { text: 6 }).find((p) => p.id.endsWith(":area"));
  expect(text?.kind === "text" && text.text).toContain(`${Math.round((area.area + more) / 144)}`);
});

test("the ground stays at the ground, and is left out where the basement is", () => {
  const h = house();
  h.d.use("room");
  h.d.drag([2, 2], [28, 22]);
  const ground = groundOf(h.variant());
  expect(sunken(h.variant())).toEqual([]);
  h.store.dispatch(addLevel, {
    building: h.building,
    id: "low",
    name: "Basement",
    at: "bottom",
    walls: true,
  });
  expect(groundOf(h.variant())).toBe(ground);
  const holes = sunken(h.variant());
  expect(holes).toHaveLength(1);
  const count = (v: Float32Array) => v.length / 6;
  expect(count(groundLines([]))).toBe(82);
  // Two lines each way cross it.
  const lines = groundLines(holes);
  expect(count(lines)).toBe(82 + 4);
  for (let i = 0; i < lines.length; i += 6) {
    const [x, y] = [0, 1].map((j) => ((lines[i + j] as number) + (lines[i + 3 + j] as number)) / 2);
    expect(
      !((x as number) > 30 && (x as number) < 330 && (y as number) > 30 && (y as number) < 260),
    ).toBe(true);
  }
});

describe("room labels and stairs", () => {
  const hall = () => {
    const h = house();
    h.d.use("room");
    h.d.drag([0, 0], [8, 28]);
    h.store.dispatch(addLevel, {
      building: h.building,
      id: "up",
      name: "Second",
      at: "top",
      walls: true,
    });
    h.d.session.ui.choose(h.building, h.first);
    h.d.use("stairs");
    h.d.click([5.8, 8]);
    return h;
  };
  /** The label, its box, and the stairs under it. */
  const label = (h: ReturnType<typeof hall>) => {
    const text = 13 * 0.5;
    const lines = levelPrimitives(h.d.level(), { ...h.beside(), text }).flatMap((p) =>
      p.kind === "text" && p.id.startsWith("room:") ? [p] : [],
    );
    const [l] = lines;
    if (!l) throw new Error("no label");
    const box = labelBox(
      {
        at: [l.x, l.y],
        lines: lines.map((p) => ["name", p.text]),
        scale: l.scale ?? 1,
        upright: l.angle === 90,
      },
      text,
    );
    return { at: [l.x, l.y] as [number, number], lines: lines.length, box };
  };

  test("a label keeps clear of the stairs, all of it", () => {
    const h = hall();
    const { at, lines, box } = label(h);
    const [stair] = h.beside().stairs ?? [];
    const corners = stair?.outline.flat() ?? [];
    const [xs, ys] = [corners.map((p) => p[0]), corners.map((p) => p[1])];
    const clear =
      at[0] + box.width / 2 <= Math.min(...xs) ||
      at[0] - box.width / 2 >= Math.max(...xs) ||
      at[1] + box.height / 2 <= Math.min(...ys) ||
      at[1] - box.height / 2 >= Math.max(...ys);
    expect(clear).toBe(true);
    expect(lines).toBe(3);
    // And it's picked up where it is.
    expect(labelAt(h.d.level(), at, 6.5, true, h.beside())?.room).toBeDefined();
  });

  test("dragging starts from where it is, and then it stays where it was put", () => {
    const h = hall();
    const { at } = label(h);
    h.d.use("select");
    const from: [number, number] = [at[0] / 12, at[1] / 12];
    h.d.click(from);
    h.d.drag(from, [from[0] + 0.5, from[1] + 1]);
    const after = label(h).at;
    expect(after[0] - at[0]).toBeCloseTo(6, -0.5);
    expect(after[1] - at[1]).toBeCloseTo(12, -0.5);
  });
});

test("a room that's renamed keeps its label's place", () => {
  const h = house();
  h.d.use("room");
  h.d.drag([0, 0], [20, 12]);
  const at = () => {
    const p = levelPrimitives(h.d.level(), { text: 6 }).find((x) => x.id.endsWith(":name"));
    return p?.kind === "text" ? [p.x, p.y] : [];
  };
  const was = at();
  const id = Object.keys(h.d.level().rooms)[0] as string;
  h.store.dispatch(updateRoom, { building: h.building, level: h.first, id, name: "Den" });
  expect(at()).toEqual(was);
});
