import { describe, expect, test } from "bun:test";
import { createActions } from "../../src/app/actions.ts";
import {
  changeUnit,
  cornerCabinet,
  divideUnit,
  removeUnit,
  setCabinetStyle,
} from "../../src/commands/cabinets.ts";
import { updateItem } from "../../src/commands/items.ts";
import { moveWall } from "../../src/commands/moveWall.ts";
import { totalWidth } from "../../src/derive/cabinetFill.ts";
import { placedUnits } from "../../src/derive/cabinetRuns.ts";
import { itemCorners } from "../../src/derive/items.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import type { Building, CabinetRun, CabinetStyle } from "../../src/model/types.ts";
import { drive } from "./drive.ts";

/** A room of 14 × 10 ft by its insides, from the origin. */
function room() {
  const d = drive();
  d.session.ui.setDrawing({ line: "inside" });
  d.use("room");
  d.drag([0, 0], [14, 10]);
  d.use("cabinet");
  const runs = () => Object.values(d.level().items) as CabinetRun[];
  const at = () => {
    const { buildingId, levelId } = d.session.place();
    return { building: buildingId as string, level: levelId as string };
  };
  const ids = () => Object.keys(d.level().items);
  const building = () =>
    d.session.store.current().variants[d.session.store.currentVariant()]?.buildings[
      at().building
    ] as Building;
  return { ...d, runs, at, ids, building };
}
const box = (r: CabinetRun) => {
  const c = itemCorners(r);
  const [xs, ys] = [c.map((p) => p[0]), c.map((p) => p[1])];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(
    (v) => Math.round(v * 100) / 100,
  );
};
const kinds = (r: CabinetRun | undefined) => r?.units.map((u) => u.content.kind);

describe("the cabinet tool [FIX-01, FIX-12]", () => {
  test("a drag along a wall makes a run against it, filled with cabinets", () => {
    const d = room();
    d.drag([0.2, 9.5], [9, 9]);
    const [r] = d.runs();
    expect(box(r as CabinetRun)).toEqual([0, 96, 108, 120]);
    expect(r?.units.map((u) => u.width)).toEqual([36, 36, 36]);
    d.undo();
    expect(d.runs()).toHaveLength(0);
  });

  test("their backs are to the wall, on every side of the room", () => {
    const d = room();
    d.click([7, 0.5]);
    d.click([13.5, 5]);
    const [south, east] = d.runs() as [CabinetRun, CabinetRun];
    expect(south.angle).toBe(180);
    expect(box(south).slice(1)).toEqual([0, box(south)[2] as number, 24]);
    expect(east.angle).toBe(270);
    expect(box(east)[2]).toBe(168);
  });

  test("around a corner, the first run gets a corner cabinet behind the second", () => {
    const d = room();
    d.drag([0.2, 9.5], [13.9, 9.5]);
    d.drag([13.5, 7.9], [13.5, 3]);
    const [a, b] = d.runs();
    expect(box(b as CabinetRun)[3]).toBe(96);
    expect(a?.units.at(-1)).toMatchObject({ width: 27, content: { kind: "corner" } });
    expect(totalWidth(a?.units ?? [])).toBeCloseTo(168);
    // Without the second run it's an ordinary one again.
    d.use("select");
    d.click([13.5, 5]);
    createActions(d.session).get("edit.delete").run();
    expect(d.runs()).toHaveLength(1);
    expect(kinds(d.runs()[0])).not.toContain("corner");
  });

  test("a range goes into the run it's brought to, a hood over it", () => {
    const d = room();
    d.drag([0.2, 9.5], [12, 9.5]);
    d.session.ui.setDrawing({ cabinet: "appliance:range" });
    d.click([6, 9]);
    expect(d.runs()).toHaveLength(1);
    const [r] = d.runs() as [CabinetRun];
    const range = placedUnits(r).find((u) => u.unit.content.kind === "appliance");
    expect(totalWidth(r.units)).toBeCloseTo(144);
    d.session.ui.setDrawing({ cabinet: "appliance:hood" });
    d.click([6.4, 9.7]);
    const hood = d.runs()[1] as CabinetRun;
    expect(hood.kind).toBe("wall");
    expect(hood.x).toBeCloseTo((range?.x ?? 0) + 15);
  });

  test("over a refrigerator there's a low cabinet, and the others stop beside it", () => {
    const d = room();
    d.session.ui.setDrawing({ cabinet: "appliance:refrigerator" });
    d.click([5, 9.5]);
    d.session.ui.setDrawing({ cabinet: "wall" });
    d.click([5, 9.9]);
    d.drag([13.8, 9.8], [1, 9.8]);
    const [fridge, low, rest] = d.runs() as [CabinetRun, CabinetRun, CabinetRun];
    expect(low).toMatchObject({ width: 36, depth: 24, z: 71, height: 13 });
    expect(low.x).toBeCloseTo(fridge.x);
    expect(box(rest)[0]).toBeCloseTo(box(fridge)[2] as number);
  });

  test("a run keeps clear of doors; low ones go under windows", () => {
    const d = room();
    d.use("door");
    d.click([10, 10]);
    d.use("window");
    d.click([4, 10]);
    d.use("cabinet");
    d.drag([0.2, 9.5], [13, 9.5]);
    const door = Object.values(d.level().openings).find((o) => o.sill === 0);
    const right = box(d.runs()[0] as CabinetRun)[2] as number;
    expect(right).toBeLessThan(120 - (door?.width ?? 0) / 2);
    expect(right).toBeGreaterThan(80);
    d.session.ui.setDrawing({ cabinet: "wall" });
    d.hover([0.2, 9.8]);
    d.drag([0.2, 9.8], [9, 9.8]);
    expect(box(d.runs()[1] as CabinetRun)[2]).toBeLessThan(48);
  });

  test("an island stands free, and turns round", () => {
    const d = room();
    d.session.ui.setDrawing({ cabinet: "island" });
    d.drag([4, 4], [10, 4.2]);
    expect(d.runs()[0]).toMatchObject({ kind: "island", width: 72, depth: 24, angle: 0 });
  });

  test("an end that's dragged fills the run again, and lines between cabinets move", () => {
    const d = room();
    d.drag([0.2, 9.5], [6, 9.5]);
    d.use("select");
    d.click([3, 9]);
    d.drag([6, 9], [9, 9]);
    const [r] = d.runs() as [CabinetRun];
    expect(box(r)).toEqual([0, 96, 108, 120]);
    expect(totalWidth(r.units)).toBeCloseTo(108);
    d.drag([3, 8], [2, 8]);
    expect(d.runs()[0]?.units.map((u) => u.width)).toEqual([24, 48, 36]);
    // A second click chooses one of them.
    d.click([4.2, 9]);
    expect(d.session.ui.unit()).toBe(d.runs()[0]?.units[1]?.id as string);
  });
});

