/** Porches, decks and balconies in 3-D (design §9.8) [SITE-07]. */

import { PIER, PLATFORMS, SUPPORT } from "../data/platforms.ts";
import type { Prism, SolidSpec } from "../geometry/solids.ts";
import type { Turned } from "../geometry/turned.ts";
import type { Platform, Role } from "../model/types.ts";
import { surface } from "./finishes.ts";
import { type Piece, piece, r3 } from "./pieces.ts";
import type { PlatformPlan } from "./platforms.ts";
import { GUARD_HEIGHT, newel, railBetween } from "./railings.ts";
import type { P2 } from "./wallGraph.ts";

const box = (half: number, z0: number, z1: number, slot = 0): Prism => ({
  outline: [
    [
      [-half, -half],
      [half, -half],
      [half, half],
      [-half, half],
    ].map(([x, y]): P2 => [r3(x as number), r3(y as number)]),
  ],
  z: [r3(z0), r3(z1)],
  slot,
});

/** From its foot up. Slot 1 is the pier's masonry. */
export function columnSpec(c: NonNullable<Platform["columns"]>, height: number): SolidSpec {
  const r = c.width / 2;
  const h = height;
  if (c.style === "post")
    return { prisms: [box(r + 0.75, 0, 5), box(r, 5, h - 4), box(r + 0.75, h - 4, h)] };
  if (c.style === "square")
    return {
      prisms: [
        box(r + 1.5, 0, 7),
        box(r + 0.75, 7, 8),
        box(r, 8, h - 8),
        box(r + 0.6, h - 8, h - 7),
        box(r, h - 7, h - 3.5),
        box(r + 0.9, h - 3.5, h - 2),
        box(r + 1.7, h - 2, h),
      ],
    };
  if (c.style === "round") {
    // A little narrower toward the top.
    const turns: Turned[] = [
      {
        segments: 28,
        slot: 0,
        profile: (
          [
            [r + 1.3, 2.5],
            [r + 1.5, 3.2],
            [r + 1.3, 4],
            [r + 0.4, 4.6],
            [r, 5.6],
            [r, h * 0.33],
            [r * 0.95, h * 0.6],
            [r * 0.85, h - 7],
            [r * 0.85 + 0.7, h - 6.6],
            [r * 0.85 + 0.7, h - 6],
            [r * 0.85, h - 5.6],
            [r * 0.85, h - 4],
            [r + 0.8, h - 2.2],
          ] as P2[]
        ).map(([x, z]): P2 => [r3(x), r3(z)]),
      },
    ];
    return { prisms: [box(r + 1.7, 0, 2.5), box(r + 1.3, h - 2.2, h)], turns };
  }
  const pier = Math.min(PIER.height, h * 0.5);
  const p = r * PIER.width;
  return {
    prisms: [
      box(p, 0, pier - 3, 1),
      box(p + 1.5, pier - 3, pier, 2),
      box(r * 0.85, h - 5, h - 2.5),
      box(r * 0.85 + 1.2, h - 2.5, h),
    ],
    turns: [
      {
        square: true,
        segments: 4,
        slot: 0,
        profile: [
          [r3(r), r3(pier)],
          [r3(r * 0.72), r3(h - 5)],
        ],
      },
    ],
  };
}

const known = new WeakMap<Platform, { key: string; pieces: readonly Piece[] }>();

