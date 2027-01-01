/** The list of rooms, areas and paint colors [OUT-03]. */

import { FIXTURES } from "../data/fixtures.ts";
import { floorRole, ROLES } from "../data/looks.ts";
import { material } from "../data/materials.ts";
import { openingKind } from "../data/openings.ts";
import { roomSize } from "../derive/dimensions.ts";
import { roomFloor } from "../derive/floorArea.ts";
import { levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { allRooms, suiteOf } from "../derive/suites.ts";
import { formatAbout } from "../model/format.ts";
import { colorLabel } from "../model/paint.ts";
import type { ColorId, Design, Finish, Role, Variant } from "../model/types.ts";

export interface RoomRow {
  building: string;
  level: string;
  room: string;
  size: string;
  /** Square feet; none if it's open to below. */
  area?: number;
  suite: string;
  walls: string;
  ceiling: string;
  trim: string;
  floor: string;
}
export interface ColorRow {
  name: string;
  hex: string;
  palette: string;
  where: string;
}
export interface RoomList {
  rooms: RoomRow[];
  total: number;
  colors: ColorRow[];
  /** The active ones: indoors and outdoors. */
  schemes: [string, string];
}

export function roomList(design: Design, v: Variant): RoomList {
  const { colors } = design;
  const active = (["interior", "exterior"] as const).map((side) => {
    const s = v.schemes[side];
    return s.schemes[s.active];
  });
  const [indoor, outdoor] = active;
  const scheme = { ...indoor?.finishes, ...outdoor?.finishes };
  const named = (f: Finish | undefined): string | undefined => {
    if (f?.kind === "role") return named(scheme[f.role]) ?? "Usual color";
    if (f?.kind === "material") {
      const c = f.color && colors[f.color];
      return [material(f.id)?.name, ...(c ? [colorLabel(c)] : [])].join(", ");
    }
    const c = f && colors[f.color];
    return c && colorLabel(c);
  };
  /** Where each color is, in the order it's found. */
  const used = new Map<ColorId, Set<string>>();
  const use = (f: Finish | undefined, where: string) => {
    const said = f?.kind === "role" ? scheme[f.role] : f;
    if (!said || !("color" in said) || !said.color || !colors[said.color]) return;
    used.set(said.color, (used.get(said.color) ?? new Set()).add(where));
  };
  for (const [role, f] of Object.entries(scheme)) use(f, ROLES[role as Role].name);

  const all = allRooms(v);
  const rooms = all.map(({ b, level: id, id: r, room }): RoomRow => {
    const level = b.levels[id];
    const area = level && roomAreas(level).get(r);
    const s = level && area && roomSize(levelGraph(level), area);
    const paint = (role: Role) => {
      const own = room.finishes?.[role];
      const usual = ROLES[role].material;
      return (
        named(own ?? scheme[role]) ?? (usual ? material(usual)?.name : undefined) ?? "Usual color"
      );
    };
    for (const [role, f] of Object.entries(room.finishes ?? {}))
      use(f, `${room.name} (${ROLES[role as Role].name.toLowerCase()})`);
    const suite = suiteOf(v, room);
    return {
      building: b.name,
      level: level?.name ?? "",
      room: room.name,
      size: s ? `${formatAbout(s.width)} × ${formatAbout(s.depth)}${s.max ? " max" : ""}` : "",
      ...(level && !room.openToBelow ? { area: roomFloor(level, r) / 144 } : {}),
      suite: suite === "shared" ? "Shared" : suite ? (v.suites?.[suite]?.name ?? "") : "",
      walls: paint("wall"),
      ceiling: paint("ceiling"),
      trim: paint("trim"),
      floor: paint(floorRole(room.use)),
    };
  });

  // Things that have a color of their own.
  for (const id of v.buildingOrder) {
    const b = v.buildings[id];
    if (!b) continue;
    const own = (list: Record<string, object>, name: (x: never) => string) => {
      for (const x of Object.values(list))
        for (const f of Object.values((x as { finishes?: Record<string, Finish> }).finishes ?? {}))
          use(f, name(x as never));
    };
    for (const l of Object.values(b.levels)) {
      own(l.walls, () => "Single walls");
      own(l.openings, (o: { type: Parameters<typeof openingKind>[0] }) => openingKind(o.type).name);
      own(l.items, (i: { type: string; kind: keyof typeof FIXTURES }) =>
        i.type === "fixture" ? FIXTURES[i.kind].name : "Single cabinets",
      );
    }
    own(b.stairs, () => "Stairs");
    own(b.roofs, () => "Single roofs");
    own(b.dormers, () => "Dormers");
    own(b.chimneys, () => "Chimneys");
    own(b.platforms, () => "Porches");
  }
  return {
    rooms,
    total: rooms.reduce((n, r) => n + (r.area ?? 0), 0),
    colors: [...used].flatMap(([id, where]) => {
      const c = colors[id];
      return c
        ? [{ name: colorLabel(c), hex: c.hex, palette: c.palette, where: [...where].join(", ") }]
        : [];
    }),
    schemes: [indoor?.name ?? "", outdoor?.name ?? ""],
  };
}

export const ROOM_COLUMNS = [
  ["building", "Building"],
  ["level", "Level"],
  ["room", "Room"],
  ["size", "Size"],
  ["area", "Area (sq ft)"],
  ["suite", "Suite"],
  ["walls", "Walls"],
  ["ceiling", "Ceiling"],
  ["trim", "Trim"],
  ["floor", "Floor"],
] as const satisfies readonly (readonly [keyof RoomRow, string])[];

export const cellOf = (r: RoomRow, key: keyof RoomRow): string =>
  key === "area" ? (r.area === undefined ? "" : String(Math.round(r.area))) : r[key];

const quoted = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);

/** For a spreadsheet: the rooms, and the colors below them. */
export function listCsv({ rooms, colors }: RoomList): string {
  const lines = [
    ROOM_COLUMNS.map(([, name]) => name),
    ...rooms.map((r) => ROOM_COLUMNS.map(([key]) => cellOf(r, key))),
    [],
    ["Color", "Hex", "Palette", "Where"],
    ...colors.map((c) => [c.name, c.hex, c.palette, c.where]),
  ];
  return lines.map((l) => `${l.map(quoted).join(",")}\r\n`).join("");
}
