/** Cabinet runs in 3-D: a piece for each cabinet, and one for the counter (design §9.5) [FIX-01]. */

import { APPLIANCES, CABINETS, CUSHION, takesCrown, USUAL_STYLE } from "../data/cabinets.ts";
import { SURFACES } from "../data/looks.ts";
import type { Board } from "../geometry/boards.ts";
import type { CabinetRun, CabinetStyle, Level } from "../model/types.ts";
import type { Beside } from "./beside.ts";
import { unitLook } from "./cabinetParts.ts";
import { boxHeight, isRun, onRun, placedUnits, roomUnder, runAxes } from "./cabinetRuns.ts";
import { counter, crown } from "./cabinetTops.ts";
import { fixed, type Surface, surface } from "./finishes.ts";
import { type Piece, piece, r3 } from "./pieces.ts";

export const styleOf = (
  r: Pick<CabinetRun, "style">,
  home: Beside["cabinets"],
  room?: { cabinets?: CabinetStyle | undefined },
): CabinetStyle => r.style ?? room?.cabinets ?? home ?? USUAL_STYLE;

export function* cabinetPieces(level: Level, beside: Beside): Generator<Piece> {
  for (const [id, r] of Object.entries(level.items)) {
    if (!isRun(r)) continue;
    const named = roomUnder(level, [r.x, r.y]);
    const floor = (named?.room.floorOffset ?? 0) + r.z;
    const { u } = runAxes(r);
    const angle = Math.atan2(u[1], u[0]);
    const data = CABINETS[r.kind];
    const height = r3(boxHeight(r));
    const style = styleOf(r, beside.cabinets, named?.room);
    const own = (key: string) => ({ kind: "item" as const, id, key, finishes: r.finishes });
    const role = r.kind === "island" ? "island" : "cabinet";
    const hardware = surface("hardware", own("hardware"), named);
    const appliance = surface("appliance", own("appliance"), named);
    const units = placedUnits(r);
    for (const { unit, x } of units) {
      const at = onRun(r, x, 0);
      // An appliance can be deeper than the cabinets: it stands out in front.
      const { content } = unit;
      const deep = content.kind === "appliance" ? APPLIANCES[content.type].depth : undefined;
      const { shape } = unit;
      const out = deep && deep > r.depth ? deep - r.depth : (shape?.depth ?? r.depth) - r.depth;
      const look = unitLook(unit, {
        kind: r.kind,
        width: r3(unit.width),
        height: shape?.height ?? height,
        depth: r3(r.depth + out),
        ...(shape ? { shape } : {}),
        z: r.z,
        style: unit.style ?? style,
        toe: data.toe,
      });
      const [px, py] = out ? onRun(r, x, -out) : at;
      const base = {
        item: { kind: "item", id } as const,
        at: [px, py, floor] as [number, number, number],
        angle,
      };
      const white = content.kind === "appliance" && ["washer", "dryer"].includes(content.type);
      const surfaces: Surface[] = [
        white ? fixed("#eef0f0") : surface(role, own(`unit/${unit.id}`), named),
        hardware,
        appliance,
        fixed(SURFACES.dark),
      ];
      if (look.boards.length)
        yield piece({
          ...base,
          id: `item:${id}:${unit.id}`,
          spec: { prisms: [], boards: look.boards },
          surfaces,
        });
      if (look.glass.length)
        yield piece({
          ...base,
          id: `item:${id}:${unit.id}:glass`,
          spec: { prisms: [], boards: look.glass },
          surfaces: [fixed(SURFACES.glass)],
          glass: true,
        });
    }
    if (style.crown && takesCrown(r.kind)) {
      const sweeps = crown(level, id, r, units, height);
      if (sweeps.length)
        yield piece({
          id: `item:${id}:crown`,
          item: { kind: "item", id },
          spec: { prisms: [], sweeps },
          at: [...onRun(r, 0, 0), floor],
          angle,
          surfaces: [surface(role, own("crown"), named)],
        });
    }
    if (r.kind === "seat") {
      const cushion: Board = {
        at: [0, 0],
        u: [1, 0],
        x: [0.25, r3(r.width - 0.25)],
        y: [-0.75, r3(r.depth - 0.25)],
        z: [height, height + CUSHION],
        slot: 0,
      };
      yield piece({
        id: `item:${id}:cushion`,
        item: { kind: "item", id },
        spec: { prisms: [], boards: [cushion] },
        at: [...onRun(r, 0, 0), floor],
        angle,
        surfaces: [surface("accent", own("cushion"), named)],
      });
    }
    if (!data.counter) continue;
    const top = counter(level, id, r, units);
    if (top.prisms.length)
      yield piece({
        id: `item:${id}:counter`,
        item: { kind: "item", id },
        spec: top,
        at: [...onRun(r, 0, 0), floor],
        angle,
        surfaces: [
          surface("counter", own("counter"), named),
          fixed(SURFACES.basin),
          hardware,
          fixed(SURFACES.dark),
        ],
      });
  }
}
