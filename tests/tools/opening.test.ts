import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { moveWall } from "../../src/commands/moveWall.ts";
import { type OpeningChange, updateOpening } from "../../src/commands/openings.ts";
import { deleteItems } from "../../src/commands/walls.ts";
import { bayShape } from "../../src/derive/bay.ts";
import { clearSpan, openingFits, openingOutline } from "../../src/derive/openings.ts";
import { wrapFile } from "../../src/model/factory.ts";
import { validateFile } from "../../src/model/schema.ts";
import { OPENING_TYPES, type Opening } from "../../src/model/types.ts";
import { openingShapes } from "../../src/plan/openingShapes.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { FLIPS, openingHandles } from "../../src/tools/openingDrag.ts";
import { drive } from "./drive.ts";

type D = ReturnType<typeof drive>;
const at = (d: D) => {
  const { buildingId, levelId } = d.session.place();
  return { building: buildingId as string, level: levelId as string };
};
const room = () => {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [20, 15]);
  return d;
};
const all = (d: D) => Object.values(d.level().openings);
const only = (d: D) => all(d)[0] as Opening;

describe("placing doors and windows [OPEN-01]", () => {
  test("a click puts a door in the wall, swinging to the pointer's side", () => {
    const d = room();
    d.use("door");
    d.hover([10, 7]);
    expect(d.shapes()).toEqual([]);
    d.click([5, 0.9]); // just inside the front wall
    const o = only(d);
    // An entry door, since it's an outer wall (§22).
    expect(o).toMatchObject({ type: "hinged", width: 36, height: 80, sill: 0, hinge: "start" });
    expect(o.swing).toBe("left");
    expect(d.session.selection.one()).toMatchObject({ kind: "opening" });
    d.click([15, -0.3]);
    expect(all(d)[1]).toMatchObject({ hinge: "end", swing: "right" });
    d.undo();
    expect(all(d)).toHaveLength(1);
  });

  test("windows line up with the tops of the doors, and open outward", () => {
    const d = room();
    d.use("window");
    d.session.ui.setDrawing({ window: "casement" });
    d.click([20, 7.5]);
    const o = only(d);
    expect(o.sill + o.height).toBe(80);
    const w = d.level().walls[o.host.wall];
    const [a, b] = [d.level().nodes[w?.a as string], d.level().nodes[w?.b as string]];
    const up = (b?.y ?? 0) > (a?.y ?? 0);
    expect(o.swing).toBe(up ? "right" : "left");
    // In the middle of the wall's clear part.
    const { start, end } = clearSpan(d.level(), o.host.wall, o.at);
    expect(o.at).toBeCloseTo((start + end) / 2, 9);
  });

  test("it never lands in a corner or across another wall", () => {
    const d = drive(demoHouse());
    d.use("opening");
    for (const x of [0.2, 15.9, 16.1, 23.8, 39.9]) d.click([x, 28]);
    for (const o of all(d).slice(-5)) expect(openingFits(d.level(), o)).toBe(true);
  });

  test("the width and the distance from the corner can be typed", () => {
    const d = room();
    d.use("door");
    d.hover([4, 0.9]);
    d.key("3");
    expect(d.enter("30", "4")).toBe(true);
    const o = only(d);
    expect(o.width).toBe(30);
    expect(o.at - 15 - clearSpan(d.level(), o.host.wall, o.at).start).toBeCloseTo(4, 9);
    // X puts the hinges on the other side.
    d.hover([4, 14.5]);
    d.key("x");
    d.click([4, 14.5]);
    expect(all(d)[1]?.width).toBe(30);
  });

  test("not in a divider", () => {
    const d = room();
    d.use("wall");
    d.session.ui.setDrawing({ kind: "divider" });
    d.drag([10, 0], [10, 15]);
    d.use("door");
    d.hover([10, 7]);
    expect(d.shapes()).toEqual([]);
  });
});

