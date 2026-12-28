/** A small two-story house with a garage, opened by `?demo=house`, to try the views with. */

import { newDesign, newLevel } from "../model/factory.ts";
import type { Building, Design, Level, RoomUse, Variant, WallKind } from "../model/types.ts";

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
  return l;
}

const shell = (w: number, d: number): Line[] => [
  [0, 0, w, 0, "exterior"],
  [w, 0, w, d, "exterior"],
  [w, d, 0, d, "exterior"],
  [0, d, 0, 0, "exterior"],
];

export function demoHouse(): Design {
  const design = newDesign("Sample house");
  const variant = design.variants[design.variantOrder[0] as string] as Variant;
  const [id] = variant.buildingOrder as [string];
  const house: Building = {
    name: "House",
    kind: "house",
    place: { x: 0, y: 0, angle: 0, floorZ: 0 },
    levels: {
      first: level(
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
      second: level(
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
    },
    levelOrder: ["first", "second"],
    firstFloor: "first",
  };
  const garage: Building = {
    name: "Garage",
    kind: "garage",
    place: { x: 54 * 12, y: 6 * 12, angle: 15, floorZ: -12 },
    levels: { first: level("First floor", shell(24, 22), [["Garage", "garage", 12, 11]]) },
    levelOrder: ["first"],
    firstFloor: "first",
  };
  variant.buildings = { [id]: house, garage };
  variant.buildingOrder = [id, "garage"];
  return design;
}
