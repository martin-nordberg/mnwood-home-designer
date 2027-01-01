/** A small two-story house with a garage, opened by `?demo=house`, to try the views with. */

import { tidyNodes } from "../commands/walls.ts";
import { usualStyle } from "../data/openingStyles.ts";
import { usualSize } from "../data/openings.ts";
import { newDesign, newLevel } from "../model/factory.ts";
import type {
  Building,
  Design,
  Level,
  OpeningType,
  Roof,
  RoomUse,
  Variant,
  WallKind,
} from "../model/types.ts";

type Line = [x1: number, y1: number, x2: number, y2: number, kind?: WallKind];

/** Walls by their ends, in feet. Ends in the same place share a node. */
function level(name: string, lines: Line[], rooms: [string, RoomUse, number, number][]): Level {
  const l = newLevel(name);
  const node = (x: number, y: number) => {
    const id = `n${x},${y}`;
    l.nodes[id] = { x: x * 12, y: y * 12 };
    return id;
  };
  for (const [i, [x1, y1, x2, y2, kind = "interior"]] of lines.entries())
    l.walls[`w${i + 1}`] = { a: node(x1, y1), b: node(x2, y2), kind, line: "center" };
  for (const [i, [room, use, x, y]] of rooms.entries())
    l.rooms[`r${i + 1}`] = {
      seed: { x: x * 12, y: y * 12 },
      name: room,
      use,
      ceilingShape: "flat",
      floorOffset: 0,
      openToBelow: false,
    };
  tidyNodes(l);
  return l;
}

const shell = (w: number, d: number): Line[] => [
  [0, 0, w, 0, "exterior"],
  [w, 0, w, d, "exterior"],
  [w, d, 0, d, "exterior"],
  [0, d, 0, 0, "exterior"],
];

/** Doors and windows: the wall's number, feet along it, and the type. */
type Hole = [wall: number, at: number, type: OpeningType, hinge?: "end", swing?: "right"];

function withOpenings(l: Level, holes: Hole[]): Level {
  for (const [i, [wall, at, type, hinge, swing]] of holes.entries()) {
    const kind = l.walls[`w${wall}`]?.kind ?? "interior";
    const style = usualStyle(type);
    l.openings[`o${i + 1}`] = {
      host: { wall: `w${wall}` },
      at: at * 12,
      ...usualSize(type, kind),
      type,
      hinge: hinge ?? "start",
      swing: swing ?? "left",
      ...(style ? { style } : {}),
    };
  }
  return l;
}

/** Over the walls around a point, in feet, with gables on some of them. */
const gabled = (on: string, x: number, y: number, ends: string[]): Roof => ({
  name: "Roof",
  level: on,
  outline: { seed: { x: x * 12, y: y * 12 } },
  pitch: 6,
  overhang: 12,
  levelEaves: true,
  thickness: 9,
  raise: 0,
  kind: "solid",
  edges: Object.fromEntries(ends.map((w) => [w, { type: "gable" }])),
});

export function demoHouse(): Design {
  const design = newDesign("Sample house");
  const variant = design.variants[design.variantOrder[0] as string] as Variant;
  const [id] = variant.buildingOrder as [string];
  const house: Building = {
    name: "House",
    kind: "house",
    place: { x: 0, y: 0, angle: 0, floorZ: 0 },
    levels: {
      first: withOpenings(
        level(
          "First floor",
          [...shell(40, 28), [16, 0, 16, 28], [24, 0, 24, 28], [0, 14, 16, 14], [24, 12, 40, 12]],
          [
            ["Living room", "living", 8, 7],
            ["Dining room", "dining", 8, 21],
            ["Hall", "hall", 20, 14],
            ["Study", "office", 32, 6],
            ["Kitchen", "kitchen", 32, 20],
          ],
        ),
        [
          [1, 20, "hinged"],
          [1, 5, "doubleHung", undefined, "right"],
          [1, 11, "doubleHung", undefined, "right"],
          [1, 32, "doubleHung", undefined, "right"],
          [2, 6, "doubleHung", undefined, "right"],
          [2, 20, "slidingGlass"],
          [3, 8, "casement", undefined, "right"],
          [4, 7, "fixed", undefined, "right"],
          [4, 21, "doubleHung", undefined, "right"],
          [5, 7, "cased"],
          [5, 21, "double"],
          [6, 9, "hinged", undefined, "right"],
          [6, 24, "pocket"],
          [8, 8, "bifold"],
        ],
      ),
      second: withOpenings(
        level(
          "Second floor",
          [...shell(40, 28), [16, 0, 16, 28], [24, 0, 24, 28], [0, 14, 16, 14], [24, 18, 40, 18]],
          [
            ["Bedroom 2", "bedroom", 8, 7],
            ["Bedroom 3", "bedroom", 8, 21],
            ["Landing", "hall", 20, 14],
            ["Main bedroom", "bedroom", 32, 9],
            ["Bath", "bath", 32, 23],
          ],
        ),
        [
          [1, 8, "doubleHung", undefined, "right"],
          [1, 32, "doubleHung", undefined, "right"],
          [2, 9, "doubleHung", undefined, "right"],
          [3, 8, "casement", undefined, "right"],
          [3, 32, "doubleHung", undefined, "right"],
          [5, 11, "hinged"],
          [5, 17, "hinged"],
          [6, 5, "hinged", "end", "right"],
          [6, 25, "hinged", undefined, "right"],
        ],
      ),
    },
    levelOrder: ["first", "second"],
    firstFloor: "first",
    stairs: {
      main: {
        from: "first",
        shape: "straight",
        turn: "left",
        x: 20 * 12 + 27.75,
        y: 10 * 12,
        angle: 90,
        width: 36,
        tread: 10,
        sides: { left: "auto", right: "auto" },
      },
    },
    roofs: { main: gabled("second", 20, 14, ["w2", "w4"]) },
    dormers: {},
    chimneys: {},
    platforms: {},
  };
  const garage: Building = {
    name: "Garage",
    kind: "garage",
    place: { x: 54 * 12, y: 6 * 12, angle: 15, floorZ: -12 },
    levels: {
      first: withOpenings(level("First floor", shell(24, 22), [["Garage", "garage", 12, 11]]), [
        [1, 12, "garage"],
        [2, 11, "slider", undefined, "right"],
        [4, 4, "hinged"],
      ]),
    },
    levelOrder: ["first"],
    firstFloor: "first",
    stairs: {},
    roofs: { main: gabled("first", 12, 11, ["w1", "w3"]) },
    dormers: {},
    chimneys: {},
    platforms: {},
  };
  variant.buildings = { [id]: house, garage };
  variant.buildingOrder = [id, "garage"];
  return design;
}
