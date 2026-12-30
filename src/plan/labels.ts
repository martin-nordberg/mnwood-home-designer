/** Room labels and dimensions as drawn parts [DIM-01, DIM-02]. */

import type { Dim } from "../derive/dimensions.ts";
import { roomSize } from "../derive/dimensions.ts";
import { inArea } from "../derive/levelGraph.ts";
import { acrossRoom } from "../derive/roomSides.ts";
import type { P2, RoomArea, WallGraph } from "../derive/wallGraph.ts";
import { formatAbout, formatArea, formatLength } from "../model/format.ts";
import type { DimChange, Item, ManualDim, Note, Room } from "../model/types.ts";

export type LabelPart = "name" | "size" | "area";

export interface RoomLabel {
  at: P2;
  lines: [part: LabelPart, text: string][];
  /** Of the usual text size. */
  scale: number;
  /** Reads upward, for a narrow room. */
  upright: boolean;
  /** To the room, from a label that was moved out of it. */
  leader?: [P2, P2];
}

/** A letter's usual width, and a line's height, for the text size. */
const LETTER = 0.56;
const LINE = 1.25;
const SCALES = [1, 0.85, 0.7];

export function sizeText(graph: WallGraph, area: RoomArea): string {
  const { width, depth, max } = roomSize(graph, area);
  return `${formatAbout(width)} × ${formatAbout(depth)}${max ? " max" : ""}`;
}

/**
 * What fits in the room: first the text gets smaller, then the size goes, and then the area.
 * `text` is the text size in inches of the building.
 */
export function roomLabel(
  graph: WallGraph,
  room: Room,
  area: RoomArea,
  text: number,
  sizes: boolean,
  change?: DimChange,
  usable?: number,
): RoomLabel | undefined {
  if (change?.hidden) return undefined;
  const at: P2 = [room.seed.x + (change?.dx ?? 0), room.seed.y + (change?.dy ?? 0)];
  const name: RoomLabel["lines"][number] = ["name", room.name];
  const floorText = room.openToBelow
    ? "Open to below"
    : usable === undefined
      ? formatArea(area.area)
      : `${formatArea(usable)} usable`;
  const full: RoomLabel["lines"] = [
    name,
    ...(sizes ? [["size", sizeText(graph, area)] as RoomLabel["lines"][number]] : []),
    ["area", floorText],
  ];
  if (!inArea(at, area))
    return {
      at,
      lines: full,
      scale: 0.85,
      upright: false,
      leader: [at, [room.seed.x, room.seed.y]],
    };
  const reach = (u: P2) => {
    const p = acrossRoom(area, at, u);
    return p ? Math.hypot(p[0] - at[0], p[1] - at[1]) : 0;
  };
  const wide = 2 * Math.min(reach([1, 0]), reach([-1, 0]));
  const high = 2 * Math.min(reach([0, 1]), reach([0, -1]));
  const choices: RoomLabel["lines"][] = [full, [name, ["area", floorText]], [name]];
  for (const lines of choices) {
    const long = Math.max(...lines.map(([, t]) => t.length)) * LETTER * text;
    const tall = lines.length * LINE * text;
    for (const scale of SCALES)
      for (const upright of [false, true]) {
        const [w, h] = upright ? [tall, long] : [long, tall];
        if (w * scale < wide && h * scale < high) return { at, lines, scale, upright };
      }
  }
  return { at, lines: [name], scale: 0.7, upright: high > wide };
}

/** The key a room's label is stored under. */
export const labelKey = (room: string) => `room:${room}`;

/** How much room a label takes. */
export function labelBox(l: RoomLabel, text: number): { width: number; height: number } {
  const long = Math.max(...l.lines.map(([, t]) => t.length)) * LETTER * text * l.scale;
  const tall = l.lines.length * LINE * text * l.scale;
  return l.upright ? { width: tall, height: long } : { width: long, height: tall };
}

/** A dimension's lines: the line itself with its slashes, and up to it from the house. */
export function dimLines(
  d: Pick<Dim, "a" | "b" | "from">,
  unit: number,
): { line: [P2, P2][]; ext: [P2, P2][] } {
  const l = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]);
  const u: P2 = [(d.b[0] - d.a[0]) / l, (d.b[1] - d.a[1]) / l];
  const t = 4 * unit;
  const slash = (p: P2): [P2, P2] => [
    [p[0] - (u[0] - u[1]) * t, p[1] - (u[1] + u[0]) * t],
    [p[0] + (u[0] - u[1]) * t, p[1] + (u[1] + u[0]) * t],
  ];
  const ext = d.from.map((p, i): [P2, P2] => {
    const q = i ? d.b : d.a;
    const h = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const e: P2 = h ? [(q[0] - p[0]) / h, (q[1] - p[1]) / h] : [0, 0];
    const gap = Math.min(h, 5 * unit);
    return [
      [p[0] + e[0] * gap, p[1] + e[1] * gap],
      [q[0] + e[0] * 4 * unit, q[1] + e[1] * 4 * unit],
    ];
  });
  return { line: [[d.a, d.b], slash(d.a), slash(d.b)], ext };
}

/** One of the user's own, with its line where it was put. */
export function manualLine(d: ManualDim): Pick<Dim, "a" | "b" | "from" | "value"> {
  const [p, q]: [P2, P2] = [
    [d.a.x, d.a.y],
    [d.b.x, d.b.y],
  ];
  const value = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const n: P2 = value
    ? [(-(q[1] - p[1]) / value) * d.off, ((q[0] - p[0]) / value) * d.off]
    : [0, 0];
  return {
    a: [p[0] + n[0], p[1] + n[1]],
    b: [q[0] + n[0], q[1] + n[1]],
    from: [p, q],
    value,
  };
}

/** Where its text goes: above the line, or left of an upright one. */
export const dimMiddle = (d: Pick<Dim, "a" | "b">): P2 => [
  (d.a[0] + d.b[0]) / 2,
  (d.a[1] + d.b[1]) / 2,
];

/** How much room a note takes. */
export function noteBox(n: Note, text: number): { width: number; height: number } {
  const lines = n.text.split("\n");
  return {
    width: Math.max(2, ...lines.map((l) => l.length)) * LETTER * text,
    height: lines.length * LINE * text,
  };
}

export const itemSize = (i: Pick<Item, "width" | "depth">) =>
  `${formatLength(i.width, "inches")} × ${formatLength(i.depth, "inches")}`;

/**
 * What fits on a size rectangle: its name and size, or less. A name on two lines saves width.
 * The text runs along the longer side if it has to.
 */
export function itemLabel(
  i: Item,
  text: number,
  sizes: boolean,
): { lines: string[]; scale: number; angle: number } | undefined {
  const name = i.name.trim();
  const words = name.split(/\s+/);
  const half = Math.ceil(words.length / 2);
  const broken =
    words.length > 1 ? [words.slice(0, half).join(" "), words.slice(half).join(" ")] : [name];
  const size = itemSize(i);
  const choices = [
    ...(sizes ? [[name, size].filter(Boolean), [...broken, size].filter(Boolean)] : []),
    ...(name ? [[name], broken] : []),
  ];
  for (const lines of choices)
    for (const scale of [0.85, 0.7])
      for (const [wide, high, angle] of [
        [i.width, i.depth, i.angle],
        [i.depth, i.width, i.angle + 90],
      ] as const) {
        const long = Math.max(...lines.map((l) => l.length)) * LETTER * text * scale;
        if (long < wide && lines.length * LINE * text * scale < high)
          return { lines, scale, angle: angle % 360 };
      }
  return undefined;
}