describe("changing what's in a run", () => {
  test("widths, dividing and taking out keep the length", () => {
    const d = room();
    d.drag([0.2, 9.5], [9, 9.5]);
    const at = { ...d.at(), id: d.ids()[0] as string };
    const run = () => d.runs()[0] as CabinetRun;
    const { store } = d.session;
    const unit = () => run().units[1]?.id as string;
    expect(store.dispatch(changeUnit, { ...at, unit: unit(), width: 30 }).ok).toBe(true);
    expect(totalWidth(run().units)).toBeCloseTo(108);
    expect(store.dispatch(divideUnit, { ...at, unit: unit() }).ok).toBe(true);
    expect(run().units.filter((u) => u.width === 15)).toHaveLength(2);
    expect(store.dispatch(removeUnit, { ...at, unit: unit() }).ok).toBe(true);
    expect(totalWidth(run().units)).toBeCloseTo(108);
    // Fixed widths that don't fit anymore stop it.
    const r = store.dispatch(updateItem, { ...at, change: { width: 12 } });
    expect(r.ok).toBe(false);
    expect(run().width).toBe(108);
  });

  test("cabinets go along with their walls", () => {
    const d = room();
    d.drag([0.2, 9.5], [13.9, 9.5]);
    const wall = (test: (x: number, y: number) => boolean) =>
      Object.entries(d.level().walls).find(([, w]) =>
        [w.a, w.b].every((n) => {
          const p = d.level().nodes[n];
          return p && test(p.x, p.y);
        }),
      )?.[0] as string;
    const move = (id: string, by: number) =>
      d.session.store.dispatch(moveWall, { ...d.at(), id, by, alone: false });
    const was = box(d.runs()[0] as CabinetRun);
    expect(
      move(
        wall((_, y) => y > 118),
        12,
      ).ok,
    ).toBe(true);
    const north = box(d.runs()[0] as CabinetRun);
    expect(Math.abs((north[3] as number) - (was[3] as number))).toBeCloseTo(12);
    expect(
      move(
        wall((x) => x > 165),
        12,
      ).ok,
    ).toBe(true);
    const [r] = d.runs() as [CabinetRun];
    expect(Math.abs(r.width - 168)).toBeCloseTo(12);
    expect(totalWidth(r.units)).toBeCloseTo(r.width);
  });
});

test("each cabinet is a piece that belongs to its run, with one counter", () => {
  const d = room();
  d.drag([0.2, 9.5], [9, 9.5]);
  const pieces = levelPieces(d.level()).filter((p) => p.item?.kind === "item");
  expect(pieces).toHaveLength(4);
  const top = pieces.find((p) => p.id.endsWith(":counter"));
  expect(top?.spec.prisms[0]?.z).toEqual([34.5, 36]);
  // Equal cabinets share their description.
  expect(new Set(pieces.map((p) => p.key)).size).toBe(2);
});

