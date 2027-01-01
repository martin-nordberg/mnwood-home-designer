/**
 * What a cabinet or appliance looks like (design §9.5) [FIX-01, FIX-02]. X runs to the right as
 * one faces it, from its left side, Y from the front of its box to the back, and Z up from its
 * foot. Doors and drawers stand out in front. Everything is boards.
 */

import { APPLIANCES, PAIR, SINK_FRONT, TOE, TOE_BACK, usualFront } from "../data/cabinets.ts";
import type { Board, Cut } from "../geometry/boards.ts";
import type {
  ApplianceType,
  CabinetKind,
  CabinetStyle,
  CabinetUnit,
  CustomShape,
  FrontNode,
} from "../model/types.ts";
import {
  lengthOf,
  planCuts,
  type Side,
  sidesOf,
  susanCircle,
  topAt,
  topCut,
  wayOf,
} from "./cabinetShape.ts";
import { r3 } from "./pieces.ts";

export const UNIT_SURFACES = { cabinet: 0, hardware: 1, steel: 2, dark: 3 } as const;
const { cabinet: CAB, hardware: PULL, steel: STEEL, dark: DARK } = UNIT_SURFACES;

type Span = readonly [number, number];
export interface Rect {
  x: Span;
  z: Span;
}
export interface UnitLook {
  boards: Board[];
  /** Seen through. */
  glass: Board[];
}

export interface UnitBox {
  kind: CabinetKind;
  width: number;
  /** Without the counter. */
  height: number;
  depth: number;
  /** Over the floor. */
  z: number;
  style: CabinetStyle;
  toe: boolean;
  shape?: CustomShape;
}

export const frontOf = (u: CabinetUnit, kind: CabinetKind): FrontNode =>
  u.content.kind !== "cabinet"
    ? { fill: "panel" }
    : (u.content.front ?? (u.content.sink ? SINK_FRONT : usualFront(kind)));

/** Where each part of a front is. Sizes are the parts' own; the others share the rest evenly. */
export function layout(node: FrontNode, area: Rect, path: readonly number[] = []): Leaf[] {
  if (!("split" in node)) return [{ ...area, node, path }];
  const down = node.split === "rows";
  const span = down ? area.z : area.x;
  const full = span[1] - span[0];
  const fixed = node.sizes.reduce<number>((s, v) => s + (v ?? 0), 0);
  const open = node.sizes.filter((v) => v === null).length;
  // Too much for the space, or nothing that gives: all shrink or grow alike.
  const least = open * 3;
  const k = open ? Math.min(1, Math.max(0, full - least) / (fixed || 1)) : full / (fixed || 1);
  const each = open ? (full - fixed * k) / open : 0;
  let at = down ? span[1] : span[0];
  return node.parts.flatMap((part, i) => {
    const size = node.sizes[i];
    const s = size === null || size === undefined ? each : size * k;
    const next = down ? at - s : at + s;
    const place: Rect = down ? { x: area.x, z: [next, at] } : { x: [at, next], z: area.z };
    at = next;
    return layout(part, place, [...path, i]);
  });
}
export interface Leaf extends Rect {
  node: Extract<FrontNode, { fill: string }>;
  path: readonly number[];
}

const GAP = 0.0625;
const THICK = 0.75;
/** Of the frame that inset fronts lie in, on each side of a part. */
const FRAME = 1;

/** The axes that boards are placed in, and what cuts them all. */
interface Frame {
  at: readonly [number, number];
  u: readonly [number, number];
  cuts?: readonly Cut[];
}
const PLAIN: Frame = { at: [0, 0], u: [1, 0] };

const makeBox =
  (to: Board[], { at, u, cuts = [] }: Frame = PLAIN) =>
  (x: Span, y: Span, z: Span, slot: number = CAB, more: Partial<Board> = {}) => {
    if (x[1] - x[0] < 0.02 || y[1] - y[0] < 0.02 || z[1] - z[0] < 0.02) return;
    const all = [...cuts, ...(more.cuts ?? [])];
    to.push({
      at: [r3(at[0]), r3(at[1])],
      u: [u[0], u[1]],
      x: [r3(x[0]), r3(x[1])],
      y: [r3(y[0]), r3(y[1])],
      z: [r3(z[0]), r3(z[1])],
      slot,
      ...more,
      ...(all.length ? { cuts: all } : {}),
    });
  };