/** `ground` is over the level's floor. */
export function platformPieces(
  p: PlatformPlan,
  ground: (at: P2) => number,
  /** What a wall down to the ground is made of. */
  skirt: (id: string, edges: (readonly [P2, P2])[], top: number) => Piece[],
  /** Changes with the ground. */
  state: string,
): readonly Piece[] {
  const { platform, outline, open, columns, newels, rails, beams, gables, ceiling } = p;
  const { platform: _, ...rest } = p;
  const key = JSON.stringify(rest) + state;
  const hit = known.get(platform);
  if (hit?.key === key) return hit.pieces;
  const { z, thickness } = platform;
  const own = (role: Role, part: string) =>
    surface(role, { kind: "platform", id: p.id, key: part, finishes: platform.finishes });
  const item = { kind: "platform", id: p.id } as const;
  const id = `platform:${p.id}`;
  const out: Piece[] = [];
  const round = (o: readonly P2[]) => o.map(([x, y]): P2 => [r3(x), r3(y)]);
  out.push(
    piece({
      id: `${id}:floor`,
      item,
      spec: {
        prisms: [
          { outline: [round(outline)], z: [r3(z - 1.25), z], slot: 0 },
          { outline: [round(outline)], z: [r3(z - thickness), r3(z - 1.25)], slot: 1 },
        ],
      },
      at: [0, 0, 0],
      angle: 0,
      surfaces: [own("deck", "floor"), own("outTrim", "rim")],
    }),
  );
  const ends = (o: (typeof open)[0]): readonly [P2, P2] => {
    const a = outline[o.edge] as P2;
    const b = outline[(o.edge + 1) % outline.length] as P2;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const at = (t: number): P2 => [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l];
    return [at(o.from), at(o.to)];
  };
  if (platform.kind === "porch")
    out.push(...skirt(id, open.map(ends), z - thickness).map((s) => ({ ...s, item })));
  if (platform.kind === "deck") {
    const spots = new Map<string, P2>();
    for (const o of open) {
      const [a, b] = ends(o);
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const at = (t: number): P2 => [a[0] + u[0] * t - u[1] * 6, a[1] + u[1] * t + u[0] * 6];
      const n = Math.max(1, Math.ceil(l / SUPPORT.spacing));
      for (let k = 0; k <= n; k++) {
        // None against the house.
        if ((k === 0 && !o.corner[0]) || (k === n && !o.corner[1])) continue;
        const q = at(6 + ((l - 12) * k) / n);
        spots.set(q.map(Math.round).join(), q);
      }
    }
    for (const [i, q] of [...spots.values()].entries()) {
      const foot = ground(q) - 6;
      const tall = r3(z - thickness - foot);
      if (tall < 14) continue;
      out.push(
        piece({
          id: `${id}:support:${i}`,
          item,
          spec: { prisms: [box(SUPPORT.width / 2, 0, tall)] },
          at: [r3(q[0]), r3(q[1]), r3(foot)],
          angle: 0,
          surfaces: [own("outTrim", "rim")],
        }),
      );
    }
  }
  const specs = new Map<number, SolidSpec>();
  for (const [i, c] of columns.entries()) {
    if (!platform.columns) break;
    const height = r3(c.top - z);
    let spec = specs.get(height);
    if (!spec) {
      spec = columnSpec(platform.columns, height);
      specs.set(height, spec);
    }
    out.push(
      piece({
        id: `${id}:column:${i}`,
        item,
        spec,
        at: [r3(c.at[0]), r3(c.at[1]), z],
        angle: (c.angle * Math.PI) / 180,
        surfaces: [own("outTrim", "column"), own("masonry", "pier"), own("foundation", "cap")],
      }),
    );
  }
  for (const [i, b] of beams.entries())
    out.push(
      piece({
        id: `${id}:beam:${i}`,
        item,
        spec: {
          prisms: [{ outline: [round(b.outline)], z: [r3(b.z), r3(b.z + 10)], slot: 0 }],
        },
        at: [0, 0, 0],
        angle: 0,
        surfaces: [own("outTrim", "column")],
      }),
    );
  for (const [i, g] of gables.entries())
    out.push(
      piece({
        id: `${id}:gable:${i}`,
        item,
        spec: { prisms: [{ outline: [round(g.outline)], z: [-2, 2], slot: 0, upright: true }] },
        at: [r3(g.a[0]), r3(g.a[1]), 0],
        angle: Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]),
        surfaces: [own("siding", "gable")],
      }),
    );
  if (ceiling !== undefined)
    out.push(
      piece({
        id: `${id}:ceiling`,
        item,
        spec: {
          prisms: [
            { outline: [round(outline)], z: [r3(ceiling - 0.9), r3(ceiling - 0.1)], slot: 0 },
          ],
        },
        at: [0, 0, 0],
        angle: 0,
        surfaces: [own("outTrim", "ceiling")],
      }),
    );
  const post: SolidSpec = { prisms: newel(0, 0, GUARD_HEIGHT) };
  for (const [i, q] of newels.entries())
    out.push(
      piece({
        id: `${id}:newel:${i}`,
        item,
        spec: post,
        at: [r3(q[0]), r3(q[1]), z],
        angle: 0,
        surfaces: [own("outTrim", "rail")],
      }),
    );
  for (const [i, { a, b }] of rails.entries())
    out.push(
      piece({
        id: `${id}:rail:${i}`,
        item,
        spec: { prisms: railBetween(r3(Math.hypot(b[0] - a[0], b[1] - a[1]))) },
        at: [r3(a[0]), r3(a[1]), z],
        angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
        surfaces: [own("outTrim", "rail")],
      }),
    );
  known.set(platform, { key, pieces: out });
  return out;
}

export const platformName = (p: Platform) => PLATFORMS[p.kind].name;
