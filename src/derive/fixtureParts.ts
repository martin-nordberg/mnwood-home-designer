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

/** A faucet that stands at a place, and reaches forward. */
function faucet(b: ReturnType<typeof build>, x: number, y: number, z: number, up: number, out = 5) {
  b.box("metal", [x - 0.5, x + 0.5], [y - 0.5, y + 0.5], [z, z + up]);
  b.box("metal", [x - 0.4, x + 0.4], [y - out, y], [z + up - 0.8, z + up]);
  for (const k of [-3, 3])
    b.box("metal", [x + k - 0.6, x + k + 0.6], [y - 0.5, y + 0.5], [z, z + 1.6]);
}
const GLASS = 0.375;

const MAKERS: Record<FixtureKind, Maker> = {
  toilet(w, d, h, b) {
    const m = w / 2;
    const tank = d * 0.28;
    const seat = Math.min(16, h * 0.55);
    const [cy, rx, ry] = [(d - tank) / 2, w * 0.36, (d - tank) / 2];
    // Longer behind the middle than in front, as they are.
    const bowl = (k: number) => [
      ...oval(m, cy, rx * k, ry * k).filter(([, y]) => y <= cy + 0.01),
      [m + rx * k, d - tank] as P2,
      [m - rx * k, d - tank] as P2,
    ];
    const egg = (k: number) => {
      const list = bowl(k);
      const front = list.filter(([, y]) => y <= cy + 0.01).sort((p, q) => p[0] - q[0]);
      return [...front, [m + rx * k, d - tank] as P2, [m - rx * k, d - tank] as P2];
    };
    b.block("white", oval(m, d * 0.52, rx * 0.62, d * 0.3), [0, seat * 0.6]);
    b.block("white", egg(0.92), [seat * 0.45, seat]);
    b.block("white", egg(1), [seat, seat + 1.6]);
    b.box("white", [m - w * 0.46, m + w * 0.46], [d - tank, d - 0.5], [seat - 1, h - 1.2]);
    b.box("white", [m - w * 0.48, m + w * 0.48], [d - tank - 0.5, d - 0.2], [h - 1.2, h]);
    b.box("metal", [m - w * 0.36, m - w * 0.22], [d - tank - 0.9, d - tank], [h - 4, h - 3.2]);
    b.line(rect([m - w * 0.48, m + w * 0.48], [d - tank, d]));
    b.look.edge = [
      ...egg(1).slice(0, -2),
      [m + rx, d - tank],
      [m + w * 0.48, d - tank],
      [m + w * 0.48, d],
      [m - w * 0.48, d],
      [m - w * 0.48, d - tank],
      [m - rx, d - tank],
    ];
    b.line(oval(m, cy * 1.04, rx * 0.68, ry * 0.7));
  },
  tub(w, d, h, b) {
    const bowl = rounded([3.5, w - 5], [3, d - 3], 8);
    b.block("white", rect([0, w], [0, d]), [0, h], [{ outline: bowl, from: h - 14 }]);
    faucet(b, w - 2, d / 2, h, 0.1, 0);
    // The spout and valve are on the wall at that end.
    b.box("metal", [w - 6, w - 0.2], [d / 2 - 1, d / 2 + 1], [h + 3, h + 4.6]);
    b.box("metal", [w - 1.2, w - 0.2], [d / 2 - 3, d / 2 + 3], [h + 10, h + 16]);
    b.line(bowl);
    b.line(oval(w - 9, d / 2, 1.2, 1.2, 12));
  },
  freeTub(w, d, h, b) {
    const m: P2 = [w / 2, d / 2];
    const at = (k: number) => oval(m[0], m[1], (w / 2) * k, (d / 2) * k, 36);
    b.block("white", at(0.84), [0, h * 0.35]);
    b.block("white", at(0.92), [h * 0.3, h * 0.7]);
    b.block("white", at(1), [h * 0.7, h], [{ outline: at(0.9), from: h * 0.7 }]);
    b.block("white", at(0.9), [h * 0.68, h * 0.72]);
    faucet(b, m[0], d - 1.5, h - 0.2, 7);
    b.look.edge = at(1);
    b.line(at(0.9));
    b.line(oval(m[0], m[1], 1.2, 1.2, 12));
  },
  shower(w, d, h, b) {
    b.block(
      "white",
      rect([0, w], [0, d]),
      [0, 4],
      [{ outline: rounded([3, w - 3], [3.5, d - 3], 2), from: 2 }],
    );
    // Glass in front, half of it a door.
    const door = Math.min(28, w * 0.55);
    b.box("glass", [0.2, w - door], [1, 1 + GLASS], [4, h]);
    b.box("glass", [w - door + 0.3, w - 0.2], [1, 1 + GLASS], [4.4, h - 0.4]);
    b.box("metal", [w - door - 0.5, w - door + 0.2], [0.8, 1.6], [4, h]);
    b.box("metal", [0, w], [0.6, 1.8], [h, h + 1]);
    b.box("metal", [w - door + 2, w - door + 2.6], [-1.2, 1], [36, 48]);
    b.box("metal", [0.2, 8], [d / 2 - 0.4, d / 2 + 0.4], [h - 2, h - 1.2]);
    b.block("metal", oval(8, d / 2, 3.5, 3.5, 20), [h - 3, h - 2]);
    b.box("metal", [0.2, 1.4], [d / 2 - 3, d / 2 + 3], [44, 50]);
    b.line(
      [
        [0, 0],
        [w, d],
      ],
      false,
    );
    b.line(
      [
        [0, d],
        [w, 0],
      ],
      false,
    );
    b.line(oval(w / 2, d / 2, 2, 2, 12));
  },
  cornerShower(w, d, h, b) {
    // Its corner is at the back left; the door stands across the front right.
    const [x, y] = [w * 0.5, d * 0.5];
    const floor: P2[] = [
      [0, 0],
      [x, 0],
      [w, y],
      [w, d],
      [0, d],
    ];
    const mid: P2 = [w * 0.42, d * 0.58];
    const inner = floor.map(
      ([a, c]): P2 => [mid[0] + (a - mid[0]) * 0.88, mid[1] + (c - mid[1]) * 0.88],
    );
    b.block("white", floor, [0, 4], [{ outline: inner, from: 2 }]);
    b.box("glass", [0.2, x], [0.8, 0.8 + GLASS], [4, h]);
    b.box("glass", [w - 0.8 - GLASS, w - 0.8], [y, d - 0.2], [4, h]);
    const l = Math.hypot(w - x, y);
    const u: [number, number] = [r3((w - x) / l), r3(y / l)];
    b.box("glass", [0.4, l - 0.4], [0.8, 0.8 + GLASS], [4.4, h - 0.4], { at: [x, 0], u });
    b.box("metal", [2.5, 3.1], [-1, 0.8], [36, 48], { at: [x, 0], u });
    for (const [px, py] of [
      [x, 0.8],
      [w - 1, y],
    ] as const)
      b.box("metal", [px - 0.4, px + 0.4], [py - 0.4, py + 0.4], [4, h]);
    b.box("metal", [0.2, 8], [d * 0.6 - 0.4, d * 0.6 + 0.4], [h - 2, h - 1.2]);
    b.block("metal", oval(8, d * 0.6, 3.5, 3.5, 20), [h - 3, h - 2]);
    b.look.edge = floor;
    b.line(
      [
        [x, 0],
        [w, y],
      ],
      false,
    );
    b.line(oval(mid[0], mid[1], 2, 2, 12));
  },
  pedestalSink(w, d, h, b) {
    const top = rounded([0, w], [0, d], 5);
    const bowl = oval(w / 2, d * 0.44, w * 0.36, d * 0.3);
    b.block("white", rounded([w * 0.32, w * 0.68], [d * 0.4, d * 0.85], 2), [0, 3]);
    b.block("white", rounded([w * 0.37, w * 0.63], [d * 0.47, d * 0.8], 2), [3, h - 7]);
    b.block("white", rounded([w * 0.12, w * 0.88], [d * 0.12, d], 4), [h - 7, h - 4]);
    b.block("white", top, [h - 4, h], [{ outline: bowl, from: h - 3.5 }]);
    faucet(b, w / 2, d - 2.5, h, 5);
    b.look.edge = top;
    b.line(bowl);
    b.line(
      [
        [w / 2, d - 1.5],
        [w / 2, d - 6],
      ],
      false,
    );
  },
  utilitySink(w, d, h, b) {
    const bowl = rounded([1.5, w - 1.5], [1.5, d - 4], 2);
    for (const x of [1, w - 2.5])
      for (const y of [1, d - 2.5]) b.box("metal", [x, x + 1.5], [y, y + 1.5], [0, h - 14]);
    b.block("white", rect([0, w], [0, d]), [h - 14, h], [{ outline: bowl, from: h - 13 }]);
    faucet(b, w / 2, d - 2, h, 7, 7);
    b.line(bowl);
    b.line(
      [
        [w / 2, d - 1.5],
        [w / 2, d - 9],
      ],
      false,
    );
  },
  waterHeater(w, d, h, b) {
    const at = (r: number) => oval(w / 2, d / 2, (w / 2) * r, (d / 2) * r, 32);
    b.block("white", at(0.97), [0, 2]);
    b.block("body", at(1), [2, h - 1]);
    b.block("body", at(0.9), [h - 1, h]);
    for (const x of [w * 0.28, w * 0.72])
      b.block("metal", oval(x, d / 2, 0.7, 0.7, 12), [h, h + 12]);
    b.box("dark", [w / 2 - 4, w / 2 + 4], [-0.6, 1], [8, 16]);
    b.look.edge = at(1);
    b.line(at(0.82));
    b.line(
      [
        [w * 0.28, d / 2],
        [w * 0.72, d / 2],
      ],
      false,
    );
  },
  tankless(w, d, h, b) {
    b.box("body", [0, w], [0.5, d], [0, h]);
    b.box("dark", [w * 0.35, w * 0.65], [0.3, 0.5], [h * 0.3, h * 0.42]);
    for (const k of [0.2, 0.4, 0.6, 0.8])
      b.box("metal", [w * k - 0.5, w * k + 0.5], [d / 2, d / 2 + 1], [-10, 0]);
    b.line(
      [
        [0, 0],
        [w, d],
      ],
      false,
    );
  },
  furnace(w, d, h, b) {
    b.box("body", [0, w], [0.3, d], [0, h]);
    b.box("body", [0.6, w - 0.6], [0, 0.3], [2, h * 0.45]);
    b.box("body", [0.6, w - 0.6], [0, 0.3], [h * 0.47, h - 1]);
    for (let i = 0; i < 5; i++)
      b.box("dark", [w * 0.2, w * 0.8], [-0.1, 0], [h * 0.8 + i * 1.6, h * 0.8 + i * 1.6 + 0.7], {
        plain: true,
      });
    b.box("metal", [2, w - 2], [4, d - 2], [h, h + 18]);
    b.line(
      [
        [0, 0],
        [w, d],
      ],
      false,
    );
    b.line(
      [
        [0, d],
        [w, 0],
      ],
      false,
    );
  },
  airHandler(w, d, h, b) {
    b.box("body", [0, w], [0.3, d], [0, h]);
    for (const [from, to] of [
      [0.03, 0.4],
      [0.42, 0.72],
      [0.74, 0.98],
    ] as const)
      b.box("body", [0.6, w - 0.6], [0, 0.3], [h * from, h * to]);
    b.box("metal", [2, w - 2], [2, d - 2], [h, h + 18]);
    b.line(
      [
        [0, 0],
        [w, d],
      ],
      false,
    );
  },
  outdoorUnit(w, d, h, b) {
    b.box("stone", [-3, w + 3], [-3, d], [0, 3]);
    b.box("body", [1, w - 1], [1, d - 1], [3, h - 1]);
    // Its sides are grilles.
    for (let z = 6; z < h - 4; z += 2.2)
      for (const [x, y] of [
        [
          [1.5, w - 1.5],
          [0.6, 1],
        ],
        [
          [0.6, 1],
          [1.5, d - 1.5],
        ],
        [
          [w - 1, w - 0.6],
          [1.5, d - 1.5],
        ],
      ] as [Span, Span][])
        b.box("dark", x, y, [z, z + 0.8], { plain: true });
    b.box("body", [0.4, w - 0.4], [0.4, d - 0.4], [h - 2, h]);
    const r = Math.min(w, d) * 0.4;
    b.block("dark", oval(w / 2, d / 2, r, r), [h, h + 0.4]);
    b.line(oval(w / 2, d / 2, r, r));
    b.line(
      [
        [w / 2 - r, d / 2],
        [w / 2 + r, d / 2],
      ],
      false,
    );
    b.line(
      [
        [w / 2, d / 2 - r],
        [w / 2, d / 2 + r],
      ],
      false,
    );
  },
  softener(w, d, h, b) {
    b.box("body", [0, w], [0, d], [0, h * 0.6]);
    b.block("dark", oval(w / 2, d * 0.6, w * 0.36, w * 0.36), [h * 0.6, h * 0.86]);
    b.box("dark", [w * 0.3, w * 0.7], [d * 0.35, d * 0.75], [h * 0.86, h]);
    b.line(oval(w / 2, d * 0.6, w * 0.36, w * 0.36));
  },
  panel(w, d, h, b) {
    b.box("body", [0, w], [0.5, d], [0, h]);
    b.box("body", [1, w - 1], [0, 0.5], [1, h - 1]);
    b.box("dark", [w - 3, w - 2], [-0.3, 0], [h * 0.45, h * 0.55]);
    b.line(
      [
        [0, 0],
        [w, d],
      ],
      false,
    );
  },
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
