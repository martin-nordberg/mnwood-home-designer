/** Dormers and chimneys [ROOF-04, ROOF-05]. */

import { describe, expect, test } from "bun:test";
import { planProblems } from "../../src/app/planProblems.ts";
import { resizeRoom } from "../../src/commands/moveWall.ts";
import { updateChimney, updateDormer } from "../../src/commands/roofParts.ts";
import { deleteRoof } from "../../src/commands/roofs.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import { levelPieces, type Piece } from "../../src/derive/pieces.ts";
import { chimneysOn, roofPlans } from "../../src/derive/roofs.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { drive } from "./drive.ts";

const k = await createManifoldKernel();

function house() {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [40, 28]);
  d.use("roof");
  d.click([20, 14]);
  const { store, place, ui } = d.session;
  const building = place().buildingId as string;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const b = () => variant().buildings[building] as Building;
  const first = b().firstFloor;
  return {
    d,
    b,
    building,
    first,
    store,
    add(part: "gable" | "shed" | "hip" | "chimney", at: [number, number]) {
      ui.setDrawing({ roofPart: part });
      d.click(at);
    },
    roof: () => {
      const [r] = [...roofPlans(b()).values()];
      if (!r) throw new Error("no roof");
      return r;
    },
    pieces: () => levelPieces(b().levels[first] as Level, besideLevel(b(), first)),
    problems: () => planProblems(variant()).map((p) => p.message),
  };
}

const range = (p: Piece, axis: number) => {
  const m = buildSolid(k, p.spec);
  const v = [...m.positions].filter((_, i) => i % 3 === axis);
  return [Math.min(...v), Math.max(...v)] as [number, number];
};

describe("dormers [ROOF-04]", () => {
  for (const type of ["gable", "shed", "hip"] as const)
    test(`a ${type} dormer goes on a slope with a click, with walls, a roof and windows`, () => {
      const h = house();
      h.add(type, [12, 4]);
      const [dormer] = h.roof().dormers;
      expect(dormer?.problem).toBeUndefined();
      expect(h.d.session.selection.one()?.kind).toBe("dormer");
      const pieces = h.pieces().filter((p) => p.item?.kind === "dormer");
      const windows = pieces.filter((p) => p.id.includes("window") && !p.glass);
      expect(windows).toHaveLength(type === "shed" ? 2 : 1);
      for (const p of pieces) expect(buildSolid(k, p.spec).positions.length).toBeGreaterThan(50);
      // Its walls stand on the roof and don't come down into the rooms.
      const walls = pieces.find((p) => p.id.endsWith("walls")) as Piece;
      expect(range(walls, 2)[0]).toBeGreaterThan(96);
      expect(h.problems()).toEqual([]);
    });

  test("the roof is open behind it", () => {
    const h = house();
    const size = () => {
      const p = h.pieces().find((x) => x.id.startsWith("roof:")) as Piece;
      return buildSolid(k, p.spec).positions.length;
    };
    const before = size();
    h.add("gable", [12, 4]);
    expect(size()).toBeGreaterThan(before);
  });

  test("dragging slides it along its slope, in one step", () => {
    const h = house();
    h.add("gable", [12, 4]);
    const [id, was] = Object.entries(h.b().dormers)[0] ?? [];
    h.d.use("select");
    h.d.drag([12, 6], [16, 7]);
    const now = h.b().dormers[id as string];
    expect((now?.along ?? 0) - (was?.along ?? 0)).toBeCloseTo(48, 3);
    expect((now?.up ?? 0) - (was?.up ?? 0)).toBeCloseTo(12, 3);
    h.d.undo();
    expect(h.b().dormers[id as string]).toEqual(was as never);
  });

  test("one that doesn't fit is reported", () => {
    const h = house();
    h.add("gable", [12, 4]);
    const [id] = Object.keys(h.b().dormers) as [string];
    const at = { building: h.building, id };
    h.store.dispatch(updateDormer, { ...at, change: { wallHeight: 96 } });
    expect(h.problems()[0]).toContain("higher than the roof behind it");
    h.store.dispatch(updateDormer, { ...at, change: { wallHeight: 30, along: 8 } });
    expect(h.problems()[0]).toContain("past the end");
  });

  test("one in the middle stays in the middle when the house gets wider", () => {
    const h = house();
    h.add("gable", [20.1, 4]);
    const level = () => h.b().levels[h.first] as Level;
    const [room] = Object.keys(level().rooms) as [string];
    const at = { building: h.building, level: h.first, id: room };
    h.store.dispatch(resizeRoom, { ...at, side: "right", size: 50 * 12 });
    const d = Object.values(h.b().dormers)[0];
    const e = h.roof().edges.find((x) => x.keys.includes(d?.edge as string));
    expect(d?.along).toBeCloseTo(Math.abs((e?.b[0] ?? 0) - (e?.a[0] ?? 0)) / 2, 1);
    expect(h.problems()).toEqual([]);
  });

  test("goes with its roof", () => {
    const h = house();
    h.add("gable", [12, 4]);
    h.store.dispatch(deleteRoof, { building: h.building, id: h.roof().id });
    expect(h.b().dormers).toEqual({});
  });
});

describe("chimneys [ROOF-05]", () => {
  test("rise 2 ft over what's within 10 ft, and go through the roof", () => {
    const h = house();
    h.add("chimney", [20, 14]);
    const roof = h.roof();
    const [c] = chimneysOn(h.b(), h.first);
    if (!roof.result.ok || !c) throw new Error("no chimney");
    expect(c.top).toBeCloseTo(roof.result.roof.top + 36, 0);
    expect(roof.solid?.cuts).toHaveLength(1);
    const p = h.pieces().find((x) => x.item?.kind === "chimney") as Piece;
    expect(range(p, 2)[1]).toBeCloseTo(c.top - roof.floor + 8, 1);
  });

  test("stand against the wall they're brought to, turn, and show in plan", () => {
    const h = house();
    h.add("chimney", [20, 1.5]);
    const c = Object.values(h.b().chimneys)[0];
    // The clear side of the front wall is 7 in from its outside.
    expect((c?.y ?? 0) - 12).toBeCloseTo(7, 1);
    const id = Object.keys(h.b().chimneys)[0] as string;
    h.d.use("select");
    h.d.key("r");
    expect(h.b().chimneys[id]?.angle).toBe(((c?.angle ?? 0) + 90) % 360 || 0);
    const level = h.b().levels[h.first] as Level;
    const drawn = levelPrimitives(level, { chimneys: chimneysOn(h.b(), h.first) });
    expect(drawn.some((p) => p.id === `chimney:${id}`)).toBe(true);
    h.store.dispatch(updateChimney, { building: h.building, id, change: { top: 300 } });
    expect(chimneysOn(h.b(), h.first)[0]?.top).toBe(300);
  });
});
