/** Baseboards, casings and crown [TRIM-01, TRIM-02]. */

import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { setTrim } from "../../src/commands/trim.ts";
import { BASES, CASINGS, CROWNS, PROFILES, TRIM_LIMITS } from "../../src/data/profiles.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import { levelGraph, roomAreas } from "../../src/derive/levelGraph.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { paths } from "../../src/derive/trim.ts";
import { type Sweep, sweepMesh } from "../../src/geometry/sweep.ts";
import type { Building, Level, TrimPart, Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

const trimOf = (level: Level, b?: Building) =>
  levelPieces(level, b ? besideLevel(b, b.firstFloor) : {}).filter((p) => p.id.startsWith("trim:"));
const length = (s: Sweep) =>
  s.path.reduce((sum, p, i) => {
    const q = s.path[i + 1] ?? (s.closed ? s.path[0] : undefined);
    return sum + (q ? Math.hypot(q[0] - p[0], q[1] - p[1]) : 0);
  }, 0);
/** Volume of a closed mesh; negative if it's inside out. */
const volume = (m: { positions: Float32Array }) => {
  let v = 0;
  for (let i = 0; i < m.positions.length; i += 9) {
    const [a, b, c, d, e, f, g, h, j] = m.positions.subarray(i, i + 9) as unknown as number[];
    v += (a as number) * ((e as number) * (j as number) - (f as number) * (h as number));
    v -= (b as number) * ((d as number) * (j as number) - (f as number) * (g as number));
    v += (c as number) * ((d as number) * (h as number) - (e as number) * (g as number));
  }
  return v / 6;
};

describe("profiles", () => {
  test("each goes up from its foot, and keeps to its size at both limits", () => {
    for (const [set, part, top] of [
      [BASES, "base", 1],
      [CROWNS, "crown", 0],
    ] as const)
      for (const p of Object.values(set))
        for (const size of TRIM_LIMITS[part]) {
          const line = p.outline(size);
          expect(line[0]?.[1]).toBeCloseTo(top ? 0 : -size);
          expect(line.at(-1)?.[1]).toBeCloseTo(top ? size : 0);
          line.slice(1).forEach(([, z], i) => {
            expect(z).toBeGreaterThanOrEqual((line[i]?.[1] as number) - 1e-9);
          });
          for (const [x] of line) expect(x).toBeGreaterThan(0);
        }
    for (const c of Object.values(CASINGS)) expect(c.rings.at(-1)?.[1]).toBe(1);
  });
});

describe("sweeps", () => {
  const profile = BASES.flat?.outline(4) as [number, number][];
  test("a mitered loop has the volume of its band, with every normal pointing out", () => {
    const path: [number, number][] = [
      [0, 0],
      [100, 0],
      [100, 80],
      [0, 80],
    ];
    const m = sweepMesh({ profile, path, closed: true, slot: 0 });
    expect(volume(m)).toBeCloseTo((100 * 80 - 98.75 * 78.75) * 4, 1);
    for (let i = 0; i < m.positions.length; i += 9) {
      const p = [...m.positions.subarray(i, i + 9)] as number[];
      const n = [...m.normals.subarray(i, i + 3)] as number[];
      const at = (j: number, x: number) => p[j * 3 + x] as number;
      const e = [0, 1, 2].map((x) => at(1, x) - at(0, x)) as [number, number, number];
      const f = [0, 1, 2].map((x) => at(2, x) - at(0, x)) as [number, number, number];
      const cross = [
        e[1] * f[2] - e[2] * f[1],
        e[2] * f[0] - e[0] * f[2],
        e[0] * f[1] - e[1] * f[0],
      ];
      expect(cross.reduce((s, c, x) => s + c * (n[x] as number), 0)).toBeGreaterThanOrEqual(0);
    }
  });
  test("one with ends is closed too, also around an outer corner", () => {
    for (const p of [...Object.values(BASES), ...Object.values(CROWNS)]) {
      const line = p.outline(5);
      const m = sweepMesh({
        profile: line,
        path: [
          [0, 0],
          [50, 0],
          [50, -40],
        ],
        closed: false,
        slot: 0,
      });
      let area = 0;
      line.slice(1).forEach(([x, z], i) => {
        const [x0, z0] = line[i] as [number, number];
        area += ((x + x0) / 2) * (z - z0);
      });
      expect(volume(m)).toBeGreaterThan(area * 90);
      expect(volume(m)).toBeLessThan(area * 96);
    }
  });
});

describe("trim around rooms [TRIM-02]", () => {
  test("a room without a door has a closed loop of baseboard inside its walls", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [12, 10]);
    const [p] = trimOf(d.level());
    const sweeps = p?.spec.sweeps ?? [];
    expect(sweeps).toHaveLength(1);
    expect(sweeps[0]?.closed).toBe(true);
    const inside = levelGraph(d.level()).rooms[0]?.polygon as [number, number][];
    expect(sweeps[0]?.path).toHaveLength(inside.length);
  });

  test("it stops at the casings of doors, at stairs, and not at windows", () => {
    const b = (Object.values(demoHouse().variants)[0] as Variant).buildings;
    const house = Object.values(b)[0] as Building;
    const level = house.levels[house.firstFloor] as Level;
    const areas = roomAreas(level);
    for (const p of trimOf(level, house)) {
      const id = p.item?.id as string;
      const area = areas.get(id);
      if (!area) throw new Error("no room");
      const around = [area.polygon, ...area.holes].reduce(
        (sum, points) => sum + length({ profile: [], path: points, closed: true, slot: 0 }),
        0,
      );
      const graph = levelGraph(level);
      let doors = 0;
      for (const o of Object.values(level.openings)) {
        const s = graph.segments.find(
          (x) => x.wall === o.host.wall && o.at > x.start && o.at < x.end,
        );
        const here = s && [s.leftRoom, s.rightRoom].some((i) => graph.rooms[i] === area);
        if (here && o.sill === 0) doors += o.width + 7;
      }
      const base = (p.spec.sweeps ?? []).reduce((sum, s) => sum + length(s), 0);
      if (level.rooms[id]?.name === "Hall") expect(base).toBeLessThan(around - doors - 36);
      else expect(base).toBeCloseTo(around - doors, 0);
    }
  });

  test("a home's choice and a room's own, and back to the home's", () => {
    const d = drive(demoHouse());
    const { store, place } = d.session;
    const { buildingId: building, levelId } = place() as { buildingId: string; levelId: string };
    const [id] = Object.entries(d.level().rooms).find(([, r]) => r.name === "Kitchen") as [
      string,
      unknown,
    ];
    const run = (
      part: TrimPart,
      choice: { profile: string; size: number } | undefined,
      room?: string,
    ) =>
      store.dispatch(setTrim, {
        building,
        part,
        ...(choice ? { choice } : {}),
        ...(room ? { room: { level: levelId, id: room } } : {}),
      }).ok;
    const house = () =>
      (Object.values(store.current().variants)[0] as Variant).buildings[building] as Building;
    const tops = (room: string) => {
      const p = trimOf(d.level(), house()).find((x) => x.item?.id === room);
      return Math.max(0, ...(p?.spec.sweeps ?? []).flatMap((s) => s.profile.map((q) => q[1])));
    };
    expect(tops(id)).toBe(5.25);
    expect(run("crown", { profile: "cove", size: 4 })).toBe(true);
    expect(tops(id)).toBeCloseTo(95.9);
    expect(run("crown", { profile: "none", size: 4 }, id)).toBe(true);
    expect(run("base", { profile: "flat", size: 7 }, id)).toBe(true);
    expect(tops(id)).toBe(7);
    expect(run("crown", undefined, id)).toBe(true);
    expect(tops(id)).toBeCloseTo(95.9);
    expect(run("base", { profile: "flat", size: 40 })).toBe(false);
    expect(run("base", { profile: "gold", size: 4 })).toBe(false);
  });

  test("a stretch that comes back to its start around corners is one path", () => {
    const s = (a: [number, number], u: [number, number], to: number) => ({
      a,
      u,
      from: 0,
      to,
      wall: "w",
    });
    const loop = [
      s([0, 0], [1, 0], 10),
      s([10, 0], [0, 1], 10),
      s([10, 10], [-1, 0], 10),
      s([0, 10], [0, -1], 10),
    ];
    expect(paths([loop])).toEqual([
      {
        closed: true,
        points: [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
        ],
      },
    ]);
    const broken = [{ ...(loop[0] as (typeof loop)[0]), from: 4 }, ...loop.slice(1)];
    // It ends at the corner where the first one no longer starts.
    expect(paths([broken])[0]).toMatchObject({ closed: false });
    const start = loop[0] as (typeof loop)[0];
    const middle = [{ ...start, to: 4 }, { ...start, from: 6 }, ...loop.slice(1)];
    const [one, ...more] = paths([middle]);
    expect(more).toEqual([]);
    expect([one?.points[0], one?.points.at(-1)]).toEqual([
      [6, 0],
      [4, 0],
    ]);
  });

  test("every profile has a name to choose", () => {
    for (const set of Object.values(PROFILES))
      expect(new Set(Object.values(set).map((p) => p.name)).size).toBe(Object.keys(set).length);
  });
});