type Box = ReturnType<typeof makeBox>;

/** One door or drawer front, in its style. */
function face(
  box: Box,
  { x, z }: Rect,
  look: CabinetStyle["door"],
  glass?: Box,
  /** A sloped top cuts it here; the second one is a rail's width lower. */
  slope?: (rail: number) => Cut[],
): void {
  const y: Span = [-THICK, 0];
  const [w, h] = [x[1] - x[0], z[1] - z[0]];
  // Low drawers are plain in every style.
  if (!glass && (look === "slab" || h < 5.5 || w < 5.5)) {
    box(x, y, z);
    return;
  }
  const rail = Math.min(2.25, w / 4, h / 4);
  box([x[0], x[0] + rail], y, z);
  box([x[1] - rail, x[1]], y, z);
  const inner: Rect = { x: [x[0] + rail, x[1] - rail], z: [z[0] + rail, z[1] - rail] };
  box(inner.x, y, [z[0], inner.z[0]]);
  box(inner.x, y, [inner.z[1], z[1]]);
  // Along a sloped top it has a rail too.
  if (slope) box(inner.x, y, inner.z, CAB, { cuts: slope(rail) });
  if (glass) {
    glass(inner.x, [-0.45, -0.3], inner.z, 0);
    return;
  }
  box(inner.x, [-0.35, 0], inner.z, CAB, { plain: true });
  const inset = (d: number): Rect => ({
    x: [inner.x[0] + d, inner.x[1] - d],
    z: [inner.z[0] + d, inner.z[1] - d],
  });
  if (look === "raised" && w > 9 && h > 9) {
    const f = inset(1.1);
    box(f.x, [-0.65, 0], f.z);
  }
  if (look === "beaded") {
    const f = inset(0.35);
    for (const [bx, bz] of [
      [[inner.x[0], f.x[0]], inner.z],
      [[f.x[1], inner.x[1]], inner.z],
      [f.x, [inner.z[0], f.z[0]]],
      [f.x, [f.z[1], inner.z[1]]],
    ] as [Span, Span][])
      box(bx, [-0.55, 0], bz);
  }
}

/** What one can look into. */
const OPEN: readonly string[] = ["shelves", "open", "rod", "glass"];

const HANDLE = 4.5;
function pull(box: Box, x: number, z: number, along: "up" | "across"): void {
  const half = HANDLE / 2;
  const y: Span = [-THICK - 1.1, -THICK - 0.7];
  if (along === "up") box([x - 0.2, x + 0.2], y, [z - half, z + half], PULL);
  else box([x - half, x + half], y, [z - 0.2, z + 0.2], PULL);
  for (const k of [-1, 1]) {
    const d = (half - 0.5) * k;
    const [px, pz] = along === "up" ? [x, z + d] : [x + d, z];
    box([px - 0.15, px + 0.15], [-THICK - 0.7, -THICK], [pz - 0.15, pz + 0.15], PULL, {
      plain: true,
    });
  }
}

/** Boards around a space that one can look into. */
function hollow(box: Box, { x, z }: Rect, depth: number, shelves: boolean): void {
  const t = 0.75;
  box(x, [depth - 0.25, depth], z, CAB, { plain: true });
  box([x[0], x[0] + t], [0, depth - 0.25], z);
  box([x[1] - t, x[1]], [0, depth - 0.25], z);
  const inner: Span = [x[0] + t, x[1] - t];
  box(inner, [0, depth - 0.25], [z[0], z[0] + t]);
  box(inner, [0, depth - 0.25], [z[1] - t, z[1]]);
  if (!shelves) return;
  const high = z[1] - z[0] - 2 * t;
  const n = Math.max(1, Math.round(high / 12));
  for (let i = 1; i < n; i++) {
    const at = z[0] + t + (high * i) / n;
    box(inner, [0.5, depth - 0.25], [at - t / 2, at + t / 2]);
  }
}

