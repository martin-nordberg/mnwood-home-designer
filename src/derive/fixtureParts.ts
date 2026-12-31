/**
 * What fixtures look like in 3-D, and their symbols in the plan (design §9.6) [FIX-03 to FIX-06,
 * FIX-09]. X runs to the right as one faces them, from the left side, and Y from the front to the
 * back. Every shape stretches to the size that's asked for.
 */

import type { Board } from "../geometry/boards.ts";
import type { Prism } from "../geometry/solids.ts";
import type { FixtureKind } from "../model/types.ts";
import { r3 } from "./pieces.ts";
import type { P2 } from "./wallGraph.ts";

/** What the parts are made of. */
export const PARTS = [
  "body",
  "trim",
  "dark",
  "metal",
  "white",
  "glass",
  "stone",
  "water",
  "wood",
] as const;
export type Part = (typeof PARTS)[number];
export const partSlot = (p: Part) => PARTS.indexOf(p);

export interface FixtureLook {
  prisms: Prism[];
  boards: Board[];
  /** Seen through. */
  glass: Board[];
  /** Lines of the symbol; its outline comes by itself unless there's an `edge`. */
  lines: { points: P2[]; closed: boolean }[];
  edge?: P2[];
}

type Span = readonly [number, number];

export const oval = (x: number, y: number, rx: number, ry: number, n = 24): P2[] =>
  Array.from({ length: n }, (_, i): P2 => {
    const a = (2 * Math.PI * i) / n;
    return [r3(x + rx * Math.cos(a)), r3(y + ry * Math.sin(a))];
  });

/** A rectangle with round corners. */
export function rounded(x: Span, y: Span, r: number, n = 4): P2[] {
  const c = Math.min(r, (x[1] - x[0]) / 2, (y[1] - y[0]) / 2);
  return (
    [
      [x[1] - c, y[0] + c, -90],
      [x[1] - c, y[1] - c, 0],
      [x[0] + c, y[1] - c, 90],
      [x[0] + c, y[0] + c, 180],
    ] as const
  ).flatMap(([cx, cy, from]) =>
    Array.from({ length: n + 1 }, (_, i): P2 => {
      const a = ((from + (90 * i) / n) * Math.PI) / 180;
      return [r3(cx + c * Math.cos(a)), r3(cy + c * Math.sin(a))];
    }),
  );
}
export const rect = (x: Span, y: Span): P2[] => [
  [x[0], y[0]],
  [x[1], y[0]],
  [x[1], y[1]],
  [x[0], y[1]],
];

function build() {
  const look: FixtureLook = { prisms: [], boards: [], glass: [], lines: [] };
  return {
    look,
    box(part: Part, x: Span, y: Span, z: Span, more: Partial<Board> = {}) {
      if (x[1] - x[0] < 0.02 || y[1] - y[0] < 0.02 || z[1] - z[0] < 0.02) return;
      const b: Board = {
        at: [0, 0],
        u: [1, 0],
        x: [r3(x[0]), r3(x[1])],
        y: [r3(y[0]), r3(y[1])],
        z: [r3(z[0]), r3(z[1])],
        slot: part === "glass" ? 0 : partSlot(part),
        ...more,
      };
      (part === "glass" ? look.glass : look.boards).push(b);
    },
    /** An upright block of any outline, with hollows: each goes from a height up. */
    block(
      part: Part,
      outline: P2[],
      z: Span,
      hollows: { outline: P2[]; from: number; part?: Part }[] = [],
    ) {
      look.prisms.push({
        outline: [outline],
        z: [r3(z[0]), r3(z[1])],
        slot: partSlot(part),
        ...(hollows.length
          ? {
              cuts: hollows.map((h) => ({
                outline: h.outline,
                z: [r3(h.from), r3(z[1] + 1)] as [number, number],
                slot: partSlot(h.part ?? part),
              })),
            }
          : {}),
      });
    },
    /** Cut out of a plate that stands on edge: the outline is along X and up. */
    front(part: Part, outline: P2[], y: Span) {
      look.prisms.push({
        outline: [outline.map(([a, c]): P2 => [r3(a), r3(c)])],
        z: [r3(y[0]), r3(y[1])],
        slot: partSlot(part),
        upright: true,
      });
    },
    line(points: P2[], closed = true) {
      look.lines.push({ points, closed });
    },
  };
}
type Maker = (w: number, d: number, h: number, b: ReturnType<typeof build>) => void;

/** An opening with a dark inside, and a hearth in front of it. */
function firebox(b: ReturnType<typeof build>, m: number, w: number, d: number, top: number): void {
  const half = w / 2;
  b.box("dark", [m - half, m + half], [d - 1, d], [0, top], { plain: true });
  b.box("dark", [m - half - 0.5, m - half], [0, d], [0, top], { plain: true });
  b.box("dark", [m + half, m + half + 0.5], [0, d], [0, top], { plain: true });
  b.box("dark", [m - half, m + half], [0, d], [top, top + 0.5], { plain: true });
  b.box("dark", [m - half, m + half], [0, d], [0, 1], { plain: true });
  // Logs on a grate.
  for (const [x, y, z] of [
    [-0.28, 0.35, 3],
    [-0.24, 0.6, 3],
    [-0.2, 0.47, 6],
  ] as const)
    b.box("wood", [m + w * x, m - w * x], [d * y, d * y + 3], [z, z + 3]);
}

