/** Fences, hedges and plants as solids [SITE-05]. */

import { PLANTS } from "../data/garden.ts";
import { GROUND } from "../data/ground.ts";
import type { Prism, SolidSpec } from "../geometry/solids.ts";
import type { Turned } from "../geometry/turned.ts";
import type { FenceStyle, PlantKind, SiteFeature } from "../model/types.ts";
import { fenceLine } from "./features.ts";
import type { Surface } from "./finishes.ts";
import { type Piece, piece, r3 } from "./pieces.ts";
import type { P2 } from "./wallGraph.ts";

const PANEL = 96;
/** Posts and walls go this deep, also where the ground falls along a panel. */
const DEEP = 24;

const flat = (color: string): Surface => ({ base: color, look: { color } });
const SURFACE: Record<FenceStyle, Surface> = {
  picket: flat("#f2f0ea"),
  privacy: flat("#a88a68"),
  rail: flat("#8d7860"),
  iron: flat("#2f3235"),
  stone: { base: GROUND.stone.color, look: { ...GROUND.stone, pattern: "flags" } },
  hedge: {
    base: "#5f7f4f",
    look: { color: "#5f7f4f", pattern: "gravel", second: "#4f6f42" },
  },
};

const box = (x: P2, y: P2, z: P2): Prism => ({
  outline: [
    [
      [r3(x[0]), y[0]],
      [r3(x[1]), y[0]],
      [r3(x[1]), y[1]],
      [r3(x[0]), y[1]],
    ],
  ],
  z: [r3(z[0]), r3(z[1])],
  slot: 0,
});

const panels = new Map<string, SolidSpec>();

/** One panel along X, with the post it starts at. They're shared by all that are alike. */
function panel(style: FenceStyle, height: number, length: number, end: boolean): SolidSpec {
  const key = `${style}/${height}/${length}/${end}`;
  const hit = panels.get(key);
  if (hit) return hit;
  const prisms: Prism[] = [];
  const post = (w: number, h: number) => {
    for (const x of end ? [0, length] : [0])
      prisms.push(box([x - w / 2, x + w / 2], [-w / 2, w / 2], [-DEEP, h]));
  };
  /** Evenly, with the usual distance between their middles. */
  const upright = (every: number, wide: number, y: P2, z: P2) => {
    const n = Math.max(1, Math.round(length / every));
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) * length) / n;
      prisms.push(box([x - wide / 2, x + wide / 2], y, z));
    }
  };
  if (style === "stone" || style === "hedge") {
    const half = style === "stone" ? 8 : 14;
    prisms.push(box([-half, length + half], [-half, half], [-DEEP, height]));
  } else if (style === "picket") {
    post(4, height + 3);
    for (const z of [8, height - 12]) prisms.push(box([0, length], [-0.75, 0.75], [z, z + 3.5]));
    upright(5.5, 3, [-1.6, -0.75], [2, height]);
  } else if (style === "privacy") {
    post(4, height);
    for (const z of [10, height - 14]) prisms.push(box([0, length], [0, 1.5], [z, z + 3.5]));
    prisms.push(box([0, length], [-1, 0], [1, height - 2]));
    prisms.push(box([0, length], [-1.8, 1.8], [height - 2, height - 0.5]));
  } else if (style === "rail") {
    post(5, height);
    for (const k of [0.3, 0.58, 0.86])
      prisms.push(box([0, length], [-1.5, 1.5], [height * k - 2.5, height * k + 2]));
  } else {
    post(2.5, height + 3);
    for (const z of [5, height - 6]) prisms.push(box([0, length], [-0.6, 0.6], [z, z + 1.2]));
    upright(5, 0.75, [-0.38, 0.38], [3, height]);
  }
  // So many small parts would be nothing but lines.
  const fine = style === "picket" || style === "iron";
  const spec: SolidSpec = { prisms, ...(fine ? { loops: [] } : {}) };
  panels.set(key, spec);
  return spec;
}

type Fence = Extract<SiteFeature, { type: "fence" }>;
type Plant = Extract<SiteFeature, { type: "plant" }>;