export function cabinetLook(b: UnitBox, node: FrontNode, sink = false): UnitLook {
  const boards: Board[] = [];
  const panes: Board[] = [];
  const { width: w, depth, height, shape } = b;
  const low = b.toe ? TOE : 0;
  const sides = sidesOf(shape, w, depth);
  const slope = topCut(shape, w, depth);
  const susan = shape?.corner?.susan;
  const cuts = [...(susan ? [] : planCuts(sides)), ...(slope ? [slope] : [])];
  const body = makeBox(boards, { ...PLAIN, cuts });
  // In front of the corner it's part of, too.
  const y0 = Math.min(0, ...sides.flatMap((s) => [s.a[1], s.b[1]]));
  // In two blocks, as it isn't convex: along the run, and around the corner.
  const arm: Span = shape?.corner?.side === "left" ? [0, depth] : [w - depth, w];
  if (b.toe && susan) {
    const plinth = makeBox(boards);
    const foot: Span = arm[0] ? [arm[0] + TOE_BACK, w] : [0, depth - TOE_BACK];
    plinth([0, w], [TOE_BACK, depth], [0, low], CAB, { plain: true });
    plinth(foot, [y0, TOE_BACK], [0, low], CAB, { plain: true });
  } else if (b.toe) {
    const back = planCuts(sides, TOE_BACK);
    makeBox(boards, { ...PLAIN, cuts: back })(
      [0, w],
      [back.length && y0 < 0 ? y0 : TOE_BACK, depth],
      [0, low],
      CAB,
      { plain: true },
    );
  }
  const seen = (n: FrontNode): boolean =>
    "split" in n
      ? n.parts.some(seen)
      : OPEN.includes(n.fill) || (b.style.door === "glass" && n.fill === "door");
  const hollowed = seen(node);
  // The counter hides a sink's bowl, so its box ends below it.
  const top = sink ? height - 10 : height;
  if (!hollowed) {
    if (sink) {
      for (const x of [
        [0, 0.75],
        [w - 0.75, w],
      ] as Span[])
        body(x, [0, depth], [low, height]);
      body([0.75, w - 0.75], [0, 0.75], [top, height], CAB, { plain: true });
    }
    if (susan) {
      body([0, w], [0, depth], [low, top]);
      body(arm, [y0, 0], [low, top]);
    } else body([0, w], [y0, depth], [low, top], CAB);
  } else if (susan) {
    turning(body, b, [low, height], arm, y0, slope);
  } else if (cuts.length) {
    shell(body, w, [y0, depth], [low, height], sides);
    const lid = sloped(slope)?.(0.75);
    if (lid) body([0, w], [y0, depth], [low, height], CAB, { cuts: lid });
  }
  for (const s of sides) {
    const frame: Frame = { at: s.a, u: wayOf(s), ...(slope ? { cuts: [slope] } : {}) };
    const [box, glass] = [makeBox(boards, frame), makeBox(panes, frame)];
    const wide = lengthOf(s);
    if (!s.main) {
      const area: Rect = { x: [GAP, wide - GAP], z: [low + GAP, height - GAP] };
      if (hollowed) box([0, wide], [0, 0.75], [low, height]);
      face(box, area, b.style.door === "glass" ? "shaker" : b.style.door, undefined, sloped(slope));
      continue;
    }
    front(box, glass, b, node, [0, wide], hollowed && !cuts.length && !susan, slope, s);
  }
  return { boards, glass: panes };
}

const sloped = (slope: Cut | undefined) =>
  slope &&
  ((rail: number): Cut[] => {
    const [x, y, z, d] = slope;
    const l = Math.hypot(x, y, z);
    // What's above a lower plane: the same one, looking down.
    return [[-x, -y, -z, -(d - rail * l)]];
  });

