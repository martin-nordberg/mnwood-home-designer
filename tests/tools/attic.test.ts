/** Attics [LEVEL-08], R-8. */

import { describe, expect, test } from "bun:test";
import { planProblems } from "../../src/app/planProblems.ts";
import { changeUnit } from "../../src/commands/cabinets.ts";
import { addLevel, duplicateLevel, moveLevel } from "../../src/commands/levels.ts";
import { deleteRoof, styleRoof } from "../../src/commands/roofs.ts";
import { updateLevel } from "../../src/commands/structure.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import { onRun } from "../../src/derive/cabinetRuns.ts";
import { topAt, topCut } from "../../src/derive/cabinetShape.ts";
import { ceilingAt, topUnder } from "../../src/derive/ceilingAt.ts";
import { headroom } from "../../src/derive/headroom.ts";
import { levelPieces, type Piece } from "../../src/derive/pieces.ts";
import { roofPlans, roofsAt } from "../../src/derive/roofs.ts";
import type { Cut } from "../../src/geometry/boards.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import { floorHeights } from "../../src/model/levels.ts";
import type { Building, CabinetRun, Level, Variant } from "../../src/model/types.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { drive } from "./drive.ts";

const k = await createManifoldKernel();

/** 40 × 30 ft with a 12:12 gable roof: 15 ft from its ceiling to its ridge, and an attic. */
function house() {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [40, 30]);
  d.use("roof");
  d.click([20, 14]);
  const { store, place, ui } = d.session;
  const building = place().buildingId as string;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const b = () => variant().buildings[building] as Building;
  const first = b().firstFloor;
  const [roof] = Object.keys(b().roofs) as [string];
  store.dispatch(styleRoof, { building, id: roof, style: "gable", pitch: 12 });
  const attic = { building, id: "attic", name: "Attic", at: "top" as const, walls: true };
  const added = store.dispatch(addLevel, { ...attic, attic: true });
  if (!added.ok) throw new Error(added.error);
  ui.choose(building, "attic");
  return {
    d,
    b,
    building,
    first,
    roof,
    store,
    pieces: (id = "attic") => levelPieces(b().levels[id] as Level, besideLevel(b(), id)),
    problems: () => planProblems(variant()).map((p) => p.message),
  };
}

const heights = (p: Piece) => {
  const z = [...buildSolid(k, p.spec).positions].filter((_, i) => i % 3 === 2);
  return z.length ? [Math.min(...z) + p.at[2], Math.max(...z) + p.at[2]] : [];
};

