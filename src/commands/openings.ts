/** Doors, windows and cased openings [OPEN-01 to OPEN-04]. */

import { openingKind, usualSize } from "../data/openings.ts";
import type { Opening, OpeningId, OpeningType } from "../model/types.ts";
import { defineCommand } from "./command.ts";
import { type At, levelIn, NO_LEVEL } from "./walls.ts";

const name = (t: OpeningType) => openingKind(t).name.toLowerCase();

export const addOpening = defineCommand<At & { opening: Opening; id?: OpeningId }>({
  id: "opening.add",
  label: (a) => `Add ${name(a.opening.type)}`,
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    const wall = level?.walls[a.opening.host.wall];
    if (!level || !wall) return NO_LEVEL;
    if (wall.kind === "divider") return { error: "A divider has no wall to put it in." };
    level.openings[a.id ?? ctx.newId()] = { ...a.opening, host: { ...a.opening.host } };
  },
});

export type OpeningChange = Partial<Omit<Opening, "host">> & { wall?: string };

export const updateOpening = defineCommand<
  At & { ids: OpeningId[]; change: OpeningChange; label?: string }
>({
  id: "opening.update",
  label: (a) => a.label ?? "Change opening",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    const { wall, ...change } = a.change;
    for (const id of a.ids) {
      const o = level.openings[id];
      if (!o) continue;
      if (change.type && change.type !== o.type) {
        // Another type comes in its own sizes.
        const kind = level.walls[o.host.wall]?.kind ?? "interior";
        Object.assign(o, usualSize(change.type, kind));
      }
      Object.assign(o, change);
      if (wall && level.walls[wall]) o.host.wall = wall;
    }
  },
});

/** Turns a door round: its hinges to the other jamb, or its swing to the other side. */
export const flipOpening = defineCommand<At & { ids: OpeningId[]; what: "hinge" | "swing" }>({
  id: "opening.flip",
  label: (a) => (a.what === "hinge" ? "Flip hinge side" : "Flip swing"),
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    for (const id of a.ids) {
      const o = level.openings[id];
      if (!o) continue;
      if (a.what === "hinge") o.hinge = o.hinge === "start" ? "end" : "start";
      else o.swing = o.swing === "left" ? "right" : "left";
    }
  },
});