/** A cabinet one can look into that isn't a plain box. */
function shell(box: Box, w: number, y: Span, z: Span, sides: readonly Side[]): void {
  const t = 0.75;
  const depth = y[1];
  box([0, w], [depth - 0.25, depth], z, CAB, { plain: true });
  const ends = [sides[0]?.a, sides.at(-1)?.b] as const;
  // The ends reach the front, or the wall around the corner.
  const around = y[0] < 0;
  const right = around && (ends[1]?.[1] ?? 0) < 0;
  const left = around && (ends[0]?.[1] ?? 0) < 0;
  box([0, right ? t : 0.25], left ? y : [0, depth], z, CAB);
  box([w - (left ? t : 0.25), w], right ? y : [0, depth], z, CAB);
  if (right) box([(ends[1]?.[0] ?? 0) - 1, w], [y[0], y[0] + t], z);
  if (left) box([0, (ends[0]?.[0] ?? 0) + 1], [y[0], y[0] + t], z);
  const n = Math.max(1, Math.round((z[1] - z[0]) / 12));
  const inside = planCuts(sides, 0.8);
  for (let i = 0; i <= n; i++) {
    const at = Math.min(z[1] - t, z[0] + ((z[1] - z[0]) * i) / n);
    box([0.3, w - 0.3], [y[0] + 0.3, depth - 0.25], [at, at + t], CAB, { cuts: inside });
  }
}

/** A lazy Susan inside its cabinet: round shelves on a pole. */
function turning(box: Box, b: UnitBox, z: Span, arm: Span, y0: number, slope?: Cut): void {
  const { width: w, depth, shape } = b;
  const t = 0.75;
  const circle = susanCircle(shape, w, depth);
  const right = arm[0] > 0;
  box([0, w], [depth - 0.25, depth], z, CAB, { plain: true });
  box(right ? [w - 0.25, w] : [0, 0.25], [y0, depth], z, CAB, { plain: true });
  box(right ? [0, t] : [w - t, w], [0, depth], z);
  box(arm, [y0, y0 + t], z);
  const lid = sloped(slope)?.(t);
  for (const [at, more] of [
    [[z[0], z[0] + t], {}],
    lid ? [z, { cuts: lid }] : [[z[1] - t, z[1]], {}],
  ] as [Span, Partial<Board>][]) {
    box([0, w], [0, depth], at, CAB, more);
    box(arm, [y0, 0], at, CAB, more);
  }
  if (!circle) return;
  const {
    at: [x, y],
    r,
  } = circle;
  const round = Array.from({ length: 24 }, (_, i): Cut => {
    const a = (i * Math.PI) / 12;
    const [nx, ny] = [Math.cos(a), Math.sin(a)];
    return [nx, ny, 0, nx * x + ny * y + r];
  });
  const high = z[1] - z[0] - 2 * t;
  box([x - 0.6, x + 0.6], [y - 0.6, y + 0.6], [z[0] + t, z[1] - t], STEEL, { plain: true });
  const n = Math.max(2, Math.round(high / 14));
  for (let i = 0; i < n; i++) {
    const at = z[0] + t + 1 + (high * i) / n;
    box([x - r, x + r], [y - r, y + r], [at, at + t], CAB, { cuts: round });
  }
}

