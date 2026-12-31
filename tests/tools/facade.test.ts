import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { addLevel } from "../../src/commands/levels.ts";
import type { P2 } from "../../src/derive/wallGraph.ts";
import type { Opening } from "../../src/model/types.ts";
import { type FacePointer, faceOpenings } from "../../src/tools/facade.ts";
import { drive } from "./drive.ts";

const FRONT: P2 = [1, 0];
const BACK: P2 = [-1, 0];

/** A house with a door and two windows in front, and a window behind. */
function house() {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [40, 24]);
  d.use("window");
  for (const p of [
    [8, 0],
    [30, 0],
    [20, 24],
  ] as const)
    d.click([...p]);
  d.use("door");
  d.click([20, 0]);
  d.use("select");
  const { buildingId, levelId } = d.session.place();
  const at = { building: buildingId as string, level: levelId as string };
  const { facade } = d.session.tools;
  const ids = Object.keys(d.level().openings);
  const o = (i: number) => d.level().openings[ids[i] as string] as Opening;
  const pointer = (p: P2, more: Partial<FacePointer> = {}): FacePointer => ({
    p,
    perPx: 0.5,
    shift: false,
    fine: false,
    type: "mouse",
    ...more,
  });
  const drag = (side: P2, from: P2, to: P2, i?: number, more: Partial<FacePointer> = {}) => {
    const item =
      i === undefined ? undefined : ({ kind: "opening", ...at, id: ids[i] as string } as const);
    const hit = facade.down(pointer(from, { ...more, ...(item ? { item } : {}) }), { right: side });
    if (!hit) return false;
    facade.drag(pointer(to, more));
    facade.up();
    flush();
    return true;
  };
  return { d, at, ids, o, drag, facade, pointer };
}

describe("doors and windows in an elevation [VIEW-11]", () => {
  test("each side shows its own, as they are from there", () => {
    const { d, at, ids } = house();
    const b =
      d.session.store.current().variants[d.session.store.currentVariant()]?.buildings[at.building];
    if (!b) throw new Error();
    const front = faceOpenings(at.building, b, { right: FRONT });
    expect(front.map((f) => f.id).sort()).toEqual([ids[0], ids[1], ids[3]].sort() as string[]);
    const [back] = faceOpenings(at.building, b, { right: BACK });
    expect(back?.id).toBe(ids[2] as string);
    expect(((back?.x[0] ?? 0) + (back?.x[1] ?? 0)) / 2).toBeCloseTo(-240, 0);
  });

  test("a window moves along and up in one drag, and it's one step to undo", () => {
    const { d, o, drag } = house();
    const before = { ...o(0) };
    expect(drag(FRONT, [96, 60], [96 + 15, 60 - 13], 0)).toBe(true);
    expect(o(0).at - before.at).toBeCloseTo(15, 0);
    expect(o(0).sill).toBe(before.sill - 13);
    expect(d.session.selection.one()).toMatchObject({ kind: "opening" });
    d.undo();
    expect(o(0)).toEqual(before);
  });

  test("a door only moves along, and from behind everything goes the other way", () => {
    const { o, drag } = house();
    drag(FRONT, [240, 40], [270, 70], 3);
    expect(o(3).sill).toBe(0);
    const x = () => o(2).at;
    const was = x();
    drag(BACK, [-240, 60], [-200, 60], 2);
    // To the right from behind is to the left in the plan; the back wall runs that way.
    expect(Math.abs(x() - was)).toBeCloseTo(40, 0);
  });

  test("it catches on the lines of the others", () => {
    const { o, drag, facade, pointer, at, ids } = house();
    // The heads are in line: 80 in. Pull one down, then near the other's head again.
    drag(FRONT, [96, 60], [96, 40], 0);
    expect(o(0).sill).toBe(o(1).sill - 20);
    drag(FRONT, [96, 40], [96, 58.6], 0);
    expect(o(0).sill).toBe(o(1).sill);
    facade.down(pointer([96, 60], { item: { kind: "opening", ...at, id: ids[0] as string } }), {
      right: FRONT,
    });
    facade.drag(pointer([96, 40]));
    flush();
    expect(facade.busy()).toBe(true);
    expect(facade.shapes({ right: FRONT }).some((s) => s.kind === "label")).toBe(true);
    facade.cancel();
    expect(o(0).sill).toBe(o(1).sill);
  });

  test("the handles change one side and leave the other", () => {
    const { d, o, drag, facade, at, ids } = house();
    d.session.selection.set([{ kind: "opening", ...at, id: ids[0] as string }]);
    flush();
    const spots = facade
      .shapes({ right: FRONT })
      .flatMap((s) => (s.kind === "handle" ? [s.at] : []));
    expect(spots).toHaveLength(4);
    const before = { ...o(0) };
    const [, right, , bottom] = spots as [P2, P2, P2, P2];
    drag(FRONT, right, [right[0] + 8, right[1]], undefined, { shift: true });
    expect(o(0).width).toBeCloseTo(before.width + 8, 1);
    expect(o(0).at).toBeCloseTo(before.at + 4, 1);
    drag(FRONT, [bottom[0] + 4, bottom[1]], [bottom[0] + 4, bottom[1] - 10]);
    expect(o(0).sill).toBeCloseTo(before.sill - 10, 0);
    expect(o(0).sill + o(0).height).toBeCloseTo(before.sill + before.height, 5);
    // Not into the ground.
    const low = o(0).sill;
    drag(FRONT, [bottom[0] + 4, low], [bottom[0] + 4, -50]);
    expect(o(0).sill).toBe(0);
  });

  test("a press on anything else is left alone, and Escape drops a drag", () => {
    const { d, o, drag, facade, pointer, at, ids } = house();
    expect(drag(FRONT, [200, 90], [220, 90])).toBe(false);
    const before = { ...o(1) };
    facade.down(pointer([360, 60], { item: { kind: "opening", ...at, id: ids[1] as string } }), {
      right: FRONT,
    });
    facade.drag(pointer([380, 60]));
    expect(d.key("Escape")).toBe(true);
    expect(facade.busy()).toBe(false);
    expect(o(1)).toEqual(before);
  });

  test("upstairs, heights are from its own floor", () => {
    const { d, at, facade, pointer } = house();
    d.session.store.dispatch(addLevel, {
      building: at.building,
      id: "up",
      name: "Second floor",
      at: "top",
      walls: true,
    } as never);
    d.session.ui.choose(at.building, "up");
    flush();
    d.use("window");
    d.click([10, 0]);
    d.use("select");
    const [id, w] = Object.entries(d.level().openings)[0] as [string, Opening];
    const b =
      d.session.store.current().variants[d.session.store.currentVariant()]?.buildings[at.building];
    if (!b) throw new Error();
    const f = faceOpenings(at.building, b, { right: FRONT }).find((x) => x.id === id);
    expect(f?.floor).toBeGreaterThan(96);
    const z = f?.z[0] ?? 0;
    const item = { kind: "opening", building: at.building, level: "up", id } as const;
    facade.down(pointer([120, z + 5], { item }), { right: FRONT });
    facade.drag(pointer([120, z - 3]));
    facade.up();
    expect(d.level().openings[id]?.sill).toBe(w.sill - 8);
  });
});