describe("an attic", () => {
  test("goes inside the roof, which stays where it is", () => {
    const h = house();
    expect(roofPlans(h.b()).get(h.roof)?.level).toBe(h.first);
    expect(roofPlans(h.b()).get(h.roof)?.result.ok).toBe(true);
    expect(roofsAt(h.b(), "attic").map((r) => r.id)).toEqual([h.roof]);
    expect(h.problems()).toEqual([]);
  });

  test("has its walls, floor and ceiling cut by the slopes", () => {
    const h = house();
    const plan = roofPlans(h.b()).get(h.roof);
    if (!plan?.result.ok) throw new Error("no roof");
    const floor = floorHeights(h.b()).get("attic") as number;
    const ridge = plan.result.roof.top - 9 - floor;
    const walls = h
      .pieces()
      .filter((p) => p.item?.kind === "wall")
      .map(heights);
    // Two gable walls up to the ridge; at the eaves next to nothing is left.
    const tall = walls.filter((z) => (z[1] ?? -99) > 100);
    expect(tall).toHaveLength(2);
    expect(tall[0]?.[1] as number).toBeCloseTo(ridge, -0.5);
    for (const z of walls) if (!tall.includes(z)) expect(z[1] ?? -99).toBeLessThan(6);
    const ceiling = h.pieces().find((p) => p.spec.ceiling) as Piece;
    expect(heights(ceiling)[1]).toBeCloseTo(96, 0);
    expect(heights(ceiling)[0]).toBeLessThan(12);
    // The gables below end at the ceiling: the attic's own go on from there.
    const below = h
      .pieces(h.first)
      .filter((p) => p.item?.kind === "wall")
      .map(heights);
    for (const z of below) expect(z[1] as number).toBeLessThan(97);
  });

  test("counts only the floor with 5 ft of headroom [DIM-05]", () => {
    const h = house();
    const found = headroom(h.b(), "attic");
    const [area] = [...(found?.areas.values() ?? [])];
    // At 12:12, 5 ft over a floor 12 in above the ceiling is 72 in in from the outside.
    const wide = 30 * 12 - 2 * 72;
    const long = 40 * 12 - 14;
    expect((area as number) / 144).toBeCloseTo((wide * long) / 144, -1);
    expect(found?.lines).toHaveLength(2);
    const level = h.b().levels.attic as Level;
    const prims = levelPrimitives(level, { headroom: found });
    expect(prims.some((p) => p.kind === "text" && p.text.endsWith("usable"))).toBe(true);
    expect(prims.some((p) => p.id === "headroom")).toBe(true);
  });

  test("a dormer gives it more", () => {
    const h = house();
    const sum = () =>
      [...(headroom(h.b(), "attic")?.areas.values() ?? [])].reduce((a, b) => a + b, 0);
    const before = sum();
    h.d.use("roof");
    h.d.session.ui.setDrawing({ roofPart: "shed" });
    h.d.click([20, 3]);
    expect(Object.keys(h.b().dormers)).toHaveLength(1);
    expect(sum()).toBeGreaterThan(before + 144 * 5);
  });

  test("stays the only one, and on top", () => {
    const h = house();
    const { building } = h;
    const more = { building, id: "x", name: "X", at: "top" as const, walls: true };
    expect(h.store.dispatch(addLevel, { ...more, attic: true }).ok).toBe(false);
    expect(
      h.store.dispatch(duplicateLevel, { building, from: "attic", id: "y", name: "Y" }).ok,
    ).toBe(false);
    expect(h.store.dispatch(moveLevel, { building, id: "attic", by: -1 }).ok).toBe(false);
    // Another story goes under it, and the roof up onto that.
    h.store.dispatch(addLevel, more);
    expect(h.b().levelOrder).toEqual([h.first, "x", "attic"]);
    expect(h.b().roofs[h.roof]?.level).toBe("x");
    expect(h.problems()).toEqual([]);
  });

  test("can become a full story, and an attic again", () => {
    const h = house();
    const at = { building: h.building, id: "attic" };
    h.store.dispatch(updateLevel, { ...at, attic: false });
    expect(h.b().roofs[h.roof]?.level).toBe("attic");
    h.store.dispatch(updateLevel, { ...at, attic: true });
    expect(h.b().roofs[h.roof]?.level).toBe(h.first);
    h.store.dispatch(deleteRoof, { building: h.building, id: h.roof });
    expect(h.problems()).toEqual(["Attic: no roof over it. Add one with the roof tool"]);
  });
});

test("a cabinet in an attic goes up to the slope [FIX-13]", () => {
  const h = house();
  h.d.use("cabinet");
  h.d.session.ui.setDrawing({ cabinet: "tall" });
  h.d.hover([1, 10]);
  // Against the west gable wall, under the slope from the front eave.
  h.d.click([1, 6]);
  const attic = () => h.b().levels.attic as Level;
  const [id, r] = Object.entries(attic().items)[0] as [string, CabinetRun];
  expect(r.angle).toBe(90);
  const unit = r.units[0]?.id as string;
  const fit = topUnder(h.b(), "attic", id, unit);
  // 12:12 across its width, and level from front to back.
  const { left, right, back } = fit?.top ?? { left: 0, right: 0, back: 0 };
  expect(Math.abs(left - right)).toBeCloseTo(r.width, 0);
  expect(back).toBeCloseTo(left, 0);
  const at = { building: h.building, level: "attic" };
  const done = h.store.dispatch(changeUnit, { ...at, id, unit, shape: { ...fit } });
  expect(done.ok).toBe(true);
  // Just under the ceiling, wherever one measures.
  const [now] = Object.values(attic().items) as [CabinetRun];
  const cut = topCut(now.units[0]?.shape, r.width, r.depth);
  for (const x of [1, r.width / 2, r.width - 1])
    for (const y of [1, r.depth - 1]) {
      const room = ceilingAt(h.b(), "attic", onRun(now, x, y)) ?? 0;
      const gap = room - topAt(cut as Cut, x, y);
      expect(gap).toBeGreaterThan(-0.01);
      expect(gap).toBeLessThan(1);
    }
});