/** A front with an opening in the middle of its foot. */
const around = (w: number, m: number, open: number, top: number, h: number): P2[] => [
  [0, 0],
  [m - open / 2, 0],
  [m - open / 2, top],
  [m + open / 2, top],
  [m + open / 2, 0],
  [w, 0],
  [w, h],
  [0, h],
];

const MAKERS: Record<FixtureKind, Maker> = {
  fireplace(w, d, h, b) {
    const m = w / 2;
    const open = Math.min(38, w * 0.58);
    const top = Math.min(30, h * 0.4);
    const deep = Math.min(d - 1, 16);
    const shelf = Math.min(54, h - 8);
    b.front("body", around(w, m, open + 1, top + 0.5, h), [0, d]);
    if (d - deep > 0.5) b.box("body", [0, w], [deep, d], [0, top + 0.5], { plain: true });
    firebox(b, m, open, deep, top);
    // A border of stone around the opening, the shelf, and the hearth.
    b.box("stone", [m - open / 2 - 5, m - open / 2], [-0.5, 0], [0, top + 5]);
    b.box("stone", [m + open / 2, m + open / 2 + 5], [-0.5, 0], [0, top + 5]);
    b.box("stone", [m - open / 2, m + open / 2], [-0.5, 0], [top, top + 5]);
    b.box("trim", [2, w - 2], [-7, 0], [shelf - 4, shelf]);
    for (const x of [m - open / 2 - 3, m + open / 2 - 1])
      b.box("trim", [x, x + 4], [-4.5, 0], [shelf - 11, shelf - 4]);
    b.box("stone", [m - open / 2 - 9, m + open / 2 + 9], [-18, 0], [0, 1.5]);
    b.line(rect([m - open / 2, m + open / 2], [0, deep]));
    b.line(rect([m - open / 2 - 9, m + open / 2 + 9], [-18, 0]));
  },
  mantel(w, d, h, b) {
    const m = w / 2;
    const open = Math.min(36, w - 20);
    const top = Math.min(30, h - 14);
    const side = (w - open - 10) / 2;
    b.front("body", around(w, m, open + 1, top + 0.5, h - 2), [1, d]);
    firebox(b, m, open, d, top);
    b.box("stone", [m - open / 2 - 5, m - open / 2], [0.5, 1], [0, top + 5]);
    b.box("stone", [m + open / 2, m + open / 2 + 5], [0.5, 1], [0, top + 5]);
    b.box("stone", [m - open / 2, m + open / 2], [0.5, 1], [top, top + 5]);
    // Pilasters, a frieze and a molded shelf.
    for (const x of [0, w - side]) {
      b.box("trim", [x, x + side], [-1, 1], [0, h - 11]);
      b.box("trim", [x - 0.5, x + side + 0.5], [-1.6, 1], [0, 6]);
      b.box("trim", [x + 1.5, x + side - 1.5], [-1.5, -1], [9, h - 14]);
    }
    b.box("trim", [0, w], [-1, 1], [h - 11, h - 3.5]);
    b.box("trim", [-1.5, w + 1.5], [-3, d], [h - 3.5, h - 2]);
    b.box("trim", [-3, w + 3], [-5.5, d], [h - 2, h]);
    b.box("stone", [m - open / 2 - 8, m + open / 2 + 8], [-16, 0.5], [0, 1.5]);
    b.line(rect([m - open / 2, m + open / 2], [0, d]));
    b.line(rect([m - open / 2 - 8, m + open / 2 + 8], [-16, 0]));
  },
  woodStove(w, d, h, b) {
    for (const x of [2, w - 4])
      for (const y of [2, d - 4]) b.box("dark", [x, x + 2], [y, y + 2], [0, 6]);
    b.box("dark", [0.5, w - 0.5], [0.5, d - 0.5], [6, h - 1]);
    b.box("dark", [0, w], [0, d], [h - 1, h]);
    b.box("metal", [w * 0.2, w * 0.8], [0.2, 0.5], [12, h - 6]);
    b.box("water", [w * 0.27, w * 0.73], [0, 0.2], [14, h - 8]);
    b.block("dark", oval(w / 2, d * 0.6, 3, 3), [h, Math.max(96, h + 24)]);
    b.line(oval(w / 2, d * 0.6, 3, 3));
  },
};

const known = new Map<string, FixtureLook>();
/** The same object for the same size, so that equal fixtures share their description. */
export function fixtureLook(kind: FixtureKind, w: number, d: number, h: number): FixtureLook {
  const key = [kind, w, d, h].join();
  let look = known.get(key);
  if (!look) {
    const b = build();
    MAKERS[kind](w, d, h, b);
    look = b.look;
    if (known.size > 300) known.clear();
    known.set(key, look);
  }
  return look;
}
