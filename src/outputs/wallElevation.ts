/** A wall of a room for paper [VIEW-03, OUT-01]: its lines, its outline, and its cabinets' sizes. */

import { onLine } from "../derive/cabinetPlaces.ts";
import { isRun, placedUnits } from "../derive/cabinetRuns.ts";
import { itemCorners } from "../derive/items.ts";
import { formatAbout } from "../model/format.ts";
import type { Prim } from "../plan/primitives.ts";
import { type FaceWall, wallItems } from "../tools/wallItems.ts";
import type { Lines } from "./hiddenLines.ts";

const round = (v: number) => Math.round(v * 100) / 100;
/** Points closer than this get one stroke. */
const SAME = 0.6;

const merged = (all: readonly number[]) => {
  const out: number[] = [];
  for (const v of all.toSorted((a, b) => a - b))
    if (v - (out.at(-1) ?? -Infinity) > SAME) out.push(v);
  return out;
};

/** The lines go along the wall from its left end, and up from the level's floor. */
export function wallPrims(
  wall: FaceWall,
  lines: Lines,
  { text, dims }: { text: number; dims: boolean },
): Prim[] {
  const { view, level } = wall;
  const [x0, x1] = view.x;
  const [z0, z1] = view.z;
  let d = "";
  for (let i = 0; i < lines.length; i += 4) {
    const [ax, ay, bx, by] = [0, 1, 2, 3].map((k) => round(lines[i + k] as number)) as [
      number,
      number,
      number,
      number,
    ];
    d += `M${ax} ${-ay}L${bx} ${-by}`;
  }
  const out: Prim[] = [];
  const path = (id: string, style: Prim["style"], p: string) =>
    out.push({ id, layer: "walls", style, kind: "path", d: p });
  if (d) path("lines", "thin", d);
  // The room, cut open: a thick line around it, unless its ceiling slopes.
  const e = text * 0.12;
  const ring = [x0 - e, x1 + e, z0 - e, z1 + e].map(round);
  const hole = `M${x0} ${-z0}L${x0} ${-z1}L${x1} ${-z1}L${x1} ${-z0}Z`;
  const [a, b, c, f] = ring as [number, number, number, number];
  if (!level.attic) path("room", "wall", `M${a} ${-c}L${b} ${-c}L${b} ${-f}L${a} ${-f}Z${hole}`);
  if (!dims) return out;

  const tick = text * 0.35;
  const slant = (x: number, z: number) => `M${x - tick} ${-(z - tick)}L${x + tick} ${-(z + tick)}`;
  /** A string of sizes, side by side or one over the other. */
  const string = (id: string, at: number, upright: boolean, marks: readonly number[]) => {
    const on = (v: number): [number, number] => (upright ? [at, v] : [v, at]);
    const [a, b] = [on(marks[0] as number), on(marks.at(-1) as number)];
    path(
      id,
      "thin",
      `M${a[0]} ${-a[1]}L${b[0]} ${-b[1]}${marks.map((v) => slant(...on(v))).join("")}`,
    );
    marks.slice(1).forEach((to, i) => {
      const from = marks[i] as number;
      const words = formatAbout(to - from);
      // Where there's no room for it, the string goes without.
      if (words.length * 0.56 * text > to - from) return;
      const [x, z] = on((from + to) / 2);
      out.push({
        id: `${id}:${i}`,
        layer: "dims",
        style: "dim",
        kind: "text",
        x: upright ? x - text * 0.8 : x,
        y: upright ? z : z + text * 0.8,
        text: words,
        ...(upright ? { angle: 90 } : {}),
      });
    });
  };
  const items = wallItems({ ...wall, floor: 0 });
  const along = ([a, b]: readonly [number, number], z: (i: (typeof items)[number]) => boolean) =>
    items.filter(z).flatMap(({ i }) => {
      const xs = itemCorners(i).map((p) => onLine(view.line, p)[0]);
      const left = Math.min(...xs);
      const parts = isRun(i) ? placedUnits(i).map((u) => left + u.x) : [];
      return [left, Math.max(...xs), ...parts].filter((v) => v > a && v < b);
    });
  const low = along(view.x, ({ i }) => i.z < 20);
  const high = along(view.x, ({ i }) => i.z >= 20);
  const row = 2.4 * text;
  let under = z0 - row;
  if (low.length) {
    string("low", under, false, merged([x0, x1, ...low]));
    under -= row;
  }
  string("width", under, false, [x0, x1]);
  if (high.length) string("high", z1 + row * 0.7, false, merged([x0, x1, ...high]));
  const heights = items.flatMap(({ z }) => z.filter((v) => v > z0 + 1 && v < z1 - 1));
  let beside = x0 - row * 0.8;
  if (heights.length) {
    string("heights", beside, true, merged([z0, z1, ...heights]));
    beside -= row;
  }
  string("height", beside, true, [z0, z1]);
  return out;
}