/** Panels go up and down the ground in steps. */
export function fencePieces(id: string, f: Fence, ground: (p: P2) => number): Piece[] {
  const line = fenceLine(f);
  return line.slice(1).flatMap((b, i) => {
    const a = line[i] as P2;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 6) return [];
    const u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const n = Math.max(1, Math.ceil(l / PANEL - 0.05));
    const length = Math.round((l / n) * 100) / 100;
    return Array.from({ length: n }, (_, k): Piece => {
      const at = (t: number): P2 => [a[0] + u[0] * t, a[1] + u[1] * t];
      const from = at(k * length);
      const z = Math.max(ground(from), ground(at((k + 1) * length)));
      const end = k === n - 1 && i === line.length - 2 && !f.closed;
      return piece({
        id: `feature:${id}:${i}:${k}`,
        item: { kind: "feature", id },
        spec: panel(f.style, f.height, length, end),
        at: [r3(from[0]), r3(from[1]), r3(z)],
        angle: Math.atan2(u[1], u[0]),
        surfaces: [SURFACE[f.style]],
      });
    });
  });
}

/** A round shape by its widths at heights from the bottom up. */
const ball = (width: number, z0: number, z1: number, squash = 1): P2[] => {
  const n = 7;
  return [
    ...Array.from({ length: n + 1 }, (_, i): P2 => {
      const t = (Math.PI * i) / n;
      return [
        r3((Math.sin(t) ** squash * width) / 2),
        r3((z0 + z1) / 2 - (Math.cos(t) * (z1 - z0)) / 2),
      ];
    }),
  ];
};

function plantSpec(kind: PlantKind, width: number, height: number): SolidSpec {
  const { trunk } = PLANTS[kind];
  const round = (profile: P2[], slot: number, at?: P2): Turned => ({
    profile,
    segments: slot ? 12 : 8,
    slot,
    ...(at ? { at: [at[0], at[1], 0] } : {}),
  });
  const stem = (top: number): Turned =>
    round(
      [
        [0, -DEEP],
        [trunk * 0.7, -DEEP],
        [trunk * 0.5, 12],
        [trunk * 0.35, top],
        [0, top],
      ],
      0,
    );
  // No lines: a tree is soft.
  const made = (turns: Turned[]): SolidSpec => ({ prisms: [], turns, loops: [] });
  if (kind === "shrub") return made([round(ball(width, -height * 0.25, height), 1)]);
  if (kind === "columnar")
    return made([stem(height * 0.4), round(ball(width, height * 0.12, height, 0.8), 1)]);
  if (kind === "evergreen") {
    const tiers = [0.1, 0.36, 0.62].map((k, i): Turned => {
      const w = (width / 2) * ([1, 0.76, 0.5][i] as number);
      const top = ([0.58, 0.8, 1][i] as number) * height;
      return round(
        [
          [0, r3(height * k + 6)],
          [r3(w), r3(height * k)],
          [0, r3(top)],
        ],
        1,
      );
    });
    return made([stem(height * 0.3), ...tiers]);
  }
  // A few round masses make a crown.
  const w = width;
  return made([
    stem(height * 0.5),
    round(ball(w * 0.72, height * 0.34, height), 1),
    ...[0.3, 2.3, 4.2].map((t, i) =>
      round(ball(w * 0.56, height * (0.26 + 0.05 * i), height * (0.74 + 0.05 * i)), 1, [
        r3(Math.cos(t) * w * 0.22),
        r3(Math.sin(t) * w * 0.22),
      ]),
    ),
  ]);
}

const plants = new Map<string, SolidSpec>();

export function plantPiece(id: string, f: Plant, ground: (p: P2) => number): Piece {
  const key = `${f.kind}/${f.width}/${f.height}`;
  const spec = plants.get(key) ?? plantSpec(f.kind, f.width, f.height);
  plants.set(key, spec);
  return piece({
    id: `feature:${id}`,
    item: { kind: "feature", id },
    spec,
    at: [r3(f.x), r3(f.y), r3(ground([f.x, f.y]))],
    // No two look just the same.
    angle: ((f.x * 0.37 + f.y * 0.71) % 360) / 57.3,
    surfaces: [flat("#7a634d"), flat(PLANTS[f.kind].color)],
  });
}
