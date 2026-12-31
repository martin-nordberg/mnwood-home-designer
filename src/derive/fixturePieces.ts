/** Fixtures in 3-D (design §9.6) [FIX-03 to FIX-06, FIX-09]. */

import { SURFACES } from "../data/looks.ts";
import type { Fixture, Level, Role } from "../model/types.ts";
import { roomUnder } from "./cabinetRuns.ts";
import { fixed, type Surface, surface } from "./finishes.ts";
import { fixtureLook, PARTS, type Part } from "./fixtureParts.ts";
import { itemCorners } from "./items.ts";
import { type Piece, piece, r3 } from "./pieces.ts";

const FIXED: Partial<Record<Part, string>> = {
  dark: SURFACES.dark,
  white: SURFACES.basin,
  glass: SURFACES.glass,
  water: "#8f9ba1",
  wood: "#8a6a48",
};
const ROLE: Partial<Record<Part, Role>> = {
  trim: "trim",
  metal: "hardware",
  stone: "counter",
};
const FIREPLACES: readonly string[] = ["fireplace", "mantel", "woodStove"];

export function* fixturePieces(level: Level): Generator<Piece> {
  for (const [id, f] of Object.entries(level.items)) {
    if (f.type !== "fixture") continue;
    const named = roomUnder(level, [f.x, f.y]);
    const look = fixtureLook(f.kind, r3(f.width), r3(f.depth), r3(f.height));
    const [corner] = itemCorners(f);
    if (!corner) continue;
    const main: Role = FIREPLACES.includes(f.kind) ? "fireplace" : "appliance";
    const surfaces = PARTS.map((p): Surface => {
      const color = FIXED[p];
      if (color) return fixed(color);
      const own = { kind: "item" as const, id, key: p, finishes: f.finishes };
      return surface(ROLE[p] ?? main, own, named);
    });
    const at: [number, number, number] = [...corner, (named?.room.floorOffset ?? 0) + f.z];
    const base = { item: { kind: "item", id } as const, at, angle: (f.angle * Math.PI) / 180 };
    const { prisms, boards, glass } = look;
    if (prisms.length || boards.length)
      yield piece({ ...base, id: `item:${id}`, spec: { prisms, boards }, surfaces });
    if (glass.length)
      yield piece({
        ...base,
        id: `item:${id}:glass`,
        spec: { prisms: [], boards: glass },
        surfaces: [fixed(SURFACES.glass)],
        glass: true,
      });
  }
}

/** How the parts of a fixture that can be painted are called. */
export function paintable(f: Fixture): [Part, string, Role][] {
  const { prisms, boards } = fixtureLook(f.kind, f.width, f.depth, f.height);
  const used = new Set([...prisms, ...boards].map((x) => PARTS[x.slot]));
  const fire = FIREPLACES.includes(f.kind);
  return (
    [
      ["body", fire ? "Fireplace" : "Color", fire ? "fireplace" : "appliance"],
      ["trim", fire ? "Mantel" : "Trim", "trim"],
      ["stone", fire ? "Hearth" : "Stone", "counter"],
      ["metal", "Metal", "hardware"],
    ] as [Part, string, Role][]
  ).filter(([p]) => used.has(p));
}
