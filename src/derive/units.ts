/**
 * Doors and windows as solids (design §9.1) [OPEN-01, OPEN-05, OPEN-06]: a frame with its trim, and
 * what fills it. X runs along the wall from the opening's middle, Y is across from the wall's
 * middle, and Z is up from the sill. Everything is an outline in X and Z with a thickness.
 */

import {
  BAR,
  doorSpan,
  GRILLE_PANES,
  headRise,
  LIGHT,
  takesLights,
} from "../data/openingStyles.ts";
import { isWindow } from "../data/openings.ts";
import { CASINGS, type CasingLook, OUTSIDE_CASING } from "../data/profiles.ts";
import type { Vec2, Vec3 } from "../geometry/kernel/interface.ts";
import type { Prism, SolidSpec } from "../geometry/solids.ts";
import type { DoorStyle, GarageStyle, Grille, Opening, TrimChoice } from "../model/types.ts";

/** Surfaces of a unit, in order, on the side Y goes to. Those of the other side come after them. */
export const UNIT_SLOTS = { trim: 0, fill: 1 } as const;
const BACK = 2;
const { trim, fill } = UNIT_SLOTS;

const FRAME = 1.5;
const SASH = 2;
const MUNTIN = 0.75;

type Span = readonly [number, number];
/** A height, or one that follows the arch. */
type Top = number | ((x: number) => number);
/** An area with straight sides and foot. */
interface Area {
  x: Span;
  low: number;
  top: Top;
}

export interface Unit
  extends Pick<
    Opening,
    "type" | "width" | "height" | "head" | "style" | "grille" | "sidelights" | "transom"
  > {
  thickness: number;
  /** The trim around it, on the side Y goes to and on the other. None is flat. */
  casing?: (TrimChoice | undefined)[];
  /** Whether its hinges are at the end X starts from. */
  hinge?: Opening["hinge"];
}

const topAt = (top: Top, x: number) => (typeof top === "number" ? top : top(x));

const round = (v: number) => Math.round(v * 1000) / 1000;

/** The outline of an area, counter-clockwise from its lower left corner. */
function around({ x: [x0, x1], low, top }: Area, inset = 0): Vec2[] {
  const [a, b, z] = [x0 + inset, x1 - inset, low + inset];
  const n = typeof top === "number" ? 1 : Math.max(4, Math.ceil((b - a) / 2.5));
  const out: Vec2[] = [
    [a, z],
    [b, z],
  ];
  for (let i = n; i >= 0; i--) {
    const x = a + ((b - a) * i) / n;
    out.push([x, Math.max(z + 0.01, topAt(top, x) - inset)]);
  }
  return out.map(([x, y]): Vec2 => [round(x), round(y)]);
}

const inside = (a: Area, [x, z]: Vec2) =>
  x > a.x[0] && x < a.x[1] && z > a.low && z < topAt(a.top, x);

