/** Chair rails, wainscoting, tile and so on [TRIM-04]. */

import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { copyItems, pasteClip, placeClip } from "../../src/commands/clip.ts";
import { setWallTreatment } from "../../src/commands/treatments.ts";
import { WALL_TREATMENTS } from "../../src/data/treatments.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { boardsMesh } from "../../src/geometry/boards.ts";
import { WALL_TREATMENT_KINDS, type WallTreatment } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

function house() {
  const d = drive(demoHouse());
  const { buildingId: building, levelId: level } = d.session.place() as {
    buildingId: string;
    levelId: string;
  };
  const room = (name: string) =>
    Object.entries(d.level().rooms).find(([, r]) => r.name === name)?.[0] as string;
  return {
    ...d,
    at: { building, level },
    room,
    set: (name: string, treatment?: WallTreatment, wall?: string) =>
      d.session.store.dispatch(setWallTreatment, {
        building,
        level,
        room: room(name),
        ...(wall ? { wall } : {}),
        ...(treatment ? { treatment } : {}),
      }).ok,
    spec: (name: string) =>
      levelPieces(d.level()).find((p) => p.id === `walls:${room(name)}`)?.spec,
  };
}

describe("wall treatments", () => {
  test("every kind stays between the floor and its height, and off the doors", () => {
    const h = house();
    for (const kind of WALL_TREATMENT_KINDS) {
      const { height } = WALL_TREATMENTS[kind];
      expect(h.set("Study", { kind, height })).toBe(true);
      const spec = h.spec("Study");
      const zs = [
        ...(spec?.boards ?? []).flatMap((b) => b.z),
        ...(spec?.sweeps ?? []).flatMap((s) => s.profile.map((p) => p[1])),
      ];
      expect(Math.min(...zs)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...zs)).toBeLessThanOrEqual(height + 1);
      expect(Math.max(...zs)).toBeGreaterThan(height - 1);
      // Nothing in the middle of the bifold door to the kitchen (at 32, 12).
      const p = levelPieces(h.level()).find((x) => x.id.startsWith("walls:"));
      const m = boardsMesh(spec?.boards ?? []);
      for (let i = 0; i < m.positions.length; i += 3) {
        const [x, y] = [m.positions[i] as number, m.positions[i + 1] as number];
        const at = [x + (p?.at[0] as number) - 32 * 12, y + (p?.at[1] as number) - 12 * 12];
        expect(Math.abs(at[0] as number) < 20 && Math.abs(at[1] as number) < 6).toBe(false);
      }
    }
  });

  test("it's lower under a window", () => {
    const h = house();
    h.set("Living room", { kind: "tile", height: 60 });
    const tops = new Set((h.spec("Living room")?.boards ?? []).map((b) => b.z[1]));
    expect(tops.size).toBeGreaterThan(1);
    expect(Math.max(...tops)).toBe(60);
  });

  test("a wall can have another one, or none, and be like its room again", () => {
    const h = house();
    h.set("Dining room", { kind: "tile", height: 48 });
    const all = h.spec("Dining room")?.boards?.length as number;
    expect(h.set("Dining room", { kind: "none", height: 36 }, "w5")).toBe(true);
    const fewer = h.spec("Dining room")?.boards?.length as number;
    expect(fewer).toBeLessThan(all);
    h.set("Dining room", undefined, "w5");
    expect(h.spec("Dining room")?.boards).toHaveLength(all);
    h.set("Dining room");
    expect(h.spec("Dining room")).toBeUndefined();
    h.set("Dining room", { kind: "tile", height: 48 }, "w5");
    expect(h.spec("Dining room")?.boards?.length).toBe(all - fewer);
    expect(h.set("Dining room", { kind: "chair", height: 4 })).toBe(false);
  });

  test("a copied room takes it along, also that of one wall", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [12, 10]);
    const { buildingId: building, levelId: level } = d.session.place() as {
      buildingId: string;
      levelId: string;
    };
    const [room] = Object.keys(d.level().rooms) as [string];
    const [wall] = Object.keys(d.level().walls) as [string];
    const { store } = d.session;
    const run = (treatment: WallTreatment, on?: string) =>
      store.dispatch(setWallTreatment, {
        building,
        level,
        room,
        treatment,
        ...(on ? { wall: on } : {}),
      });
    run({ kind: "chair", height: 34 });
    run({ kind: "tile", height: 48 }, wall);
    const clip = copyItems(d.level(), { rooms: [room] });
    if (!clip) throw new Error("nothing copied");
    store.dispatch(pasteClip, {
      building,
      level,
      clip: placeClip(clip, { dx: 300, dy: 0, mirror: true }),
    });
    const both = levelPieces(d.level()).filter((p) => p.id.startsWith("walls:"));
    expect(both).toHaveLength(2);
    for (const p of both) {
      expect(p.spec.boards).toHaveLength(1);
      expect(p.spec.sweeps?.length).toBeGreaterThan(0);
    }
  });
});