describe("changing them", () => {
  const withDoor = () => {
    const d = room();
    d.use("door");
    d.click([10, 0.9]);
    d.use("select");
    return d;
  };

  test("dragging slides it, also into another wall", () => {
    const d = withDoor();
    const before = only(d);
    d.drag([10, 0.3], [6, 0.4]);
    // On whole inches from the corner.
    expect(Math.abs(only(d).at - before.at + 48)).toBeLessThanOrEqual(0.5);
    expect(clearSpan(d.level(), before.host.wall, before.at).start).toBe(7);
    expect((only(d).at - only(d).width / 2 - 7) % 1).toBeCloseTo(0, 9);
    d.drag([6, 0.3], [0.2, 9]);
    expect(only(d).host.wall).not.toBe(before.host.wall);
    expect(openingFits(d.level(), only(d))).toBe(true);
    d.undo();
    d.undo();
    expect(only(d)).toEqual(before);
  });

  test("a jamb resizes it and the other jamb stays", () => {
    const d = withDoor();
    const o = only(d);
    const jamb = o.at + o.width / 2;
    d.drag([jamb / 12, 0.3], [jamb / 12 + 1, 0.3]);
    expect(only(d).width).toBeCloseTo(48, 6);
    expect(only(d).at - only(d).width / 2).toBeCloseTo(o.at - o.width / 2, 6);
  });

  test("the round handles flip it [OPEN-02]", () => {
    const d = withDoor();
    const press = (icon: string) => {
      const h = openingHandles(d.level(), only(d)).find((x) => x.icon === icon);
      if (!h) throw new Error(`no ${icon} handle`);
      // The driver's pixel is half an inch.
      d.click([(h.at[0] + h.offset[0] / 2) / 12, (h.at[1] + h.offset[1] / 2) / 12]);
    };
    const { hinge, swing } = only(d);
    press("hinge");
    expect(only(d).hinge).not.toBe(hinge);
    press("swing");
    expect(only(d).swing).not.toBe(swing);
    d.key("x");
    expect(only(d).hinge).toBe(hinge);
  });

  test("it goes along when its wall changes, as far from the nearer end [WALL-04]", () => {
    const d = room();
    d.use("door");
    d.click([3, 0.9]);
    d.click([17, 0.9]);
    const [near, far] = all(d) as [Opening, Opening];
    const right = Object.entries(d.level().walls).find(([, w]) => {
      const n = d.level().nodes;
      return n[w.a]?.x === 240 && n[w.b]?.x === 240;
    })?.[0] as string;
    const n = d.level().nodes;
    const w = d.level().walls[right];
    const by = (n[w?.b as string]?.y ?? 0) > (n[w?.a as string]?.y ?? 0) ? -24 : 24;
    d.session.store.dispatch(moveWall, { ...at(d), id: right, by });
    expect(all(d)[0]?.at).toBe(near.at);
    expect(all(d)[1]?.at).toBeCloseTo(far.at + 24, 6);
  });

  test("another type comes in its own size, and a deleted wall takes its openings along", () => {
    const d = withDoor();
    const [id] = Object.keys(d.level().openings) as [string];
    const change = { type: "garage" as const };
    d.session.store.dispatch(updateOpening, { ...at(d), ids: [id], change });
    expect(only(d)).toMatchObject({ width: 108, height: 84 });
    d.session.store.dispatch(deleteItems, { ...at(d), walls: [only(d).host.wall] });
    expect(all(d)).toEqual([]);
  });

  test("one that no longer fits is a problem to fix, not an error [DP-03]", () => {
    const d = withDoor();
    expect(d.session.problems.all()).toEqual([]);
    const [id] = Object.keys(d.level().openings) as [string];
    d.session.store.dispatch(updateOpening, { ...at(d), ids: [id], change: { width: 400 } });
    d.hover([0, 0]);
    expect(d.session.problems.all().map((p) => p.message)).toEqual([
      "Hinged door: runs past the end of its wall",
    ]);
  });
});

test("every type has a symbol, and is saved", () => {
  const d = drive(demoHouse());
  const [id] = Object.keys(d.level().openings) as [string];
  for (const type of OPENING_TYPES) {
    d.session.store.dispatch(updateOpening, { ...at(d), ids: [id], change: { type } });
    const parts = levelPrimitives(d.level()).filter((p) => p.id.startsWith(`opening:${id}`));
    expect(parts.length).toBeGreaterThan(2);
    for (const p of parts) expect(p.kind === "path" && !p.d.includes("NaN")).toBe(true);
    expect(FLIPS[type]).toBeDefined();
    expect(validateFile(JSON.parse(JSON.stringify(wrapFile(d.session.store.current())))).ok).toBe(
      true,
    );
  }
});

describe("beside a divider, and in a short wall", () => {
  test("a cased opening spans a divider's end, and shrinks to fit between two walls", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [30, 20]);
    d.use("wall");
    d.drag([15, 0], [15, 20]);
    d.drag([15, 8], [30, 8]);
    d.drag([15, 12], [30, 12]);
    d.session.ui.setDrawing({ kind: "divider" });
    d.drag([0, 10], [15, 10]);
    d.use("opening");
    d.click([15, 10]);
    // 4 ft less half a partition on each side, in whole inches. Its usual width is 4 ft.
    expect(only(d).width).toBe(43);
    expect(only(d).at).toBeCloseTo(120, 6);
    expect(openingFits(d.level(), only(d))).toBe(true);
    // A real wall in the divider's place is in the way.
    const solid = Object.entries(d.level().walls).find(([, w]) => w.kind === "divider")?.[0];
    const level = structuredClone(d.level());
    (level.walls[solid as string] as { kind: string }).kind = "interior";
    expect(openingFits(level, only(d))).toBe(false);
  });
});

