import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { wallNow } from "../../src/app/wallView.ts";
import type { P2 } from "../../src/derive/wallGraph.ts";
import { refOf, wallFor } from "../../src/derive/wallViews.ts";
import type { CabinetRun } from "../../src/model/types.ts";
import type { FacePointer, FaceView } from "../../src/tools/facade.ts";
import { unitOver, wallItems } from "../../src/tools/wallItems.ts";
import { drive } from "./drive.ts";

/** A kitchen's back wall, with base cabinets, a wall cabinet and a window. */
function kitchen() {
  const d = drive();
  d.session.ui.setDrawing({ line: "inside" });
  d.use("room");
  d.drag([0, 0], [14, 10]);
  d.use("window");
  d.click([11, 10.2]);
  d.use("cabinet");
  d.session.ui.setDrawing({ cabinet: "base" });
  d.hover([2, 9.5]);
  d.drag([2, 9.5], [8, 9.5]);
  d.session.ui.setDrawing({ cabinet: "wall" });
  d.hover([3, 9.5]);
  d.click([3, 9.5]);
  d.use("select");
  const { buildingId, levelId } = d.session.place();
  const at = { building: buildingId as string, level: levelId as string };
  const v = wallFor(d.level(), [84, 100], [0, 1]);
  if (!v) throw new Error();
  const ref = refOf(at.building, at.level, v);
  const { store } = d.session;
  const wall = () => {
    const now = wallNow(store.current().variants[store.currentVariant()] as never, ref);
    if (!now) throw new Error();
    return now;
  };
  const view = (): FaceView => ({ right: wall().view.line.u, wall: wall() });
  const { facade } = d.session.tools;
  const pointer = (p: P2, more: Partial<FacePointer> = {}): FacePointer => ({
    p,
    perPx: 0.25,
    shift: false,
    fine: false,
    type: "mouse",
    ...more,
  });
  const run = (kind: string) => {
    const [id, r] = Object.entries(d.level().items).find(
      ([, i]) => i.type === "cabinets" && i.kind === kind,
    ) as [string, CabinetRun];
    return { id, r };
  };
  const drag = (from: P2, to: P2, id?: string) => {
    const item = id ? { item: { kind: "item", ...at, id } as const } : {};
    if (!facade.down(pointer(from, item), view())) return false;
    facade.drag(pointer([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]));
    facade.drag(pointer(to));
    facade.up();
    flush();
    return true;
  };
  return { d, at, wall, view, facade, pointer, run, drag };
}

describe("cabinets in the elevation of their wall [VIEW-03, VIEW-11]", () => {
  test("they show where they stand, and the window with them", () => {
    const k = kitchen();
    const items = wallItems(k.wall());
    expect(items.map(({ i }) => (i as CabinetRun).kind).sort()).toEqual(["base", "wall"]);
    const base = items.find(({ id }) => id === k.run("base").id);
    expect(base?.x[0]).toBeCloseTo(24, 0);
    expect(base?.z).toEqual([0, 36]);
    const [win] = Object.keys(k.d.level().openings);
    const p: P2 = [11 * 12, 50];
    const item = { kind: "opening", ...k.at, id: win as string } as const;
    expect(k.facade.down(k.pointer(p, { item }), k.view())).toBe(true);
    k.facade.up();
  });

  test("a wall cabinet goes up and along, one way at a time; undo puts it back", () => {
    const k = kitchen();
    const { id, r } = k.run("wall");
    const mid: P2 = [r.x, r.z + r.height / 2];
    expect(k.drag(mid, [mid[0] + 1, mid[1] + 6], id)).toBe(true);
    expect(k.run("wall").r).toMatchObject({ z: r.z + 6, x: r.x });
    k.drag([mid[0], mid[1] + 6], [mid[0] + 24, mid[1] + 8], id);
    const now = k.run("wall").r;
    expect(now.x - r.x).toBeCloseTo(24, 0);
    expect(now.y).toBeCloseTo(r.y);
    expect(now.z).toBe(r.z + 6);
    k.d.undo();
    k.d.undo();
    expect(k.run("wall").r).toEqual(r);
  });

  test("base cabinets stay on the floor; their ends and dividers move", () => {
    const k = kitchen();
    const { id, r } = k.run("base");
    const [x0, x1] = [r.x - r.width / 2, r.x + r.width / 2];
    k.drag([r.x, 18], [r.x, 40], id);
    expect(k.run("base").r.z).toBe(0);
    k.d.session.selection.set([{ kind: "item", ...k.at, id }]);
    flush();
    // The right end's handle is halfway up.
    k.drag([x1, 18], [x1 + 12, 18]);
    const wide = k.run("base").r;
    expect(wide.width).toBeCloseTo(r.width + 12);
    expect(wide.x - wide.width / 2).toBeCloseTo(x0);
    const [first] = wide.units;
    const at = x0 + (first?.width ?? 0);
    k.drag([at, 36 * 0.3], [at + 3, 36 * 0.3]);
    expect(k.run("base").r.units[0]?.width).toBeCloseTo((first?.width ?? 0) + 3);
    // And its top, for a counter to stand at.
    k.drag([wide.x, 36], [wide.x, 42]);
    expect(k.run("base").r.height).toBe(42);
  });

  test("a place in a run is one of its cabinets", () => {
    const k = kitchen();
    const { id, r } = k.run("base");
    const item = { kind: "item", ...k.at, id } as const;
    const left = r.x - r.width / 2;
    expect(unitOver(k.wall(), item, [left + 2, 10])).toBe(r.units[0]?.id as string);
    expect(unitOver(k.wall(), item, [left + r.width - 2, 10])).toBe(r.units.at(-1)?.id as string);
  });
});
