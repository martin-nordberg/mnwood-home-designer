/** What a click with the paint tool paints (design §10.6) [COLOR-03, COLOR-04, COLOR-08]. */

import { type PaintTarget, paint } from "../commands/finishes.ts";
import { ROLES } from "../data/looks.ts";
import { material } from "../data/materials.ts";
import { lookOf, type Skin, type Surface, skinOf, surfaceColor } from "../derive/finishes.ts";
import { colorLabel, customColor } from "../model/paint.ts";
import type { Finish, PaintColor, Variant } from "../model/types.ts";
import type { Session } from "./session.ts";

export interface Brush {
  /** None takes paint off again. */
  finish?: Finish;
  /** The paint, if the design may not have it yet. */
  color?: PaintColor;
}

/** "auto" is the room for walls, ceilings and floors, and the whole home for the rest. */
export const REACHES = ["auto", "surface", "room", "home"] as const;
export type Reach = (typeof REACHES)[number];

export interface Aim {
  surface: Surface;
  building: string;
  level: string;
}

/** The other way about, with Shift: a room's surface in the whole home, and trim in one room. */
export const widened = (reach: Reach, { surface }: Aim): Reach =>
  reach !== "auto" ? reach : surface.role && ROLES[surface.role].byRoom ? "home" : "room";

export function targetOf(
  { surface: s, building, level }: Aim,
  reach: Reach,
): PaintTarget | undefined {
  const { role, room, own } = s;
  if (!role) return undefined;
  const at = { building, level };
  const single = own ? ({ kind: "own", ...at, own } as const) : undefined;
  const inRoom = room ? ({ kind: "room", ...at, id: room, role } as const) : undefined;
  const home = { kind: "role", role } as const;
  switch (reach) {
    case "surface":
      return single ?? inRoom ?? home;
    case "room":
      return inRoom ?? home;
    case "home":
      return home;
    case "auto":
      // An accent wall is meant by itself.
      return (s.mine ? single : undefined) ?? (ROLES[role].byRoom ? inRoom : undefined) ?? home;
  }
}

/** Would painting this change that surface? */
export function covers(t: PaintTarget, s: Surface, at: { building: string; level: string }) {
  if (t.kind === "role")
    return s.set ? s.set.kind === "role" && s.set.role === t.role : s.role === t.role;
  if (at.building !== t.building) return false;
  if (t.kind === "room")
    return at.level === t.level && s.room === t.id && s.role === t.role && !s.mine;
  const { own } = s;
  const levels = !["wall", "opening", "item"].includes(t.own.kind);
  return (
    (levels || at.level === t.level) &&
    own?.kind === t.own.kind &&
    own.id === t.own.id &&
    own.key === t.own.key
  );
}

export function targetName(t: PaintTarget, v: Variant): string {
  if (t.kind === "own") return "only this surface";
  const what = ROLES[t.role].name.toLowerCase();
  if (t.kind === "role") return `${what} everywhere`;
  const room = v.buildings[t.building]?.levels[t.level]?.rooms[t.id];
  return `${what} in ${room?.name || "this room"}`;
}

export const finishName = (f: Finish | undefined, colors: Record<string, PaintColor>): string => {
  if (!f) return "Usual color";
  if (f.kind === "role") return ROLES[f.role].name;
  if (f.kind === "material") {
    const name = material(f.id)?.name ?? "Usual color";
    const c = f.color && colors[f.color];
    return c ? `${name}, ${colorLabel(c)}` : name;
  }
  const c = colors[f.color];
  return c ? colorLabel(c) : "Paint";
};

/** What a click would do here. */
export interface Trial {
  target: PaintTarget;
  covers(s: Surface, at: { building: string; level: string }): boolean;
  skin(s: Surface): Skin;
}

export interface Painter {
  trial(a: Aim, reach: Reach): Trial | undefined;
  click(a: Aim, reach: Reach): void;
}

export function createPainter(session: Session): Painter {
  const { store, ui, palettes } = session;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  return {
    trial(a, reach) {
      const brush = ui.brush();
      const target = brush && !ui.sampling() && targetOf(a, reach);
      if (!target) return undefined;
      const { colors } = store.current();
      const look = lookOf(
        variant(),
        brush.color ? { ...colors, [brush.color.id]: brush.color } : colors,
      );
      if (!brush.finish && target.kind === "role") delete look.finishes[target.role];
      return {
        target,
        covers: (s, at) => covers(target, s, at),
        skin: ({ base, role, own }) =>
          skinOf({ base, ...(role ? { role } : {}), ...(own ? { own } : {}) }, look, brush.finish),
      };
    },
    click(a, reach) {
      const { surface: s } = a;
      if (ui.sampling()) {
        ui.setSampling(false);
        const { finishes, colors } = lookOf(variant(), store.current().colors);
        const f = s.set ?? (s.role && finishes[s.role]);
        const color = f && "color" in f && f.color ? colors[f.color] : undefined;
        const plain = customColor(surfaceColor(s, { finishes, colors }));
        ui.setBrush(f ? { finish: f, ...(color ? { color } : {}) } : paintBrush(plain));
        return;
      }
      const brush = ui.brush();
      if (!brush) return ui.notify("Choose a color first, on the right.");
      const target = targetOf(a, reach);
      if (!target) return;
      const r = store.dispatch(paint, { targets: [target], ...brush });
      if (!r.ok) return ui.notify(r.error, "error");
      if (brush.color) palettes.used(brush.color);
    },
  };
}

export const paintBrush = (color: PaintColor): Brush => ({
  finish: { kind: "paint", color: color.id },
  color,
});