describe("styles [OPEN-05, OPEN-06]", () => {
  const change = (d: D, c: OpeningChange) =>
    d.session.store.dispatch(updateOpening, {
      ...at(d),
      ids: Object.keys(d.level().openings),
      change: c,
    });

  test("the tool puts in what's chosen, and only what suits the type", () => {
    const d = room();
    d.session.ui.setDrawing({ style: "craftsman", grille: "6/6", head: "arched" });
    d.use("door");
    d.click([5, 0]);
    expect(only(d)).toMatchObject({ style: "craftsman", head: "arched" });
    expect(only(d).grille).toBeUndefined();
    d.use("window");
    d.click([14, 0]);
    expect(all(d)[1]).toMatchObject({ grille: "6/6" });
    expect(all(d)[1]?.style).toBeUndefined();
    expect(validateFile(wrapFile(d.session.store.current()))).toBeDefined();
  });

  test("sidelights and a transom add to the opening, and give it back", () => {
    const d = room();
    d.use("door");
    d.click([10, 0]);
    change(d, { sidelights: "both" });
    expect(only(d)).toMatchObject({ width: 36 + 32, height: 80 });
    change(d, { sidelights: "hinge", transom: true });
    expect(only(d)).toMatchObject({ width: 36 + 16, height: 96 });
    // The swing arc is the door's own.
    const parts = openingShapes(d.level(), only(d)).map(([part]) => part);
    expect(parts).toContain(":lights");
    change(d, { sidelights: null, transom: null });
    expect(only(d)).toMatchObject({ width: 36, height: 80 });
    expect(only(d)).not.toHaveProperty("sidelights");
    d.undo();
    expect(only(d)).toMatchObject({ width: 52, height: 96, transom: true });
  });

  test("another type keeps what it can have", () => {
    const d = room();
    d.use("door");
    d.click([10, 0]);
    change(d, { style: "panel2", sidelights: "both", head: "segmental" });
    change(d, { type: "double" });
    expect(only(d)).toMatchObject({ style: "panel2", head: "segmental", width: 60 });
    expect(only(d).sidelights).toBeUndefined();
    change(d, { type: "garage" });
    expect(only(d).style).toBe("paneled");
    change(d, { type: "slidingGlass" });
    expect(only(d).style).toBeUndefined();
  });
});

describe("bay windows [OPEN-08]", () => {
  const bay = () => {
    const d = room();
    d.session.ui.setDrawing({ window: "bay", head: "arched" });
    d.use("window");
    d.click([10, 0]);
    return d;
  };

  test("one goes out from the house, with windows on its three sides", () => {
    const d = bay();
    const o = only(d);
    expect(o).toMatchObject({ type: "bay", width: 96, height: 62, sill: 18, swing: "right" });
    expect(o).not.toHaveProperty("head");
    const { outer, inner, windows } = bayShape(o, 6);
    expect(outer[1][1]).toBeCloseTo(3 + 24);
    expect(inner[1][1]).toBeCloseTo(3 + 19);
    expect(windows).toHaveLength(3);
    // In the plan it's below the front wall.
    const ys = openingOutline(d.level(), o).map((p) => p[1]);
    expect(Math.min(...ys)).toBeLessThan(-20);
    expect(validateFile(wrapFile(d.session.store.current()))).toBeDefined();
  });

  test("its front drags out, and its sides can be square", () => {
    const d = bay();
    d.use("select");
    d.click([10, -1]);
    const handle = openingHandles(d.level(), only(d)).at(-1);
    const [x, y] = (handle as NonNullable<typeof handle>).at;
    d.drag([x / 12, y / 12], [x / 12, y / 12 - 1]);
    expect(only(d).bay?.depth).toBeCloseTo(36, 0);
    d.session.store.dispatch(updateOpening, {
      ...at(d),
      ids: Object.keys(d.level().openings),
      change: { bay: { depth: 24, angle: 90 } },
    });
    const { outer } = bayShape(only(d), 6);
    expect(outer[0][0]).toBeCloseTo(outer[1][0]);
    // However deep, some of the front is left.
    const { inner } = bayShape({ width: 60, bay: { depth: 70, angle: 45 } }, 6);
    expect(inner[2][0] - inner[1][0]).toBeGreaterThan(17);
    d.undo();
    d.undo();
    expect(only(d).bay).toBeUndefined();
  });

  test("another type leaves nothing of it", () => {
    const d = bay();
    const ids = Object.keys(d.level().openings);
    const set = (change: OpeningChange) =>
      d.session.store.dispatch(updateOpening, { ...at(d), ids, change });
    set({ bay: { depth: 30, angle: 60 } });
    set({ type: "fixed" });
    expect(only(d)).not.toHaveProperty("bay");
  });
});
