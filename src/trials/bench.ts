/** A site as large as NFR-02 asks for: 5 buildings, 100 rooms, 500 walls and 1,000 other items. */

import { newLevel } from "../model/factory.ts";
import type { Level } from "../model/types.ts";
import { type PathOp, type Prim, pathData, polygonOps } from "../plan/primitives.ts";

export interface BenchBuilding {
  id: string;
  level: Level;
  /** Doors, windows, cabinets and fixtures: drawings only, until the model has them. */
  items: Prim[];
}

const [COLS, ROWS] = [5, 4];
const [W, D] = [168, 156]; // rooms of 14 × 13 ft
export const BENCH = { buildings: 5, rooms: 100, walls: 500, items: 1000 };

/** 20 rooms in a grid: 49 walls between them, and 51 short ones standing off those. */
function building(index: number): BenchBuilding {
  const id = `b${index}`;
  const level = newLevel("First floor");
  const x0 = index * (COLS * W + 240);
  const node = (key: string, x: number, y: number, on?: string) => {
    level.nodes[key] ??= { x: x0 + x, y, ...(on ? { on } : {}) };
    return key;
  };
  const at = (c: number, r: number) => node(`n${c},${r}`, c * W, r * D);
  const add = (key: string, a: string, b: string, exterior: boolean) => {
    level.walls[key] = { a, b, kind: exterior ? "exterior" : "interior", line: "center" };
  };
  for (let r = 0; r <= ROWS; r++)
    for (let c = 0; c < COLS; c++) add(`h${c},${r}`, at(c, r), at(c + 1, r), r % ROWS === 0);
  for (let c = 0; c <= COLS; c++)
    for (let r = 0; r < ROWS; r++) add(`v${c},${r}`, at(c, r), at(c, r + 1), c % COLS === 0);
  let stubs = 0;
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      for (let k = 0; k < 3 && stubs < 51; k++, stubs++) {
        const [x, y] = [c * W + 40 + k * 45, r * D];
        const foot = node(`f${stubs}`, x, y, `h${c},${r}`);
        add(`s${stubs}`, foot, node(`t${stubs}`, x, y + 30), false);
      }
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      level.rooms[`r${c},${r}`] = {
        seed: { x: x0 + (c + 0.5) * W, y: (r + 0.6) * D },
        name: `Room ${r * COLS + c + 1}`,
        use: "other",
        ceilingShape: "flat",
        floorOffset: 0,
        openToBelow: false,
      };
  return { id, level, items: roomItems(id, x0) };
}

/** Ten items in each room: a door, two windows, and seven cabinets and fixtures. */
function roomItems(id: string, x0: number): Prim[] {
  const out: Prim[] = [];
  const box = (x: number, y: number, w: number, d: number) =>
    polygonOps([
      [x, y],
      [x + w, y],
      [x + w, y + d],
      [x, y + d],
    ]);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const [x, y] = [x0 + c * W, r * D];
      const push = (key: string, layer: Prim["layer"], style: Prim["style"], ops: PathOp[]) =>
        out.push({
          id: `${id}/item:${c},${r}:${key}`,
          layer,
          style,
          kind: "path",
          d: pathData(ops),
        });
      push("door", "openings", "line", [
        ["M", x + 6, y + 60],
        ["L", x + 36, y + 60],
        ["A", 30, true, x + 6, y + 90],
      ]);
      for (const k of [0, 1])
        push(`window${k}`, "openings", "thin", [
          ...box(x + 20 + k * 70, y + D - 3, 40, 6),
          ["M", x + 20 + k * 70, y + D],
          ["L", x + 60 + k * 70, y + D],
        ]);
      for (let k = 0; k < 7; k++)
        push(`cabinet${k}`, "items", "thin", [
          ...box(x + W - 30, y + 6 + k * 20, 24, 18),
          ["M", x + W - 30, y + 6 + k * 20],
          ["L", x + W - 6, y + 24 + k * 20],
        ]);
    }
  return out;
}

export const benchSite = (): BenchBuilding[] =>
  Array.from({ length: BENCH.buildings }, (_, i) => building(i));

/** The site with one inner corner of its first house moved, as when dragging a wall. */
export function moveCorner(site: BenchBuilding[], by: number): BenchBuilding[] {
  const [first, ...rest] = site as [BenchBuilding, ...BenchBuilding[]];
  const node = first.level.nodes["n2,2"] as { x: number; y: number };
  const nodes = { ...first.level.nodes, "n2,2": { x: node.x + by, y: node.y } };
  return [{ ...first, level: { ...first.level, nodes } }, ...rest];
}
