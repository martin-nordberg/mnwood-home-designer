import { beforeAll, describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { levelPieces, type Piece } from "../../src/derive/pieces.ts";
import { unitSpec } from "../../src/derive/units.ts";
import type { Kernel } from "../../src/geometry/kernel/interface.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid, type SolidMesh } from "../../src/geometry/solids.ts";
import { newLevel } from "../../src/model/factory.ts";
import { type Level, OPENING_TYPES, type WallKind } from "../../src/model/types.ts";

let k: Kernel;
beforeAll(async () => {
  k = await createManifoldKernel();
});

/** From its triangles; wrong if it has a hole. */
function volume(m: SolidMesh): number {
  let v = 0;
  const p = m.positions;
  for (let i = 0; i < p.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.subarray(i, i + 9) as unknown as number[] as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    v += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return v / 6;
}
/** Square inches of one surface that face one way. */
function area(m: SolidMesh, slot: number, facing: (n: number[]) => boolean = () => true): number {
  let sum = 0;
  const p = m.positions;
  for (let i = 0; i < p.length; i += 9) {
    if (m.slots[i / 3] !== slot || !facing([...m.normals.subarray(i, i + 3)])) continue;
    const at = (j: number) => p[i + j] as number;
    const e = [at(3) - at(0), at(4) - at(1), at(5) - at(2)] as const;
    const f = [at(6) - at(0), at(7) - at(1), at(8) - at(2)] as const;
    sum +=
      Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) /
      2;
  }
  return sum;
}
/** Upright lines, by where they stand along the piece. */
const uprights = (m: SolidMesh) => {
  const out: number[] = [];
  for (let i = 0; i < m.edges.length; i += 6)
    if (Math.abs((m.edges[i + 2] as number) - (m.edges[i + 5] as number)) > 1)
      out.push(Math.round(m.edges[i] as number));
  return out.sort((a, b) => a - b);
};

/** One wall, 20 ft long along X. */
function wallLevel(kind: WallKind, more: Partial<Level> = {}): Level {
  const level = newLevel("First floor");
  level.nodes = { a: { x: 0, y: 0 }, b: { x: 240, y: 0 } };
  level.walls = { w: { a: "a", b: "b", kind, line: "center" } };
  return { ...level, ...more };
}
const find = (level: Level, id: string) => levelPieces(level).find((p) => p.id === id) as Piece;

describe("wall solids (design §7.4)", () => {
  test("a wall reaches from below its floor to its ceiling, less its openings", () => {
    const level = wallLevel("exterior");
    const plain = buildSolid(k, find(level, "wall:w:0").spec);
    expect(volume(plain)).toBeCloseTo(240 * 7 * 108, 0);
    level.openings.o = {
      host: { wall: "w" },
      at: 120,
      width: 36,
      height: 80,
      sill: 0,
      type: "hinged",
      hinge: "start",
      swing: "left",
    };
    const next = { ...level };
    const cut = buildSolid(k, find(next, "wall:w:0").spec);
    expect(volume(cut)).toBeCloseTo(240 * 7 * 108 - 36 * 7 * 80, 0);
    // Each side is its own surface, and so are the sides of the hole.
    const side = 240 * 108 - 36 * 80;
    expect(area(cut, 0)).toBeCloseTo(side, 0);
    expect(area(cut, 0, (n) => (n[1] as number) > 0.99)).toBeCloseTo(side, 0);
    expect(area(cut, 1, (n) => (n[1] as number) < -0.99)).toBeCloseTo(side, 0);
    expect(area(cut, 3)).toBeCloseTo((80 * 2 + 36 * 2) * 7, 0);
  });

  test("half walls and railings stop at their own height, and glazed walls are mostly glass", () => {
    const top = (kind: WallKind) => {
      const m = buildSolid(k, find(wallLevel(kind), "wall:w:0").spec);
      return Math.max(...m.positions.filter((_, i) => i % 3 === 2));
    };
    expect(top("half")).toBe(42);
    expect(top("railing")).toBe(38);
    expect(top("glazed")).toBe(96);
    const glass = find(wallLevel("glazed"), "wall:w:0:glass");
    expect(glass.glass).toBe(true);
    const pane = buildSolid(k, glass.spec);
    expect(area(pane, 0, (n) => (n[1] as number) > 0.99)).toBeCloseTo(240 * (96 - 7), 0);
    expect(levelPieces(wallLevel("divider"))).toEqual([]);
  });

  test("a door in a glass wall leaves a gap in its rails and glass", () => {
    const level = wallLevel("glazed");
    level.openings.o = {
      host: { wall: "w" },
      at: 120,
      width: 72,
      height: 80,
      sill: 0,
      type: "slidingGlass",
      hinge: "start",
      swing: "left",
    };
    const pane = buildSolid(k, find(level, "wall:w:0:glass").spec);
    const all = 240 * (96 - 7);
    expect(area(pane, 0, (n) => (n[1] as number) > 0.99)).toBeCloseTo(all - 72 * (80 - 3.5), 0);
  });

  test("no line is drawn where a wall just goes on past a partition", () => {
    const level = wallLevel("exterior");
    level.nodes.c = { x: 120, y: 0, on: "w" };
    level.nodes.d = { x: 120, y: 100 };
    level.walls.p = { a: "c", b: "d", kind: "interior", line: "center" };
    const first = buildSolid(k, find(level, "wall:w:0").spec);
    // Only the far end's two lines; at 120 there are none.
    expect(uprights(first)).toEqual([0, 0]);
    // A lower wall beyond does show its end.
    level.walls.w = { ...(level.walls.w as Level["walls"][string]) };
    const half: Level = {
      ...level,
      nodes: { a: { x: 0, y: 0 }, m: { x: 120, y: 0 }, b: { x: 240, y: 0 } },
      walls: {
        w: { a: "a", b: "m", kind: "interior", line: "center" },
        h: { a: "m", b: "b", kind: "half", line: "center" },
      },
    };
    expect(uprights(buildSolid(k, find(half, "wall:w:0").spec))).toEqual([0, 0, 120, 120]);
  });
});

describe("floors [LEVEL-06, LEVEL-10]", () => {
  test("every room has a slab at its height, and one open to below has none", () => {
    const d = demoHouse();
    const b = Object.values(Object.values(d.variants)[0]?.buildings ?? {})[0];
    const level = b?.levels[b.firstFloor] as Level;
    const rooms = levelPieces(level).filter((p) => p.id.startsWith("room:"));
    expect(rooms).toHaveLength(5);
    const [first] = Object.keys(level.rooms) as [string];
    const room = level.rooms[first] as Level["rooms"][string];
    const sunk = { ...level, rooms: { ...level.rooms, [first]: { ...room, floorOffset: -14 } } };
    expect(find(sunk, `room:${first}`).at[2]).toBe(-14);
    // Its walls go down with it.
    const low = levelPieces(sunk)
      .filter((p) => p.item?.kind === "wall")
      .map((p) => p.spec.prisms[0]?.z[0]);
    expect(low).toContain(-26);
    expect(low).toContain(-12);
    const open = { ...level, rooms: { ...level.rooms, [first]: { ...room, openToBelow: true } } };
    expect(find(open, `room:${first}`)).toBeUndefined();
  });
});

describe("doors and windows [OPEN-01]", () => {
  test("every kind makes solid parts within its hole and trim", () => {
    for (const type of OPENING_TYPES) {
      const { solid, glass } = unitSpec({ type, width: 48, height: 60, thickness: 7 });
      const m = buildSolid(k, solid);
      expect(volume(m)).toBeGreaterThan(100);
      for (let i = 0; i < m.positions.length; i += 3) {
        expect(Math.abs(m.positions[i] as number)).toBeLessThanOrEqual(24 + 3.25);
        expect(Math.abs(m.positions[i + 1] as number)).toBeLessThanOrEqual(3.5 + 0.75);
      }
      // The glass of a bay is in its own walls.
      const seeThrough = ![
        "hinged",
        "double",
        "pocket",
        "bifold",
        "garage",
        "cased",
        "bay",
      ].includes(type);
      expect(!!glass).toBe(seeThrough);
    }
  });

  test("equal ones have equal keys, so they share a mesh", () => {
    const level = wallLevel("exterior");
    for (const [id, at] of [
      ["a", 60],
      ["b", 160],
    ] as const)
      level.openings[id] = {
        host: { wall: "w" },
        at,
        width: 36,
        height: 48,
        sill: 32,
        type: "doubleHung",
        hinge: "start",
        swing: "left",
      };
    expect(find(level, "opening:a").key).toBe(find(level, "opening:b").key);
    expect(find(level, "opening:a").at).toEqual([60, 0, 32]);
  });
});
