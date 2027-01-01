/** Corner boards, frieze, shutters and the entry [TRIM-06]. */

import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { updateOpening } from "../../src/commands/openings.ts";
import { setOutside } from "../../src/commands/trim.ts";
import { OUTSIDE_START } from "../../src/data/outside.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import { entryDoor } from "../../src/derive/outsideTrim.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import type { Building, LevelId, OutsideTrim, Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

function house() {
  const d = drive(demoHouse());
  const { store } = d.session;
  const variant = () => Object.values(store.current().variants)[0] as Variant;
  const building = () => Object.values(variant().buildings)[0] as Building;
  const id = Object.keys(variant().buildings)[0] as string;
  const on = (level: LevelId) => {
    const b = building();
    const l = b.levels[level];
    return l ? levelPieces(l, besideLevel(b, level)) : [];
  };
  return {
    store,
    building,
    id,
    on,
    set: (change: Parameters<typeof setOutside.apply>[1]["change"]) =>
      store.dispatch(setOutside, { building: id, change }),
    ids: (start: string) =>
      building().levelOrder.flatMap((l) =>
        on(l)
          .map((p) => p.id)
          .filter((p) => p.startsWith(start)),
      ),
  };
}

describe("outside trim", () => {
  test("a house has none until it's given some, and undo takes it off", () => {
    const h = house();
    const of = () => ["corner:", "band:", "frieze:", "rake:"].map((start) => h.ids(start).length);
    expect(of()).toEqual([0, 0, 0, 0]);
    h.set({ ...OUTSIDE_START, frieze: { ...OUTSIDE_START.frieze } });
    // Four corners on two floors, a band around each, and two gables between two eaves.
    expect(of()).toEqual([8, 8, 2, 2]);
    h.store.undo();
    expect(of()).toEqual([0, 0, 0, 0]);
    expect(h.building().outside).toBeUndefined();
  });

  test("taking the last of it off leaves nothing in the file", () => {
    const h = house();
    h.set({ corners: 6 });
    expect(h.building().outside).toEqual({ corners: 6 } satisfies OutsideTrim);
    h.set({ corners: null });
    expect(h.building().outside).toBeUndefined();
  });

  test("a shutter is half as wide as its window, and only where there's room", () => {
    const h = house();
    h.set({ shutters: "louvered" });
    let count = 0;
    for (const level of h.building().levelOrder) {
      const shutters = h.on(level).filter((p) => p.id.includes(":shutter:"));
      count += shutters.length;
      expect(shutters.length % 2).toBe(0);
      for (const p of shutters) {
        const o = h.building().levels[level]?.openings[p.id.split(":")[1] as string];
        const xs = p.spec.prisms.flatMap((x) => x.outline.flat().map((q) => q[0]));
        expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo((o?.width as number) / 2, 1);
        expect(p.surfaces[0]?.role).toBe("shutter");
      }
    }
    expect(count).toBeGreaterThan(4);
  });

  test("one window can go without them, or differ", () => {
    const h = house();
    h.set({ shutters: "paneled" });
    const level = h.building().firstFloor;
    const mine = () => h.on(level).filter((p) => p.id.includes(":shutter:"));
    const [first] = mine();
    const id = first?.id.split(":")[1] as string;
    const before = mine().length;
    const at = { building: h.id, level };
    h.store.dispatch(updateOpening, { ...at, ids: [id], change: { shutters: "none" } });
    expect(mine()).toHaveLength(before - 2);
    h.store.dispatch(updateOpening, { ...at, ids: [id], change: { shutters: null } });
    expect(mine()).toHaveLength(before);
  });

  test("the surround goes on the front door, and not under a porch", () => {
    const h = house();
    h.set({ entry: "pediment" });
    const level = h.building().firstFloor;
    const door = entryDoor(h.building(), level);
    const around = () => h.on(level).filter((p) => p.id.endsWith(":surround"));
    expect(around().map((p) => p.id)).toEqual([`opening:${door}:surround`]);
    const at = { building: h.id, level };
    h.store.dispatch(updateOpening, { ...at, ids: [door as string], change: { surround: "none" } });
    expect(around()).toHaveLength(0);
  });
});