/** The doors, drawers and shelves on one side. */
function front(
  box: Box,
  glass: Box,
  b: UnitBox,
  node: FrontNode,
  whole: Span,
  hollows: boolean,
  slope: Cut | undefined,
  side: Side,
): void {
  // In an inside corner the two halves of a door don't run into each other.
  const clear = THICK + GAP;
  const span: Span = [
    whole[0] + (side.inner?.at === "a" ? clear : 0),
    whole[1] - (side.inner?.at === "b" ? clear : 0),
  ];
  const { depth, height } = b;
  const low = b.toe ? TOE : 0;
  const w = span[1] - span[0];
  const inset = b.style.front === "inset";
  const leaves = layout(node, { x: span, z: [low, height] }).map((l) =>
    // Glass doors all over, but not on drawers.
    b.style.door === "glass" && l.node.fill === "door"
      ? { ...l, node: { ...l.node, fill: "glass" as const } }
      : l,
  );
  const open = (l: Leaf) => OPEN.includes(l.node.fill);
  const u = wayOf(side);
  /** How high the cabinet is there. */
  const most = (x: number) =>
    slope ? topAt(slope, side.a[0] + u[0] * x, side.a[1] + u[1] * x) : Number.POSITIVE_INFINITY;
  for (const l of leaves) {
    const { x, z } = l;
    const { fill, hinge } = l.node;
    if (hollows) {
      if (open(l)) hollow(box, l, depth, fill === "shelves" || fill === "glass");
      else box(x, [0, depth], z, CAB, { plain: true });
    }
    if (inset)
      for (const [fx, fz] of [
        [[x[0], x[0] + FRAME], z],
        [[x[1] - FRAME, x[1]], z],
        [
          [x[0] + FRAME, x[1] - FRAME],
          [z[0], z[0] + FRAME],
        ],
        [
          [x[0] + FRAME, x[1] - FRAME],
          [z[1] - FRAME, z[1]],
        ],
      ] as [Span, Span][])
        box(fx, [-THICK, 0], fz, CAB, { plain: true });
    if (fill === "rod") {
      const at = z[1] - 3;
      box([x[0] + 0.75, x[1] - 0.75], [depth * 0.5, depth * 0.5 + 1.25], [at - 1.25, at], PULL);
    }
    if (fill === "shelves" || fill === "open" || fill === "rod") continue;
    const edge = inset ? FRAME + GAP : GAP;
    const area: Rect = { x: [x[0] + edge, x[1] - edge], z: [z[0] + edge, z[1] - edge] };
    const [ax, az] = [area.x, area.z];
    if (ax[1] - ax[0] < 1 || az[1] - az[0] < 1) continue;
    const cut = (s: Span) => (Math.min(most(s[0]), most(s[1])) < az[1] ? sloped(slope) : undefined);
    if (fill === "drawer" || fill === "panel") {
      const solid = b.style.door === "glass" ? "shaker" : b.style.door;
      face(box, area, solid, undefined, cut(ax));
      const middle = (ax[0] + ax[1]) / 2;
      const high = Math.min(az[1], most(middle)) - az[0];
      if (fill === "drawer" && high > 2) {
        const at = high > 9 ? az[0] + high - 2.5 : az[0] + high / 2;
        if (ax[1] - ax[0] > 32)
          for (const k of [-0.27, 0.27]) pull(box, middle + (ax[1] - ax[0]) * k, at, "across");
        else pull(box, middle, at, "across");
      }
      continue;
    }
    const pair = !side.inner && w >= PAIR && x[1] - x[0] > PAIR + 0.01;
    const middle = (ax[0] + ax[1]) / 2;
    const doors: [Span, "left" | "right"][] = pair
      ? [
          [[ax[0], middle - GAP], "left"],
          [[middle + GAP, ax[1]], "right"],
        ]
      : [[ax, side.inner ? (side.inner.at === "a" ? "left" : "right") : (hinge ?? "left")]];
    // Within reach: near the top of a low door, and the foot of a high one.
    const [from, to] = [b.z + az[0], b.z + az[1]];
    const reach = to < 44 ? az[1] - 4.5 : from > 44 ? az[0] + 4.5 : Math.max(az[0] + 4, 38 - b.z);
    for (const [dx, hinges] of doors) {
      const glazed = fill === "glass" ? glass : undefined;
      const look = b.style.door === "glass" ? "shaker" : b.style.door;
      face(box, { x: dx, z: az }, look, glazed, cut(dx));
      const px = hinges === "left" ? dx[1] - 1.25 : dx[0] + 1.25;
      const at = Math.min(reach, most(px) - 5);
      if (at > az[0] + 2.5 && side.inner?.handle !== false) pull(box, px, at, "up");
    }
  }
}

