/**
 * What each surface is and what it's painted (design §12) [COLOR-09, COLOR-10]. Pieces carry their
 * surfaces with the settings of the level. The scheme's come in only as they're drawn, so another
 * scheme changes no piece.
 */

import { ROLES } from "../data/looks.ts";
import { material, type PatternId } from "../data/materials.ts";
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
  kind: "wall" | "opening" | "stair" | "roof" | "dormer" | "chimney" | "platform" | "item";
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
  /** What it always looks like, with its pattern. */
  look?: Skin;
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

/** How a surface is drawn. */
export interface Skin {
  color: string;
  pattern?: PatternId;
  /** The other color of the pattern. */
  second?: string;
}

/** The finish itself, after looking up roles; none if there's no such thing. */
function resolved(f: Finish | undefined, look: Look): Finish | undefined {
  if (f?.kind !== "role") return f;
  const said = look.finishes[f.role];
  // A scheme's roles don't point at each other.
  return said?.kind === "role" ? undefined : said;
}

/** Darker, for the joints between boards. */
const dark = (hex: string, to = 0.66) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(Number.parseInt(hex.slice(i, i + 2), 16) * to)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** Without shadows between its parts. */
const SOFT: ReadonlySet<PatternId> = new Set(["stucco", "brick"]);

/**
 * One finish put on another. Paint on siding or brick changes its color and not what it is, and
 * another siding keeps the color.
 */
export function over(top: Finish | undefined, under: Finish | undefined): Finish | undefined {
  if (!top || !under) return top ?? under;
  if (top.kind === "paint" && under.kind === "material" && material(under.id)?.paint)
    return { ...under, color: top.color };
  if (top.kind === "material" && !top.color) {
    const m = material(top.id);
    const color = under.kind === "role" ? undefined : under.color;
    if (m?.paint && m.group === "siding" && color) return { ...top, color };
  }
  return top;
}

/** What something is made of before anything is said about it. */
export const usualFinish = (role: Role | undefined): Finish | undefined => {
  const id = role && ROLES[role].material;
  return id ? { kind: "material", id } : undefined;
};

/** Boards are for floors, and ceilings; a cabinet of the same wood has none. */
const BOARDS: readonly (Role | undefined)[] = ["floor", "wetFloor", "workFloor", "deck", "ceiling"];

function skinFor(f: Finish | undefined, look: Look, role?: Role): Skin | undefined {
  const r = resolved(f, look);
  if (r?.kind === "paint") {
    const color = look.colors[r.color]?.hex;
    return color ? { color } : undefined;
  }
  if (r?.kind === "material") {
    const m = material(r.id);
    if (!m) return undefined;
    const paint = r.color && m.paint ? look.colors[r.color]?.hex : undefined;
    if (paint)
      return m.pattern
        ? {
            color: paint,
            pattern: m.pattern,
            second: dark(paint, SOFT.has(m.pattern) ? 0.86 : 0.62),
          }
        : { color: paint };
    const pattern =
      m.pattern ?? (m.group === "wood" && BOARDS.includes(role) ? "planks" : undefined);
    return pattern
      ? { color: m.color, pattern, second: m.second ?? dark(m.color) }
      : { color: m.color };
  }
  return f?.kind === "role" ? usual(f.role, look) : undefined;
}

function usual(role: Role, look: Look): Skin {
  const { material: id, base } = ROLES[role];
  return (id ? skinFor({ kind: "material", id }, look, role) : undefined) ?? { color: base };
}

/** The color of a finish; none if its paint is gone. */
export const colorOf = (f: Finish | undefined, look: Look): string | undefined =>
  skinFor(f, look)?.color;

/** How a surface looks: by its own finish, its room's, the scheme's, or as usual. */
export function skinOf(s: Surface, look: Look, brush?: Finish): Skin {
  const { role, base } = s;
  if (s.look) return s.look;
  const own = role && base === ROLES[role].base ? usualFinish(role) : undefined;
  const scheme = over(role && resolved(look.finishes[role], look), own);
  const said = resolved(brush, look) ?? resolved(s.set, look);
  const skin =
    (said && skinFor(over(said, over(brush && resolved(s.set, look), scheme)), look, role)) ??
    skinFor(s.set, look, role) ??
    (role && look.finishes[role] && skinFor(scheme, look, role)) ??
    (role && base === ROLES[role].base ? usual(role, look) : { color: base });
  // A step is one board.
  return skin.pattern === "planks" && s.own?.kind === "stair" ? { color: skin.color } : skin;
}

export const surfaceColor = (s: Surface, look: Look): string => skinOf(s, look).color;