describe("the style of cabinets [FIX-02]", () => {
  const looks = (d: ReturnType<typeof room>) =>
    levelPieces(d.level(), {
      ...(d.building().cabinets ? { cabinets: d.building().cabinets as CabinetStyle } : {}),
    });
  const count = (d: ReturnType<typeof room>, id: string) =>
    looks(d).filter((p) => p.id.includes(id) && p.glass).length;

  test("the home's, a room's, a run's and one cabinet's, the nearest first", () => {
    const d = room();
    d.drag([0.2, 9.5], [9, 9.5]);
    const { store } = d.session;
    const { building, level } = d.at();
    const id = d.ids()[0] as string;
    const glass: CabinetStyle = { door: "glass", front: "inset" };
    const slab: CabinetStyle = { door: "slab", front: "overlay" };
    expect(count(d, id)).toBe(0);
    store.dispatch(setCabinetStyle, { building, style: glass });
    expect(count(d, id)).toBe(3);
    const at = Object.keys(d.level().rooms)[0] as string;
    store.dispatch(setCabinetStyle, { building, room: { level, id: at }, style: slab });
    expect(count(d, id)).toBe(0);
    store.dispatch(setCabinetStyle, { building, run: { level, id }, style: glass });
    expect(count(d, id)).toBe(3);
    const unit = d.runs()[0]?.units[0]?.id as string;
    store.dispatch(changeUnit, { ...d.at(), id, unit, style: slab });
    expect(count(d, id)).toBe(2);
    store.dispatch(changeUnit, { ...d.at(), id, unit, style: null });
    store.dispatch(setCabinetStyle, { building, run: { level, id } });
    store.dispatch(setCabinetStyle, { building, room: { level, id: at } });
    expect(count(d, id)).toBe(3);
  });

  test("crown goes around the free ends of wall and tall cabinets", () => {
    const d = room();
    d.session.ui.setDrawing({ cabinet: "wall" });
    d.hover([1, 9.8]);
    d.drag([0.2, 9.8], [9, 9.8]);
    d.session.store.dispatch(setCabinetStyle, {
      building: d.at().building,
      style: { door: "shaker", front: "overlay", crown: true },
    });
    const [sweep] = looks(d).find((p) => p.id.endsWith(":crown"))?.spec.sweeps ?? [];
    // The left end is at a wall.
    expect(sweep?.path).toEqual([
      [108, 12],
      [108, -0.75],
      [0, -0.75],
    ]);
  });
});

describe("custom cabinets [FIX-13]", () => {
  test("a corner cabinet goes around the corner, and the other run makes room", () => {
    const d = room();
    d.drag([0.2, 9.5], [13.9, 9.5]);
    d.drag([13.5, 7.9], [13.5, 3]);
    const [a, b] = d.ids() as [string, string];
    const was = d.runs()[1]?.width as number;
    const { store } = d.session;
    const r = store.dispatch(cornerCabinet, { ...d.at(), id: a, side: "right" });
    expect(r.ok).toBe(true);
    const [first, second] = d.runs() as [CabinetRun, CabinetRun];
    expect(first.units.at(-1)).toMatchObject({
      width: 36,
      shape: { corner: { side: "right", leg: 36 } },
    });
    expect(kinds(first)).not.toContain("corner");
    expect(totalWidth(first.units)).toBeCloseTo(168);
    expect(second.width).toBeCloseTo(was - 12);
    expect(totalWidth(second.units)).toBeCloseTo(second.width);
    // Its far end is where it was.
    expect(box(second)[1]).toBeCloseTo(36);
    expect(box(second)[3]).toBeCloseTo(84);
    // One can point at the part around the corner.
    d.use("select");
    d.click([13.5, 7.5]);
    expect(d.session.selection.one()).toMatchObject({ id: a });
    expect(b).not.toBe(a);
    // The counters cover both, and don't lie in each other.
    const counters = levelPieces(d.level()).filter((p) => p.id.endsWith(":counter"));
    expect(counters).toHaveLength(2);
    expect(counters[0]?.spec.prisms[0]?.outline[0]?.length).toBeGreaterThan(5);
  });

  test("one that's saved goes into another run, shape and all", () => {
    const d = room();
    d.session.cabinets.save({
      name: "Mail slot",
      kind: "base",
      height: 36,
      depth: 24,
      z: 0,
      unit: {
        width: 17,
        content: { kind: "cabinet", front: { fill: "shelves" } },
        shape: { depth: 18 },
      },
    });
    d.hover([1, 1]);
    const [saved] = d.session.cabinets.list();
    d.drag([0.2, 9.5], [9, 9.5]);
    d.session.ui.setDrawing({ cabinet: `own:${saved?.id}` });
    d.hover([5, 9.4]);
    d.click([5, 9.5]);
    const [r] = d.runs() as [CabinetRun];
    expect(d.runs()).toHaveLength(1);
    expect(r.units.find((u) => u.width === 17)).toMatchObject({
      pinned: true,
      shape: { depth: 18 },
    });
    expect(totalWidth(r.units)).toBeCloseTo(108);
  });
});