/** An appliance as a simple shape that one knows it by [FIX-04, FIX-05]. */
export function applianceLook(type: ApplianceType, b: UnitBox): UnitLook {
  const boards: Board[] = [];
  const box = makeBox(boards);
  const { width: w, depth: d } = b;
  const h = APPLIANCES[type].height ?? b.height;
  const [g, f]: [Span, Span] = [
    [0.2, w - 0.2],
    [-1, 0],
  ];
  const bar = (x: Span, z: number, y = -1) => {
    box(x, [y - 1.6, y - 1], [z - 0.4, z + 0.4], STEEL);
    for (const at of [x[0] + 0.6, x[1] - 1.2])
      box([at, at + 0.6], [y - 1, y], [z - 0.3, z + 0.3], STEEL, { plain: true });
  };
  const upright = (x: number, z: Span, y = -1) => {
    box([x - 0.4, x + 0.4], [y - 1.6, y - 1], z, STEEL);
    for (const at of [z[0] + 0.6, z[1] - 1.2])
      box([x - 0.3, x + 0.3], [y - 1, y], [at, at + 0.6], STEEL, { plain: true });
  };
  const oven = (z: Span) => {
    box(g, [-1.2, 0], z, STEEL);
    const wide = w * 0.16;
    box(
      [wide, w - wide],
      [-1.3, -1.2],
      [z[0] + (z[1] - z[0]) * 0.25, z[1] - (z[1] - z[0]) * 0.32],
      DARK,
    );
    bar([2, w - 2], z[1] - 2.5, -1.2);
  };
  switch (type) {
    case "range": {
      box(g, [0, d], [3, h - 0.6], STEEL);
      box([1, w - 1], [2, d], [0, 3], DARK, { plain: true });
      box(g, [-1, d], [h - 0.6, h], DARK);
      box(g, f, [h - 4.5, h - 0.6], STEEL);
      for (let i = 0; i < 5; i++) {
        const x = (w * (i + 1)) / 6;
        box([x - 0.8, x + 0.8], [-2, -1], [h - 3.4, h - 1.8], DARK);
      }
      oven([10, h - 5]);
      box(g, f, [3, 9.6], STEEL);
      for (const [x, y] of burners(w, d)) box([x - 4, x + 4], [y - 4, y + 4], [h, h + 1], DARK);
      break;
    }
    case "cooktop":
      // The cabinet is under it; the counter carries the top.
      break;
    case "dishwasher":
      box([0, w], [TOE_BACK, d], [0, TOE], DARK, { plain: true });
      box([0, w], [0, d], [TOE, h], STEEL, { plain: true });
      box(g, f, [TOE + 0.3, h - 0.3], STEEL);
      bar([2, w - 2], h - 4);
      break;
    case "wineCooler":
      box([0, w], [TOE_BACK, d], [0, TOE], DARK, { plain: true });
      box([0, w], [0, d], [TOE, h], STEEL, { plain: true });
      box(g, f, [TOE + 0.3, h - 0.3], STEEL);
      box([2.2, w - 2.2], [-1.1, -1], [TOE + 2.5, h - 2.5], DARK);
      upright(1.4, [h * 0.35, h * 0.75]);
      break;
    case "refrigerator": {
      box(g, [0, d], [1, h], STEEL);
      box([1, w - 1], [1, d], [0, 1], DARK, { plain: true });
      const [cut, middle] = [h * 0.36, w / 2];
      const two = w >= 32;
      const doors: Span[] = two
        ? [
            [0.2, middle - 0.1],
            [middle + 0.1, w - 0.2],
          ]
        : [g];
      doors.forEach((x, i) => {
        box(x, [-2.2, 0], [cut + 0.2, h], STEEL);
        upright(two && i === 0 ? x[1] - 1.6 : x[0] + 1.6, [cut + 6, h - 8], -2.2);
      });
      box(g, [-2.2, 0], [2, cut - 0.2], STEEL);
      bar([w * 0.15, w * 0.85], cut - 3, -2.2);
      break;
    }
    case "washer":
    case "dryer": {
      box(g, [0, d], [0, h], CAB);
      box([1, w - 1], [-0.3, 0], [h - 5.5, h - 0.6], type === "washer" ? STEEL : DARK);
      const m = w / 2;
      const r = Math.min(9.5, w * 0.35);
      const c = h * 0.45;
      // A round door, near enough.
      for (const [a, k] of [
        [r, r * 0.42],
        [r * 0.78, r * 0.78],
        [r * 0.42, r],
      ] as const)
        box([m - a, m + a], [-1.2, 0], [c - k, c + k], STEEL, { plain: true });
      for (const [a, k] of [
        [r * 0.7, r * 0.3],
        [r * 0.52, r * 0.52],
        [r * 0.3, r * 0.7],
      ] as const)
        box([m - a, m + a], [-1.5, -1.2], [c - k, c + k], DARK, { plain: true });
      break;
    }
    case "ovens": {
      const low = 24;
      const each = Math.min(28, (h - low - 12) / 2);
      box([0, w], [0, d], [b.toe ? TOE : 0, h], CAB);
      if (b.toe) box([0, w], [TOE_BACK, d], [0, TOE], CAB, { plain: true });
      const x: Span = [0.2, w - 0.2];
      face(box, { x, z: [TOE + 0.1, low - 0.3] }, b.style.door);
      pull(box, w / 2, low - 3, "across");
      oven([low, low + each - 0.2]);
      oven([low + each, low + each * 2]);
      face(box, { x, z: [low + each * 2 + 0.3, h - 0.1] }, b.style.door);
      break;
    }
    case "hood": {
      const wide = Math.min(12, w * 0.4);
      box(g, [-5, d], [0, 2.5], STEEL);
      box([w * 0.14, w * 0.86], [-2.5, d], [2.5, 6], STEEL);
      box([w * 0.26, w * 0.74], [0, d], [6, 10], STEEL);
      box([(w - wide) / 2, (w + wide) / 2], [1, d], [10, h], STEEL);
      break;
    }
    case "microwave": {
      const high = Math.min(17, h - 1);
      const z0 = b.kind === "tall" ? 40 : 0;
      if (h - z0 - high > 1) box([0, w], [0, d], [z0 + high, h], CAB);
      if (h - z0 - high > 6)
        face(box, { x: [0.1, w - 0.1], z: [z0 + high + 0.2, h - 0.1] }, b.style.door);
      if (z0) {
        box([0, w], [0, d], [TOE, z0], CAB);
        box([0, w], [TOE_BACK, d], [0, TOE], CAB, { plain: true });
        face(box, { x: [0.1, w - 0.1], z: [TOE + 0.1, z0 - 0.2] }, b.style.door);
      }
      box(g, [-1.5, d], [z0, z0 + high], STEEL);
      box([1.2, w * 0.72], [-1.7, -1.5], [z0 + 1.5, z0 + high - 1.5], DARK);
      upright(w * 0.77, [z0 + 2.5, z0 + high - 2.5], -1.5);
      break;
    }
  }
  return { boards, glass: [] };
}

/** The middles of the burners, seen from above. */
export const burners = (w: number, d: number): [number, number][] =>
  [0.27, 0.73].flatMap((a) => [0.3, 0.72].map((b): [number, number] => [w * a, d * b]));

export function unitLook(u: CabinetUnit, b: UnitBox): UnitLook {
  const { content } = u;
  switch (content.kind) {
    case "appliance":
      return content.type === "cooktop"
        ? cabinetLook(b, { fill: "drawer" })
        : applianceLook(content.type, b);
    case "gap":
      return { boards: [], glass: [] };
    case "filler":
    case "corner": {
      const boards: Board[] = [];
      const box = makeBox(boards);
      const low = b.toe ? TOE : 0;
      box([0, b.width], [content.kind === "filler" ? -0.7 : 0, b.depth], [low, b.height], CAB, {
        ...(content.kind === "filler" ? { plain: true } : {}),
      });
      if (b.toe) box([0, b.width], [TOE_BACK, b.depth], [0, low], CAB, { plain: true });
      return { boards, glass: [] };
    }
    case "cabinet":
      return cabinetLook(b, frontOf(u, b.kind), !!content.sink);
  }
}
