/** Room labels and dimensions as drawn parts [DIM-01, DIM-02]. */

import type { Dim } from "../derive/dimensions.ts";
import { roomSize } from "../derive/dimensions.ts";
import { roomFloor } from "../derive/floorArea.ts";
import { inArea } from "../derive/levelGraph.ts";
import { acrossRoom } from "../derive/roomSides.ts";
import type { P2, RoomArea, WallGraph } from "../derive/wallGraph.ts";
import { formatAbout, formatArea, formatLength } from "../model/format.ts";
import type { DimChange, Item, Level, ManualDim, Note, Room } from "../model/types.ts";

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

export interface LabelOptions {
  /** In an attic, the area with enough headroom. */
  usable?: number;
  /** The room's floor, if there's more than inside its walls. */
  floor?: number;
  /** Convex outlines to keep clear of. */
  blocks?: readonly P2[][];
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
  { usable, floor = area.area, blocks = [] }: LabelOptions = {},
): RoomLabel | undefined {
  if (change?.hidden) return undefined;
  const at: P2 = [room.seed.x + (change?.dx ?? 0), room.seed.y + (change?.dy ?? 0)];
  const name: RoomLabel["lines"][number] = ["name", room.name];
  const floorText = room.openToBelow
    ? "Open to below"
    : usable === undefined
      ? formatArea(floor)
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
  /** The width and height that fit around a point. */
  const spaceAt = (p: P2): P2 => {
    const reach = (u: P2) => {
      const q = acrossRoom(area, p, u);
      return q ? Math.hypot(q[0] - p[0], q[1] - p[1]) : 0;
    };
    return [
      2 * Math.min(reach([1, 0]), reach([-1, 0])),
      2 * Math.min(reach([0, 1]), reach([0, -1])),
    ];
  };
  const [wide, high] = spaceAt(at);
  const choices: RoomLabel["lines"][] = [full, [name, ["area", floorText]], [name]];
  // Every way to write it, the best one first.
  const ways = choices.flatMap((lines) => {
    const long = Math.max(...lines.map(([, t]) => t.length)) * LETTER * text;
    const tall = lines.length * LINE * text;
    return SCALES.flatMap((scale) =>
      [false, true].map((upright) => {
        const [w, h] = upright ? [tall, long] : [long, tall];
        return { lines, scale, upright, w: w * scale, h: h * scale };
      }),
    );
  });
  const own = ways.find(({ w, h }) => w < wide && h < high);
  // One that the user has moved stays there. Others keep clear of the stairs.
  if (own && !change?.dx && !change?.dy && blocks.some((b) => meets(at, own.w, own.h, b))) {
    let spots: { p: P2; space?: P2 }[] | undefined;
    for (const { w, h, ...way } of ways) {
      spots ??= spotsIn(area, at).map((p) => ({ p }));
      for (const spot of spots) {
        if (blocks.some((b) => meets(spot.p, w, h, b))) continue;
        spot.space ??= spaceAt(spot.p);
        if (w < spot.space[0] && h < spot.space[1]) return { at: spot.p, ...way };
      }
    }
  }
  if (own) return { at, lines: own.lines, scale: own.scale, upright: own.upright };
  return { at, lines: [name], scale: 0.7, upright: high > wide };
}

/** Places all over a room, those nearest to a point first. */
function spotsIn(area: RoomArea, from: P2): P2[] {
  const [xs, ys] = [area.polygon.map((p) => p[0]), area.polygon.map((p) => p[1])];
  const step = Math.max(6, (Math.max(...xs) - Math.min(...xs)) / 40);
  const rise = Math.max(6, (Math.max(...ys) - Math.min(...ys)) / 40);
  const out: P2[] = [];
  for (let i = -40; i <= 40; i++)
    for (let j = -40; j <= 40; j++) {
      const p: P2 = [from[0] + i * step, from[1] + j * rise];
      if (inArea(p, area)) out.push(p);
    }
  const far = (p: P2) => Math.hypot(p[0] - from[0], p[1] - from[1]);
  return out.sort((a, b) => far(a) - far(b));
}

/** Does a box around a point have something in common with a convex outline? */
function meets([x, y]: P2, w: number, h: number, outline: readonly P2[]): boolean {
  const box: P2[] = [
    [x - w / 2, y - h / 2],
    [x + w / 2, y - h / 2],
    [x + w / 2, y + h / 2],
    [x - w / 2, y + h / 2],
  ];
  // Two such shapes are apart if they are along the normal of one of the sides.
  const normals = [box, outline].flatMap((ring) =>
    ring.map((a, i): P2 => {
      const b = ring[(i + 1) % ring.length] as P2;
      return [b[1] - a[1], a[0] - b[0]];
    }),
  );
  return normals.every((n) => {
    const [p, q] = [box, outline].map((ring) => ring.map((c) => c[0] * n[0] + c[1] * n[1])) as [
      number[],
      number[],
    ];
    return Math.min(...p) < Math.max(...q) && Math.max(...p) > Math.min(...q);
  });
}

/** What a level's labels keep clear of: its stairs, those that arrive, and its chimneys. */
export const labelBlocks = (o: {
  stairs?: readonly { outline: P2[][] }[];
  wells?: readonly { well: P2[][] }[];
  chimneys?: readonly { outline: P2[] }[];
}): P2[][] => [
  ...(o.stairs ?? []).flatMap((s) => s.outline),
  ...(o.wells ?? []).flatMap((s) => s.well),
  ...(o.chimneys ?? []).map((c) => c.outline),
];

export const labelOptions = (
  level: Level,
  room: string,
  o: { headroom?: { areas: ReadonlyMap<string, number> } },
  blocks: readonly P2[][],
): LabelOptions => {
  const usable = o.headroom?.areas.get(room);
  return { ...(usable === undefined ? {} : { usable }), floor: roomFloor(level, room), blocks };
};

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