/** The part of a line within an area. */
function clip(a: Area, p: Vec2, q: Vec2): [Vec2, Vec2] | undefined {
  const at = (t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const n = 60;
  const hits = Array.from({ length: n + 1 }, (_, i) => i / n).filter((t) => inside(a, at(t)));
  const [first, last] = [hits[0], hits.at(-1)];
  if (first === undefined || last === undefined) return undefined;
  const edge = (from: number, step: number) => {
    let [good, bad] = [from, from + step];
    for (let i = 0; i < 20; i++) {
      const m = (good + bad) / 2;
      if (inside(a, at(m))) good = m;
      else bad = m;
    }
    return at(good);
  };
  return [edge(first, -1 / n), edge(last, 1 / n)];
}

interface Panel extends Area {
  kind: "raised" | "flat" | "glass" | "planks";
  /** Panes across and up. */
  panes?: readonly [number, number];
}

/** The panels of a door's leaf. */
function panels(leaf: Area, style: DoorStyle | "sidelight" | "carriage"): Panel[] {
  const { x, low } = leaf;
  const height = topAt(leaf.top, (x[0] + x[1]) / 2) - low;
  const wide = x[1] - x[0];
  const k = Math.min(1, height / 80, 1);
  const stile = Math.min(4.5, wide / 6);
  const foot = low + 9 * k;
  const head: Top = typeof leaf.top === "number" ? leaf.top - stile : inset(leaf.top, stile);
  const [a, b] = [x[0] + stile, x[1] - stile];
  const columns = (n: number, low: number, top: Top, kind: Panel["kind"], more = {}): Panel[] => {
    const count = wide < 20 ? 1 : n;
    const gap = Math.min(4, wide / 8);
    const each = (b - a - gap * (count - 1)) / count;
    return Array.from({ length: count }, (_, i) => ({
      x: [a + i * (each + gap), a + i * (each + gap) + each] as const,
      low,
      top,
      kind,
      ...more,
    }));
  };
  const at = (share: number) => low + share * k;
  switch (style) {
    case "flush":
      return [];
    case "panel2":
      return [...columns(1, foot, at(33), "raised"), ...columns(1, at(39), head, "raised")];
    case "panel5": {
      const end = typeof head === "number" ? head : at(75.5);
      const each = (end - foot - 4 * 4 * k) / 5;
      return Array.from({ length: 5 }, (_, i) => foot + i * (each + 4 * k)).flatMap((z, i) =>
        columns(1, z, i === 4 ? head : z + each, "raised"),
      );
    }
    case "panel6":
      return [
        ...columns(2, foot, at(33), "raised"),
        ...columns(2, at(39), at(62), "raised"),
        ...columns(2, at(66), head, "raised"),
      ];
    case "french":
      return columns(1, foot, head, "glass", { panes: [wide < 20 ? 1 : wide < 30 ? 2 : 3, 5] });
    case "halfGlass":
      return [
        ...columns(2, foot, at(34), "raised"),
        ...columns(1, at(40), head, "glass", { panes: [3, 3] }),
      ];
    case "craftsman":
      return [
        ...columns(3, foot, at(55), "flat"),
        ...columns(1, at(61), head, "glass", { panes: [3, 1] }),
      ];
    case "sidelight":
      return [
        ...columns(1, foot, at(22), "raised"),
        ...columns(1, at(26), head, "glass", { panes: [1, 3] }),
      ];
    case "carriage":
      return [
        ...columns(1, low + 5, low + height * 0.66, "planks"),
        ...columns(1, low + height * 0.66 + 4, head, "glass", { panes: [3, 2] }),
      ];
  }
}

const arcs = new WeakMap<(x: number) => number, (inset: number) => (x: number) => number>();
/** The same arch, further in all around. */
const inset = (top: (x: number) => number, by: number) => arcs.get(top)?.(by) ?? top;

function arch(half: number, height: number, rise: number) {
  const r = (half * half + rise * rise) / (2 * rise);
  const z = height - r;
  const make = (d: number): ((x: number) => number) => {
    const f = (x: number) => z + Math.sqrt(Math.max(0, (r - d) ** 2 - x * x));
    arcs.set(f, (by) => make(d + by));
    return f;
  };
  return make;
}

interface Look {
  solid: SolidSpec;
  /** Drawn see-through, so it's a piece of its own. */
  glass?: SolidSpec;
}

/** A part of a door that moves as it opens. */
export interface Leaf extends Look {
  /** Where it is across the opening. */
  x: Span;
}

type UnitSpec = Look & { leaves: Leaf[] };
const units = new Map<string, UnitSpec>();
const MOST_UNITS = 500;

/** Those that look the same are the same object, so nothing may change them. */
export function unitSpec(o: Unit): UnitSpec {
  const key = JSON.stringify(o);
  let spec = units.get(key);
  if (!spec) {
    // While one is resized, every size passes by.
    if (units.size >= MOST_UNITS) units.clear();
    spec = makeUnit(o);
    units.set(key, spec);
  }
  return spec;
}

function makeUnit(o: Unit): UnitSpec {
  const { type, width, height } = o;
  const [w, t] = [width / 2, o.thickness / 2];
  const window = isWindow(type);
  const solid: Prism[] = [];
  const glass: Prism[] = [];
  const loops: Vec3[][] = [];
  const frame = { solid, glass, loops };
  /** What's being made: the frame, or a leaf. */
  let now = frame;
  const moving: Leaf[] = [];
  const made = ({ solid, glass, loops }: typeof frame): Look => ({
    solid: { prisms: solid, loops },
    ...(glass.length ? { glass: { prisms: glass } } : {}),
  });
  const moves = (x: Span, make: () => void) => {
    now = { solid: [], glass: [], loops: [] };
    make();
    moving.push({ x, ...made(now) });
    now = frame;
  };
  const rise = headRise(o);
  const curve = rise ? arch(w, height, rise) : undefined;
  /** The top, this much further in, or out. */
  const over = (d: number): Top => curve?.(d) ?? height - d;
  const slab = (outline: Vec2[][], y: Span, slot: number, to = now.solid) =>
    to.push({
      outline,
      z: [round(y[0]), round(y[1])],
      slot: to === now.glass || y[0] + y[1] > -0.01 ? slot : slot + BACK,
      upright: true,
      ...(to === now.glass ? {} : { sides: [slot, slot + BACK] as [number, number] }),
    });
  /** Lines around something, on both sides at this distance from the middle. */
  const line = (ring: Vec2[], y: number, both = true) => {
    for (const k of both ? [1, -1] : [1]) now.loops.push(ring.map(([x, z]): Vec3 => [x, y * k, z]));
  };
  const box = ([x0, x1]: Span, [z0, z1]: Span): Vec2[] => [
    [round(x0), round(z0)],
    [round(x1), round(z0)],
    [round(x1), round(z1)],
    [round(x0), round(z1)],
  ];
  const f = Math.min(FRAME, width / 8);

  /** Around the hole, from one distance outside it to another. Doors have none at the floor. */
  const surround = (outer: number, inner: number, y: Span, closed = window) => {
    const at = (d: number): Area => ({
      x: [-w - d, w + d],
      low: closed ? -d : 0,
      top: over(-d),
    });
    const [big, small] = [around(at(outer)), around(at(inner))];
    if (closed) return slab([big, [...small].reverse()], y, trim);
    // Up the inside, over, down, and back around the outside.
    const [foot0, foot1, ...rest] = small as [Vec2, Vec2, ...Vec2[]];
    const [out0, out1, ...outer1] = big as [Vec2, Vec2, ...Vec2[]];
    slab([[out0, foot0, ...rest.reverse(), foot1, out1, ...outer1]], y, trim);
  };
  // The frame lines the hole, a hair inside it so that the two don't flicker.
  // Each half belongs to its own side.
  surround(-0.02, -f, [0, t]);
  surround(-0.02, -f, [-t, 0]);
  // The trim's outline and the hole's. Every edge of every part would be a tangle of lines.
  const hole: Area = { x: [-w, w], low: 0, top: over(0) };
  /** The trim on one side: 1 is where Y goes. */
  const casing = (k: 1 | -1, { profile, size }: TrimChoice) => {
    const look = (CASINGS[profile] ?? CASINGS.flat) as CasingLook;
    const across = (from: number, to: number): Span =>
      k > 0 ? [t + from, t + to] : [-t - to, -t - from];
    const stool = window && !!look.stool;
    const closed = window && !stool;
    const head = rise ? undefined : look.head;
    const mark = (ring: Vec2[], y: number) => line(ring, k * (t + y), false);
    const board = (x: Span, z: Span, proud: number) => {
      const ring = box(x, z);
      slab([ring], across(0, proud), trim);
      mark(ring, proud);
    };
    const [proud] = look.rings.map((r) => r[2]).sort((a, b) => b - a) as [number];
    if (head) {
      for (const x of [
        [-w - size, -w],
        [w, w + size],
      ] as Span[])
        board(x, [closed ? -size : 0, height], proud);
      const high = size * head.size;
      board([-w - size - 0.5, w + size + 0.5], [height, height + high], head.proud);
      if (head.cap)
        board(
          [-w - size - 1.25, w + size + 1.25],
          [height + high, height + high + head.cap],
          head.proud + 0.75,
        );
    } else {
      for (const [from, to, out] of look.rings) {
        surround(size * to, size * from, across(0, out), closed);
        const d = size * to;
        mark(around({ x: [-w - d, w + d], low: closed ? -d : 0, top: over(-d) }), out);
      }
    }
    mark(around(hole), look.rings[0]?.[2] ?? proud);
    if (!stool) return;
    board([-w - size - 0.75, w + size + 0.75], [-1, 0], 1.75);
    board([-w - size + 0.25, w + size - 0.25], [-1 - size * 0.8, -1], 0.6);
  };
  const [front, back] = o.casing ?? [OUTSIDE_CASING, OUTSIDE_CASING];
  if (front) casing(1, front);
  if (back) casing(-1, back);

  const bar = (a: Area, p: Vec2, q: Vec2, y: number, slot: number) => {
    const c = clip(a, p, q);
    if (!c) return;
    const [[x0, z0], [x1, z1]] = c;
    const l = Math.hypot(x1 - x0, z1 - z0);
    if (l < 0.5) return;
    const [dx, dz] = [((x1 - x0) / l) * (MUNTIN / 2), ((z1 - z0) / l) * (MUNTIN / 2)];
    const ring = (
      [
        [x0 + dz, z0 - dx],
        [x1 + dz, z1 - dx],
        [x1 - dz, z1 + dx],
        [x0 - dz, z0 + dx],
      ] as Vec2[]
    ).map(([x, z]): Vec2 => [round(x), round(z)]);
    slab([ring], [y - 0.4, y + 0.4], slot);
    line(ring, y + 0.4, false);
    line(ring, y - 0.4, false);
  };
  const grid = (a: Area, [across, up]: readonly [number, number], y: number, slot: number) => {
    const [x0, x1] = a.x;
    const high = topAt(a.top, (x0 + x1) / 2);
    for (let i = 1; i < across; i++) {
      const x = x0 + ((x1 - x0) * i) / across;
      bar(a, [x, a.low - 1], [x, high + 60], y, slot);
    }
    for (let i = 1; i < up; i++) {
      const z = a.low + ((high - a.low) * i) / up;
      bar(a, [x0 - 1, z], [x1 + 1, z], y, slot);
    }
  };
  const grilled = (a: Area, grille: Grille, y: number, halves: boolean) => {
    const [x0, x1] = a.x;
    const high = topAt(a.top, (x0 + x1) / 2);
    const panes = GRILLE_PANES[grille];
    if (panes) {
      const up = halves ? panes[1] : panes[1] * (high - a.low < 30 ? 1 : 2);
      grid(a, [panes[0], up], y, fill);
    } else if (grille === "prairie") {
      const d = Math.min(5, (x1 - x0) / 5);
      for (const x of [x0 + d, x1 - d]) bar(a, [x, a.low - 1], [x, high + 60], y, fill);
      for (const z of [a.low + d, high - d]) bar(a, [x0 - 1, z], [x1 + 1, z], y, fill);
    } else {
      // Diamonds, a little taller than wide.
      const n = Math.max(2, Math.round((x1 - x0) / 7));
      const each = (x1 - x0) / n;
      const tall = each * 1.3;
      const rows = Math.ceil((high - a.low) / tall) + 1;
      for (let i = -rows; i <= n + rows; i++) {
        const x = x0 + each * (i + 0.5);
        bar(a, [x, a.low - 1], [x + each * rows, a.low - 1 + tall * rows], y, fill);
        bar(a, [x, a.low - 1], [x - each * rows, a.low - 1 + tall * rows], y, fill);
      }
    }
  };
  /** A frame around glass. */
  const sash = (x: Span, low: number, top: Top, y: number, slot: number = fill): Area => {
    const a: Area = { x, low, top };
    const pane: Area = {
      x: [x[0] + SASH, x[1] - SASH],
      low: low + SASH,
      top: typeof top === "number" ? top - SASH : inset(top, SASH),
    };
    const ring = around(pane);
    slab([around(a), [...ring].reverse()], [y - 0.75, y + 0.75], slot);
    line(ring, y + 0.75, false);
    line(ring, y - 0.75, false);
    slab([ring], [y - 0.1, y + 0.1], 0, now.glass);
    return pane;
  };
  const glazed = (x: Span, low: number, top: Top, y: number, halves = false) => {
    const pane = sash(x, low, top, y);
    if (o.grille) grilled(pane, o.grille, y, halves);
  };

  /** One leaf of a door, with its panels. */
  const leaf = (
    a: Area,
    thick: number,
    style: Parameters<typeof panels>[1],
    slot: number = fill,
  ) => {
    const list = panels(a, style);
    const half = thick / 2;
    slab([around(a), ...list.map((p) => around(p).reverse())], [-half, half], slot);
    line(around(a), half);
    for (const p of list) {
      line(around(p), half);
      if (p.kind === "glass") {
        slab([around(p)], [-0.1, 0.1], 0, now.glass);
        if (p.panes) grid(p, p.panes, 0, slot);
        continue;
      }
      slab([around(p)], [-half * 0.4, half * 0.4], slot);
      if (p.kind === "raised" && p.x[1] - p.x[0] > 5) {
        const field: Area = {
          x: [p.x[0] + 1.5, p.x[1] - 1.5],
          low: p.low + 1.5,
          top: typeof p.top === "number" ? p.top - 1.5 : inset(p.top, 1.5),
        };
        slab([around(field)], [-half * 0.75, half * 0.75], slot);
        line(around(field), half * 0.75);
      }
      if (p.kind === "planks") {
        const n = Math.max(2, Math.round((p.x[1] - p.x[0]) / 6));
        for (let i = 1; i < n; i++) {
          const x = p.x[0] + ((p.x[1] - p.x[0]) * i) / n;
          const z = topAt(p.top, x);
          line(
            [
              [x, p.low],
              [x, z],
            ],
            half * 0.4,
          );
        }
      }
    }
  };
  let head: Top = over(f);
  const inner: Span = [-w + f, w - f];
  let door: Span = inner;
  if (takesLights(type)) {
    if (o.transom) {
      const high = rise ? Math.max(rise, LIGHT) : LIGHT;
      const z = height - high;
      slab([around({ x: inner, low: z - BAR, top: z })], [-t, t], trim);
      const pane = sash(inner, z, head, 0, trim);
      if (rise) {
        // A fan.
        const [cx, r] = [0, width];
        for (let i = 1; i < 6; i++) {
          const a = (Math.PI * i) / 6;
          bar(pane, [cx, pane.low], [cx + Math.cos(a) * r, pane.low + Math.sin(a) * r], 0, trim);
        }
      } else grid(pane, [Math.max(2, Math.round(width / 12)), 1], 0, trim);
      head = z - BAR;
    }
    const [from, to] = doorSpan(o);
    const flip = o.hinge === "end" ? -1 : 1;
    // From the hinge side, which may be the other way round.
    const [a, b] = [(from - w) * flip, (to - w) * flip].sort((p, q) => p - q) as [number, number];
    door = [Math.max(inner[0], a), Math.min(inner[1], b)];
    for (const [x0, x1, m0] of [
      [inner[0], a - BAR, a - BAR],
      [b + BAR, inner[1], b],
    ] as const) {
      if (x1 - x0 < 3) continue;
      slab([around({ x: [m0, m0 + BAR], low: 0, top: head })], [-t, t], trim);
      leaf({ x: [x0, x1], low: 0.5, top: head }, 1.5, "sidelight", trim);
    }
  }
  /** Side by side, with a crack between them. */
  const leaves = (n: number, thick: number, style: Parameters<typeof panels>[1]) => {
    const each = (door[1] - door[0]) / n;
    const high: Top = typeof head === "number" ? head - 0.125 : inset(head, 0.125);
    for (let i = 0; i < n; i++) {
      const x: Span = [door[0] + each * i + 0.125, door[0] + each * (i + 1) - 0.125];
      moves(x, () => leaf({ x, low: 0.5, top: high }, thick, style));
    }
  };
  const style = (o.style ?? "flush") as DoorStyle;
  const top = height - f;
  const middle = 0;
  switch (type) {
    case "hinged":
    case "pocket":
      leaves(1, 1.5, style);
      break;
    case "double":
      leaves(2, 1.5, style);
      break;
    case "bifold":
      leaves(width > 36 ? 4 : 2, 1.25, style);
      break;
    case "garage": {
      const look = (o.style ?? "ribbed") as GarageStyle;
      if (look === "carriage") {
        leaves(width > 144 ? 4 : 2, 2, "carriage");
        break;
      }
      // Sections, the top one following the arch.
      const each = (top - 0.5) / 4;
      const section = (i: number) => {
        const low = 0.5 + each * i;
        const high: Top = i === 3 ? head : low + each;
        const a: Area = { x: inner, low: low + 0.1, top: high };
        const n = Math.max(2, Math.round(width / 26));
        const cell = (inner[1] - inner[0]) / n;
        const cells: Area[] =
          look === "paneled"
            ? Array.from({ length: n }, (_, j) => ({
                x: [inner[0] + cell * j + 2, inner[0] + cell * (j + 1) - 2] as const,
                low: low + 3,
                top: typeof high === "number" ? high - 3 : inset(high, 3),
              }))
            : [];
        slab([around(a), ...cells.map((c) => around(c).reverse())], [-1, 1], fill);
        line(around(a), 1);
        for (const c of cells) {
          slab([around(c)], [-0.5, 0.5], fill);
          line(around(c), 1);
        }
      };
      moves(inner, () => [0, 1, 2, 3].forEach(section));
      break;
    }
    case "slidingGlass":
    case "slider": {
      const low = type === "slider" ? f : 0.5;
      glazed([inner[0], middle + SASH / 2], low, head, 0.8);
      const second = () => glazed([middle - SASH / 2, inner[1]], low, head, -0.8);
      if (type === "slider") second();
      else moves([middle, inner[1]], second);
      break;
    }
    case "doubleHung": {
      const half = (f + (rise ? height - rise / 2 : top)) / 2;
      glazed(inner, half - SASH / 2, head, 0.8, true);
      glazed(inner, f, half + SASH / 2, -0.8, true);
      break;
    }
    case "casement":
      // A wide one has two sashes.
      if (width > 36) {
        glazed([inner[0], middle], f, head, 0);
        glazed([middle, inner[1]], f, head, 0);
      } else glazed(inner, f, head, 0);
      break;
    case "fixed":
      glazed(inner, f, head, 0);
      break;
    case "cased":
    case "bay":
      break;
  }
  return { ...made(frame), leaves: moving };
}

/** The parts of an opening that its unit depends on, so that equal ones share a mesh. */
export const unitOf = (
  o: Opening,
  thickness: number,
  casing?: (TrimChoice | undefined)[],
): Unit => ({
  type: o.type,
  width: round(o.width),
  height: round(o.height),
  thickness: round(thickness),
  ...(casing ? { casing } : {}),
  ...(o.head ? { head: o.head } : {}),
  ...(o.style ? { style: o.style } : {}),
  ...(o.grille ? { grille: o.grille } : {}),
  ...(o.sidelights ? { sidelights: o.sidelights, hinge: o.hinge } : {}),
  ...(o.transom ? { transom: true } : {}),
});
