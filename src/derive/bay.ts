/**
 * Bay windows (design §9.1) [OPEN-08]: a wide hole in a wall, and in front of it walls with a
 * window in each, on a seat or a floor of their own, under a small roof. X runs along the wall
 * from the opening's middle, Y goes out from the middle of the wall, and Z is up from the sill.
 */

import { SURFACES } from "../data/looks.ts";
import { BAY } from "../data/openings.ts";
import { buildRoof, type RoofEdgeSpec } from "../geometry/roofs/roof.ts";
import type { Prism, SolidSpec } from "../geometry/solids.ts";
import type { Opening, Role } from "../model/types.ts";
import { fixed, type Surface } from "./finishes.ts";
import type { WallAxes } from "./openings.ts";
import { unitSpec } from "./units.ts";
import type { P2 } from "./wallGraph.ts";

const THICK = 5;
/** Its floor and ceiling, and its roof. */
const SLAB = 4;
const ROOF = 4;
const PITCH = 4;
const OVERHANG = 6;
/** How far it starts inside the wall's face. */
const EMBED = 0.5;
/** Windows start this high above the floor, if there's no seat. */
const LOW_SILL = 24;

export interface BayWindow {
  /** The middle of it, and its direction along its wall. */
  at: P2;
  angle: number;
  width: number;
}

