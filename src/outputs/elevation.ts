/** An elevation for paper [OUT-01]: its lines, the ground, and how high and wide it is. */

import { type Side, sideRight } from "../derive/dimensions.ts";
import { levelGraph } from "../derive/levelGraph.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { formatAbout } from "../model/format.ts";
import { floorHeights } from "../model/levels.ts";
import type { Building } from "../model/types.ts";
import type { Prim } from "../plan/primitives.ts";
import type { Lines } from "./hiddenLines.ts";

export const ELEVATIONS: readonly Side[] = ["front", "right", "back", "left"];

const round = (v: number) => Math.round(v * 100) / 100;
const path = (id: string, style: Prim["style"], d: string): Prim => ({
  id,
  layer: "walls",
  style,
  kind: "path",
  d,
});

/** `text` is the size of the lettering, in the building's inches. */
export function elevationPrims(
  b: Building,
  side: Side,
  lines: Lines,
  { text, dims, ground }: { text: number; dims: boolean; ground?: readonly P2[] },
): Prim[] {
  if (!lines.length) return [];
  let d = "";
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < lines.length; i += 4) {
    const [ax, ay, bx, by] = lines.subarray(i, i + 4) as unknown as [
      number,
      number,
      number,
      number,
    ];
    d += `M${round(ax)} ${round(-ay)}L${round(bx)} ${round(-by)}`;
    x0 = Math.min(x0, ax, bx);
    x1 = Math.max(x1, ax, bx);
    z0 = Math.min(z0, ay, by);
    z1 = Math.max(z1, ay, by);
  }
  const wide = 4 * text;
  const [west, east] = [x0 - wide, x1 + wide];
  // The ground, as far as the drawing goes. What's under it isn't drawn.
  const level = (ground ?? []).filter(([x]) => x > west && x < east);
  const [first, last] = [level[0]?.[1] ?? z0, level.at(-1)?.[1] ?? z0];
  const line: P2[] = [[west, first], ...level, [east, last]];
  const deep = Math.min(z0, ...line.map((p) => p[1])) - 2;
  const go = (points: readonly P2[], down = 0) =>
    points.map(([x, z], i) => `${i || down ? "L" : "M"}${round(x)} ${round(down - z)}`).join("");
  const under = `${go(line)}L${east} ${-deep}L${west} ${-deep}Z`;
  const edge = `${go(line)}${go([...line].reverse(), text * 0.25)}Z`;
  const buried =
    z0 < Math.min(...line.map((p) => p[1])) - 0.5 || level.some(([, z]) => z > z0 + 0.5);
  const out: Prim[] = [path("lines", "thin", d)];
  if (buried) out.push(path("under", "paper", under));
  out.push(path("ground", "wall", edge));
  z0 = Math.min(...line.map((p) => p[1]));
  if (!dims) return out;

  const across = sideRight[side];
  const label = (id: string, x: number, z: number, words: string, angle = 0): Prim => ({
    id,
    layer: "dims",
    style: "dim",
    kind: "text",
    x,
    y: z,
    text: words,
    ...(angle ? { angle } : {}),
  });
  const tick = text * 0.35;
  /** A dimension with a slanted stroke at each end. */
  const measure = (id: string, a: readonly [number, number], c: readonly [number, number]) => {
    const upright = a[0] === c[0];
    const slant = ([x, z]: readonly [number, number]) =>
      `M${x - tick} ${-(z - tick)}L${x + tick} ${-(z + tick)}`;
    out.push(
      path(id, "thin", `M${a[0]} ${-a[1]}L${c[0]} ${-c[1]}${slant(a)}${slant(c)}`),
      label(
        `${id}:text`,
        (a[0] + c[0]) / 2 - (upright ? text * 0.8 : 0),
        (a[1] + c[1]) / 2 + (upright ? 0 : text * 0.8),
        formatAbout(Math.hypot(c[0] - a[0], c[1] - a[1])),
        upright ? 90 : 0,
      ),
    );
  };
  // To the outside of the walls, as in the plan.
  const xs = Object.values(b.levels)
    .flatMap((l) => levelGraph(l).outlines.flat())
    .map(([x, y]) => x * across[0] + y * across[1]);
  const below = z0 - 2.6 * text;
  if (xs.length) measure("width", [Math.min(...xs), below], [Math.max(...xs), below]);
  measure("height", [x0 - 2.5 * text, z0], [x0 - 2.5 * text, z1]);
  // Each floor, on the right.
  const floors = floorHeights(b);
  for (const id of b.levelOrder) {
    const [level, z] = [b.levels[id], floors.get(id)];
    if (!level || z === undefined || z < z0 - 0.01) continue;
    const words = z ? `${level.name}, ${z < 0 ? "−" : "+"}${formatAbout(Math.abs(z))}` : level.name;
    const from = x1 + text;
    out.push(
      path(`floor:${id}`, "thin", `M${from} ${-z}L${from + 3 * text} ${-z}`),
      label(`floor:${id}:text`, from + 3.5 * text + (words.length * 0.56 * text) / 2, z, words),
    );
  }
  return out;
}
