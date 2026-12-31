/** Beams, coffers and trays [TRIM-05]. */

import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { setCeilingTreatment } from "../../src/commands/treatments.ts";
import { setTrim } from "../../src/commands/trim.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import { levelGraph, roomAreas } from "../../src/derive/levelGraph.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { roomSides } from "../../src/derive/roomSides.ts";
import type { RoomArea } from "../../src/derive/wallGraph.ts";
import type { Building, CeilingTreatment, Level, Room, Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

function house() {
  const d = drive(demoHouse());
  const { store, place } = d.session;
  const { buildingId: building, levelId: level } = place() as {
    buildingId: string;
    levelId: string;
  };
  const b = () =>
    (Object.values(store.current().variants)[0] as Variant).buildings[building] as Building;
  const room = (name: string) =>
    Object.entries(d.level().rooms).find(([, r]) => r.name === name)?.[0] as string;
  const pieces = (id: string, b_ = b()) =>
    levelPieces(b_.levels[level] as never, besideLevel(b_, level)).find((p) => p.id === id);
  return {
    ...d,
    b,
    room,
    building,
    level,
    level_: () => b().levels[level] as Level,
    pieces,
    set: (name: string, treatment?: CeilingTreatment) =>
      store.dispatch(setCeilingTreatment, {
        building,
        level,
        room: room(name),
        ...(treatment ? { treatment } : {}),
      }).ok,
    work: (name: string) => pieces(`beams:${room(name)}`),
  };
}

describe("ceiling treatments", () => {
  test("beams go across the room, evenly, from wall to wall", () => {
    const h = house();
    h.set("Living room", { kind: "beams", depth: 8, spacing: 48 });
    const boards = h.work("Living room")?.spec.boards ?? [];
    // Three beams, nearly 4 ft apart.
    expect(boards).toHaveLength(3);
    const area = roomAreas(h.level_()).get(h.room("Living room")) as RoomArea;
    const depth = roomSides(levelGraph(h.level_()), area)?.depth as number;
    for (const b of boards) expect(b.x[1] - b.x[0]).toBeCloseTo(depth, 1);
    h.set("Living room", { kind: "beams", depth: 8, spacing: 48, turned: true });
    const turned = h.work("Living room")?.spec.boards ?? [];
    expect(turned.length).toBeGreaterThan(0);
    for (const b of turned) expect(b.x[1] - b.x[0]).toBeGreaterThan(14 * 12);
    h.set("Living room");
    expect(h.work("Living room")).toBeUndefined();
    expect(h.set("Living room", { kind: "beams", depth: 40, spacing: 48 })).toBe(false);
  });

  test("they stop at the opening over a stair", () => {
    const h = house();
    h.set("Hall", { kind: "beams", depth: 6, spacing: 36 });
    const lengths = (h.work("Hall")?.spec.boards ?? []).map((b) => b.x[1] - b.x[0]);
    expect(Math.max(...lengths)).toBeGreaterThan(85);
    expect(Math.min(...lengths)).toBeLessThan(60);
  });

  test("a tray lowers the edge, and the crown goes under it", () => {
    const h = house();
    const { store } = h.session;
    store.dispatch(setTrim, {
      building: h.building,
      part: "crown",
      choice: { profile: "cove", size: 4 },
    });
    const crown = () =>
      Math.max(
        ...(h.pieces(`trim:${h.room("Kitchen")}`)?.spec.sweeps ?? []).flatMap((s) =>
          s.profile.map((p) => p[1]),
        ),
      );
    const before = crown();
    h.set("Kitchen", { kind: "tray", depth: 7, spacing: 20 });
    expect(crown()).toBeCloseTo(before - 7);
    const sweeps = h.work("Kitchen")?.spec.sweeps ?? [];
    expect(sweeps[0]?.closed).toBe(true);
    // Under a vault there's no tray, but beams still go across.
    const b = structuredClone(h.b());
    const room = b.levels[h.level]?.rooms[h.room("Kitchen")] as Room;
    room.ceilingShape = "vaulted";
    expect(h.pieces(`beams:${h.room("Kitchen")}`, b)).toBeUndefined();
    room.ceilingTreatment = { kind: "beams", depth: 8, spacing: 48 };
    expect(h.pieces(`beams:${h.room("Kitchen")}`, structuredClone(b))).toBeDefined();
  });

  test("in a room that isn't a rectangle, beams keep inside it", () => {
    const d = drive();
    d.use("wall");
    for (const p of [
      [0, 0],
      [20, 0],
      [20, 10],
      [10, 10],
      [10, 20],
      [0, 20],
      [0, 0],
    ] as const)
      d.click([...p]);
    d.key?.("Escape");
    const [id] = Object.keys(d.level().rooms) as [string];
    const { buildingId: building, levelId: level } = d.session.place() as {
      buildingId: string;
      levelId: string;
    };
    d.session.store.dispatch(setCeilingTreatment, {
      building,
      level,
      room: id,
      treatment: { kind: "coffers", depth: 5, spacing: 40 },
    });
    const area = roomAreas(d.level()).get(id);
    const p = levelPieces(d.level()).find((x) => x.id === `beams:${id}`);
    const lengths = (p?.spec.boards ?? []).map((b) => b.x[1] - b.x[0]);
    expect(area).toBeDefined();
    expect(new Set(lengths.map((l) => Math.round(l / 12))).size).toBe(2);
  });
});