export interface BayShape {
  /** From the wall, around the outside and the inside. */
  outer: [P2, P2, P2, P2];
  inner: [P2, P2, P2, P2];
  windows: BayWindow[];
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function bayShape(o: Pick<Opening, "width" | "bay">, thickness: number): BayShape {
  const { depth, angle } = o.bay ?? BAY;
  const a = (Math.min(90, Math.max(20, angle)) * Math.PI) / 180;
  const half = o.width / 2;
  const y0 = thickness / 2;
  const slant = angle >= 90 ? 0 : 1 / Math.tan(a);
  // The front keeps some width, however deep it's asked to be.
  const most = slant ? (half - 9) / slant : Number.POSITIVE_INFINITY;
  const d = Math.max(2, Math.min(depth - THICK, most));
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const start = y0 - EMBED;
  const end = y0 + d;
  const inX = (y: number) => -half + (y - y0) * slant;
  const outX = (y: number) => -half - THICK * s + (y - y0 - THICK * c) * slant;
  const side = (at: (y: number) => number, far: number): [P2, P2, P2, P2] => {
    const [x0, x1] = [r3(at(start)), r3(at(far))];
    return [
      [x0, r3(start)],
      [x1, r3(far)],
      [-x1, r3(far)],
      [-x0, r3(start)],
    ];
  };
  const outer = side(outX, end + THICK);
  const inner = side(inX, end);
  const windows: BayWindow[] = [];
  const flank = d / s;
  const wide = Math.floor(flank - 8);
  if (wide >= 10) {
    const x = (inX(y0) + inX(end)) / 2 - (THICK / 2) * s;
    const y = (y0 + end) / 2 + (THICK / 2) * c;
    windows.push({ at: [r3(x), r3(y)], angle: a, width: wide });
    windows.push({ at: [r3(-x), r3(y)], angle: -a, width: wide });
  }
  const front = -2 * inX(end);
  const count = Math.max(1, Math.round(front / 44));
  const each = Math.floor((front - 2) / count - 6);
  if (each >= 8)
    for (let i = 0; i < count; i++)
      windows.push({
        at: [r3(((i + 0.5) / count - 0.5) * (front - 2)), r3(end + THICK / 2)],
        angle: 0,
        width: each,
      });
  return { outer, inner, windows };
}

/** A bay's floor from the wall's inside, and what it covers beyond the wall. */
export function bayFloor(
  o: Pick<Opening, "width" | "bay">,
  thickness: number,
): { inside: number; outside: number } {
  const { outer, inner } = bayShape(o, thickness);
  const beyond = (ring: readonly P2[]) => {
    const [[x0, y0], [x1, y1]] = ring as [P2, P2];
    return (y1 - y0) * (Math.abs(x0) + Math.abs(x1));
  };
  return { inside: o.width * thickness + beyond(inner), outside: beyond(outer) };
}

/** From a bay's own place to the plan. */
export function bayPlace(w: WallAxes, o: Pick<Opening, "at" | "swing">): (p: P2) => P2 {
  const out = o.swing === "left" ? 1 : -1;
  const middle = (w.left + w.right) / 2;
  return ([x, y]) => {
    const [along, left] = [o.at + x * out, middle + y * out];
    return [
      w.origin[0] + w.u[0] * along - w.u[1] * left,
      w.origin[1] + w.u[1] * along + w.u[0] * left,
    ];
  };
}

/** Everything but the trim around its hole. */
export function bayParts(
  o: Pick<Opening, "width" | "height" | "sill" | "bay" | "grille">,
  thickness: number,
  floor: number,
  /** Of a role, indoors or not. */
  as: (role: Role) => Surface,
): {
  part: string;
  spec: SolidSpec;
  at: readonly [number, number, number];
  angle: number;
  surfaces: Surface[];
  glass?: true;
}[] {
  const { outer, inner, windows } = bayShape(o, thickness);
  const height = r3(o.height);
  // Counter-clockwise seen from above, so from the right.
  const ring = [...outer].reverse();
  const hole = [...inner];
  const seat = o.sill > 0.5;
  const low = seat ? Math.max(4, LOW_SILL - o.sill) : LOW_SILL;
  const high = Math.max(8, height - low - 5);
  const faces = (slot: number) =>
    [0, 1, 2].map((n) => ({ line: [ring[n], ring[n + 1]] as [P2, P2], slot }));
  const prisms: Prism[] = [
    {
      outline: [ring],
      z: [seat ? -SLAB : -r3(floor), 0],
      slot: 2,
      ...(seat ? {} : { faces: faces(1) }),
    },
    {
      outline: [[...ring, ...hole]],
      z: [0, height],
      slot: 0,
      faces: faces(1),
      cuts: windows.map(({ at, angle, width }) => {
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const [h, t] = [width / 2, THICK / 2 + 1];
        const corners: P2[] = [
          [-h, -t],
          [h, -t],
          [h, t],
          [-h, t],
        ];
        return {
          outline: corners.map(
            ([x, y]): P2 => [r3(at[0] + x * c - y * s), r3(at[1] + x * s + y * c)],
          ),
          z: [r3(low), r3(low + high)] as [number, number],
          slot: 2,
        };
      }),
    },
    { outline: [ring], z: [height, height + SLAB], slot: 0, faces: faces(2) },
  ];
  const at = [0, 0, 0] as const;
  const out: ReturnType<typeof bayParts> = [
    {
      part: "walls",
      spec: { prisms },
      at,
      angle: 0,
      surfaces: [as("wall"), as("siding"), as("outTrim")],
    },
  ];
  const slope: RoofEdgeSpec = { kind: "slope", pitch: PITCH, overhang: OVERHANG };
  const back: RoofEdgeSpec = { kind: "gable", pitch: PITCH, overhang: 0 };
  const result = buildRoof({
    outline: ring,
    edges: [slope, slope, slope, back],
    bearing: height + SLAB + 2,
  });
  if (result.ok)
    out.push({
      part: "roof",
      spec: {
        prisms: [],
        roof: {
          own: {
            faces: result.roof.faces.map((f) =>
              f.loops.map((l) => l.map((p) => [r3(p[0]), r3(p[1]), r3(p[2])] as const)),
            ),
            eave: r3(result.roof.eave),
            top: r3(result.roof.top),
            walls: ring,
            rest: height,
            thickness: ROOF,
          },
          layers: [],
          rooms: [],
          cuts: [],
        },
      },
      at,
      angle: 0,
      surfaces: [as("roof"), as("outTrim"), as("outTrim")],
    });
  for (const [i, w] of windows.entries()) {
    const { solid, glass } = unitSpec({
      type: w.angle === 0 && w.width > 44 ? "fixed" : "doubleHung",
      width: w.width,
      height: r3(high),
      thickness: THICK,
      ...(o.grille ? { grille: o.grille } : {}),
    });
    const base = { at: [w.at[0], w.at[1], low] as const, angle: w.angle };
    out.push({
      ...base,
      part: `window:${i}`,
      spec: solid,
      surfaces: [as("outTrim"), as("outTrim"), as("trim"), as("trim")],
    });
    if (glass)
      out.push({
        ...base,
        part: `window:${i}:glass`,
        spec: glass,
        surfaces: [fixed(SURFACES.glass)],
        glass: true,
      });
  }
  return out;
}
