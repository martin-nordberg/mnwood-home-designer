import { describe, expect, test } from "bun:test";
import { createActions } from "../../src/app/actions.ts";
import { updateItem } from "../../src/commands/items.ts";
import { FIXTURES } from "../../src/data/fixtures.ts";
import { fixtureLook } from "../../src/derive/fixtureParts.ts";
import { groundOf } from "../../src/derive/ground.ts";
import { itemCorners } from "../../src/derive/items.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import type { CabinetRun, Fixture, FixtureKind } from "../../src/model/types.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { drive } from "./drive.ts";

const k = await createManifoldKernel();

function room() {
  const d = drive();
  d.session.ui.setDrawing({ line: "inside" });
  d.use("room");
  d.drag([0, 0], [14, 10]);
  d.use("fixture");
  return { ...d, items: () => Object.values(d.level().items) as Fixture[] };
}

describe("the fixture tool [FIX-03, FIX-06, FIX-09]", () => {
  test("a fireplace turns its back to the wall, and its breast goes up to the ceiling", () => {
    const d = room();
    d.session.ui.setDrawing({ fixture: "fireplace" });
    d.hover([13, 5]);
    d.click([13, 5]);
    const [f] = d.items() as [Fixture];
    expect(f).toMatchObject({ kind: "fireplace", angle: 270, height: d.level().ceiling });
    expect(Math.max(...itemCorners(f).map((p) => p[0]))).toBeCloseTo(168);
    // It can be drawn, selected and deleted like the rest.
    const prims = levelPrimitives(d.level(), { text: 6 }).filter((p) => p.id.startsWith("item:"));
    expect(prims.length).toBeGreaterThan(1);
    d.use("select");
    d.click([13.2, 5]);
    expect(d.session.selection.one()).toMatchObject({ kind: "item" });
    createActions(d.session).get("edit.delete").run();
    expect(d.items()).toHaveLength(0);
  });

  test("it shows the free space in front, and stands on the ground outdoors", () => {
    const d = room();
    const dashed = d.shapes;
    d.session.ui.setDrawing({ fixture: "toilet" });
    d.hover([7, 9]);
    expect(dashed().filter((s) => s.kind === "path" && s.style === "measure")).toHaveLength(1);
    d.click([7, 9]);
    expect(d.items()[0]).toMatchObject({ kind: "toilet", angle: 0, z: 0 });
    d.session.ui.setDrawing({ fixture: "outdoorUnit" });
    d.hover([20, 5]);
    d.click([20, 5]);
    const { building, variant } = d.session.place();
    const ground = groundOf(variant) - (building?.place.floorZ ?? 0);
    expect(ground).toBeLessThan(0);
    expect(d.items()[1]?.z).toBe(ground);
  });

  test("the baseboard stops beside it", () => {
    const d = room();
    const base = () =>
      levelPieces(d.level())
        .filter((p) => p.id.startsWith("trim:"))
        .flatMap((p) => p.spec.sweeps ?? []);
    expect(base()[0]?.closed).toBe(true);
    d.session.ui.setDrawing({ fixture: "mantel" });
    d.hover([7, 9]);
    d.click([7, 9]);
    expect(base()[0]?.closed).toBe(false);
  });
});

test("every fixture stays within its size, but for what hangs over", () => {
  for (const [kind, f] of Object.entries(FIXTURES)) {
    for (const s of [0.8, 1, 1.3]) {
      const [w, d, h] = [f.width * s, f.depth * s, f.height * s];
      const { prisms, boards } = fixtureLook(kind as FixtureKind, w, d, h);
      const { positions } = buildSolid(k, { prisms, boards });
      expect(positions.length).toBeGreaterThan(0);
      for (let i = 0; i < positions.length; i += 3) {
        const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]] as [
          number,
          number,
          number,
        ];
        expect(x).toBeGreaterThan(-4);
        expect(x).toBeLessThan(w + 4);
        // Nothing goes into the wall behind it.
        expect(y).toBeLessThan(d + 0.01);
        // Only what hangs on a wall has pipes under it.
        expect(z).toBeGreaterThan(f.z ? -12 : -0.01);
      }
    }
  }
});

test("bookcases, window seats, closets and islands are runs too", () => {
  const d = drive();
  d.session.ui.setDrawing({ line: "inside" });
  d.use("room");
  d.drag([0, 0], [14, 10]);
  d.use("cabinet");
  const last = () => Object.values(d.level().items).at(-1) as CabinetRun;
  const pieces = () => levelPieces(d.level()).map((p) => p.id);
  for (const [cabinet, y] of [
    ["seat", 9.5],
    ["bookcase", 0.5],
  ] as const) {
    d.session.ui.setDrawing({ cabinet });
    d.hover([7, y]);
    d.click([7, y]);
    expect(last()).toMatchObject({ kind: cabinet });
  }
  expect(pieces().some((id) => id.endsWith(":cushion"))).toBe(true);
  d.session.ui.setDrawing({ cabinet: "island" });
  d.hover([4, 5]);
  d.drag([4, 5], [10, 5]);
  const id = Object.keys(d.level().items).at(-1) as string;
  const { buildingId: building, levelId: level } = d.session.place();
  const back = () => {
    const top = levelPieces(d.level()).find((p) => p.id === `item:${id}:counter`);
    return Math.max(...(top?.spec.prisms[0]?.outline[0]?.map((p) => p[1]) ?? []));
  };
  const was = back();
  const at = { building: building as string, level: level as string, id };
  d.session.store.dispatch(updateItem, { ...at, change: { seats: true } });
  expect(back() - was).toBeCloseTo(11);
  d.session.store.dispatch(updateItem, { ...at, change: { seats: undefined } });
  expect("seats" in last()).toBe(false);
});
