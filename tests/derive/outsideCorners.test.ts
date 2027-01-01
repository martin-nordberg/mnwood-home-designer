/** Corners that stick out into a room: mitered walls, with trim all the way around. */

import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { levelGraph } from "../../src/derive/levelGraph.ts";
import { paths, stretches, trimPieces } from "../../src/derive/trim.ts";
import type { Level, Wall } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

type Kind = "interior" | "exterior";
type Line = NonNullable<Wall["line"]>;
interface Corner {
  kinds?: [Kind, Kind];
  lines?: [Line, Line];
  /** How far each of its walls stops short of the other's line; less than 0 is too far. */
  short?: [number, number];
  /** Another wall goes on from the corner. */
  third?: boolean;
  /** Drawn the other way around. */
  turned?: boolean;
}
/** A room of 20 × 16 ft with a closet in a corner of it. */
function closet({ kinds, lines, short, third, turned }: Corner): Level {
  const level = { name: "", nodes: {}, walls: {}, openings: {}, rooms: {}, items: {} };
  const nodes: Level["nodes"] = level.nodes;
  const walls: Level["walls"] = level.walls;
  const node = (x: number, y: number) => {
    nodes[`${x},${y}`] = { x, y };
    return `${x},${y}`;
  };
  const wall = (id: string, a: string, b: string, kind: Kind, line: Line = "center") => {
    walls[id] = { a, b, kind, line };
  };
  const [p, q, r, s] = [node(0, 0), node(240, 0), node(240, 192), node(0, 192)];
  wall("south", p, q, "exterior");
  wall("east", q, r, "exterior");
  wall("north", r, s, "exterior");
  wall("west", s, p, "exterior");
  const [dy, dx] = short ?? [0, 0];
  const [top, foot] = [node(144, 192), node(144, 120 + dy)];
  const [a, b] = turned ? [foot, top] : [top, foot];
  wall("up", a, b, kinds?.[0] ?? "interior", lines?.[0]);
  wall("across", node(144 + dx, 120), node(240, 120), kinds?.[1] ?? "interior", lines?.[1]);
  if (third) wall("third", node(144, 120), node(144, 0), "interior");
  return level as unknown as Level;
}
/** How much of the edges of all rooms has no trim. */
function bare(level: Level): number {
  let sum = 0;
  for (const area of levelGraph(level).rooms) {
    const loops = stretches(level, area, { z: [0, 5], wall: () => true, clear: () => undefined });
    [area.polygon, ...area.holes].forEach((loop, i) => {
      loop.forEach((p, k) => {
        const q = loop[(k + 1) % loop.length] ?? p;
        sum += Math.hypot(q[0] - p[0], q[1] - p[1]);
      });
      for (const s of loops[i] ?? []) sum -= s.to - s.from;
    });
  }
  return sum;
}
const round = (ps: readonly (readonly [number, number])[]) =>
  ps.map((p) => p.map((v) => Math.round(v * 100) / 100));
const outline = (level: Level, wall: string) =>
  round(levelGraph(level).segments.find((s) => s.wall === wall)?.polygon ?? []);

describe("corners that stick out into a room [WALL-09, TRIM-02]", () => {
  test("walls that nearly meet make the same mitered corner as walls that do", () => {
    const exact = closet({});
    for (const a of [-3, -2.25, -1, 0, 1, 2.25])
      for (const b of [-3, -2.25, -1, 0, 1, 2.25])
        for (const turned of [false, true]) {
          const level = closet({ short: [a, b], turned });
          expect(levelGraph(level).rooms).toHaveLength(2);
          for (const w of ["up", "across"])
            expect(new Set(outline(level, w).map(String))).toEqual(
              new Set(outline(exact, w).map(String)),
            );
        }
  });

  test("a wall that stops inside another one's body meets it; one that stops before it doesn't", () => {
    const level = closet({});
    const meets = (x: number) => {
      const nodes = { ...level.nodes, in: { x, y: 60 }, far: { x: 100, y: 60 } };
      const loose = { a: "far", b: "in", kind: "interior", line: "center" } as Wall;
      const g = levelGraph({ ...level, nodes, walls: { ...level.walls, loose } });
      return g.segments.find((s) => s.wall === "loose")?.to[0];
    };
    // The east wall's inside face is at 236.5.
    expect(meets(237)).toBe(240);
    expect(meets(243)).toBe(240);
    expect(meets(235)).toBe(235);
  });

  test("an opening stays where it is when its wall's end moves", () => {
    const level = closet({ short: [2, 0], turned: true });
    const s = levelGraph(level).segments.find((x) => x.wall === "up");
    // Distances are still from the wall's own first node.
    expect(s?.start).toBeCloseTo(-2);
    expect(s?.end).toBeCloseTo(70);
  });

  test("there's trim all the way around, also on a step where a thicker wall ends", () => {
    const kinds: [Kind, Kind][] = [
      ["interior", "interior"],
      ["interior", "exterior"],
      ["exterior", "interior"],
      ["exterior", "exterior"],
    ];
    const all: Line[] = ["center", "left", "right"];
    for (const k of kinds)
      for (const a of all)
        for (const b of all)
          for (const third of [false, true])
            for (const short of [
              [0, 0],
              [-1, 0],
              [0, -2.25],
              [2.25, -6],
              [-6, 3.5],
            ] as [number, number][]) {
              const level = closet({ kinds: k, lines: [a, b], third, short });
              expect(Math.abs(bare(level))).toBeLessThan(0.2);
            }
  });

  test("a visible stub has trim around it too", () => {
    const level = closet({ short: [-12, 0] });
    expect(Math.abs(bare(level))).toBeLessThan(0.2);
    const [big] = levelGraph(level).rooms.toSorted((a, b) => b.area - a.area);
    const loops =
      big && stretches(level, big, { z: [0, 5], wall: () => true, clear: () => undefined });
    expect(paths(loops ?? [])).toMatchObject([{ closed: true }]);
  });

  test("walls drawn one at a time by their inside faces: mitered, with closed baseboards", () => {
    const d = drive();
    d.session.ui.setDrawing({ line: "inside" });
    d.use("room");
    d.drag([0, 0], [20, 16]);
    d.session.ui.setDrawing({ kind: "interior" });
    flush();
    d.use("wall");
    d.drag([12, 16], [12, 10]);
    d.drag([20, 10], [12, 10]);
    const sweeps = [...trimPieces(d.level(), {})].flatMap((p) => p.spec.sweeps ?? []);
    expect(sweeps.map((s) => [s.closed, s.path.length])).toEqual([
      [true, 6],
      [true, 4],
    ]);
  });
});
