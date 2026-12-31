/**
 * What each surface is and what it's painted (design §12) [COLOR-09, COLOR-10]. Pieces carry their
 * surfaces with the settings of the level. The scheme's come in only as they're drawn, so another
 * scheme changes no piece.
 */

import { ROLES } from "../data/looks.ts";
import type {
  ColorId,
  Finish,
  Finishes,
  PaintColor,
  Role,
  Room,
  SchemeSet,
  Variant,
} from "../model/types.ts";

/** One thing's own surface: where a finish just for it is kept. */
export interface Own {
  kind: "wall" | "opening" | "stair" | "roof" | "dormer" | "chimney";
  id: string;
  key: string;
}

export interface Surface {
  /** Its color without any setting. */
  base: string;
  /** Without a role it can't be painted: glass, and the cut tops of walls. */
  role?: Role;
  /** What the room or it itself says. */
  set?: Finish;
  /** It says so itself. */
  mine?: true;
  room?: string;
  own?: Own;
}

export const fixed = (base: string): Surface => ({ base });

/** A surface of a thing that may have finishes of its own, in a room or not. */
export function surface(
  role: Role,
  own?: Own & { finishes?: Record<string, Finish> | undefined },
  room?: { id: string; room: Room } | undefined,
  base: string = ROLES[role].base,
): Surface {
  const mine = own?.finishes?.[own.key];
  const set = mine ?? room?.room.finishes?.[role];
  return {
    base,
    role,
    ...(set ? { set } : {}),
    ...(mine ? { mine: true } : {}),
    ...(room ? { room: room.id } : {}),
    ...(own ? { own: { kind: own.kind, id: own.id, key: own.key } } : {}),
  };
}

/** What the active schemes say, and the colors they mean. */
export interface Look {
  finishes: Finishes;
  colors: Record<ColorId, PaintColor>;
}

export interface SchemeTrial {
  side: keyof Variant["schemes"];
  id: string;
}

/** With another scheme than the active one, if it's being tried out. */
export function lookOf(v: Variant, colors: Record<ColorId, PaintColor>, trial?: SchemeTrial): Look {
  const { interior, exterior } = v.schemes;
  const from = (side: SchemeTrial["side"], { schemes, active }: SchemeSet) =>
    schemes[trial?.side === side ? trial.id : active]?.finishes;
  return {
    finishes: {
      ...from("interior", interior),
      ...from("exterior", exterior),
    },
    colors,
  };
}

/** The color of a finish; none if its paint is gone. */
export function colorOf(f: Finish | undefined, look: Look): string | undefined {
  if (!f) return undefined;
  if (f.kind === "paint") return look.colors[f.color]?.hex;
  const said = look.finishes[f.role];
  // A scheme's roles don't point at each other.
  return (said?.kind === "role" ? undefined : colorOf(said, look)) ?? ROLES[f.role].base;
}

export const surfaceColor = (s: Surface, look: Look): string =>
  colorOf(s.set, look) ?? (s.role && colorOf(look.finishes[s.role], look)) ?? s.base;
