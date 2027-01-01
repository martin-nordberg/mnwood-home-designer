/** Cabinets in the plan: their fronts, sinks and appliances (design §10.2) [FIX-01, FIX-06]. */

import { APPLIANCES, SEATING, SINKS } from "../data/cabinets.ts";
import { burners } from "../derive/cabinetParts.ts";
import { onRun, type PlacedUnit, placedUnits, runAxes } from "../derive/cabinetRuns.ts";
import { runAreas, susanCircle } from "../derive/cabinetShape.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { CabinetRun } from "../model/types.ts";
import { type PathOp, type Prim, pathData, polygonOps } from "./primitives.ts";

const circle = ([x, y]: P2, r: number): PathOp[] => [
  ["M", x - r, y],
  ["A", r, true, x + r, y],
  ["A", r, true, x - r, y],
  ["Z"],
];

export function* cabinetPrims(id: string, r: CabinetRun, text: number): Generator<Prim> {
  const rect = (x0: number, x1: number, y0: number, y1: number) =>
    polygonOps([onRun(r, x0, y0), onRun(r, x1, y0), onRun(r, x1, y1), onRun(r, x0, y1)]);
  const line = (a: P2, b: P2): PathOp[] => [
    ["M", ...onRun(r, ...a)],
    ["L", ...onRun(r, ...b)],
  ];
  const high = r.kind === "wall";
  const path = (part: string, ops: PathOp[], style: Prim["style"]): Prim => ({
    id: `${id}${part}`,
    layer: "items",
    style,
    kind: "path",
    d: pathData(ops),
  });
  const units = placedUnits(r);
  const areas = runAreas(r);
  yield path("", areas.flatMap(polygonOps), high ? "high" : "cabinet");
  const cuts = (areas.length > 1 ? [] : units.slice(1)).flatMap(({ x }) =>
    line([x, 0], [x, r.depth]),
  );
  if (cuts.length) yield path(":cuts", cuts, high ? "high" : "faint");
  const symbols: PathOp[] = r.seats
    ? line([0, r.depth + SEATING], [r.width, r.depth + SEATING])
    : [];
  const labels: { u: PlacedUnit; text: string }[] = [];
  for (const u of units) {
    const { content, width: w } = u.unit;
    const m = u.x + w / 2;
    if (r.kind === "tall" && content.kind === "cabinet")
      symbols.push(...line([u.x, 0], [u.x + w, r.depth]), ...line([u.x, r.depth], [u.x + w, 0]));
    if (content.kind === "cabinet" && content.sink) {
      const s = SINKS[content.sink];
      const two = content.sink === "basins";
      const [bw, bd] = [Math.min(s.size[0], w - 3), Math.min(s.size[1], r.depth - 5)];
      const each = two ? 18 : s.bowls === 2 ? (bw - 1.5) / 2 : bw;
      const at =
        s.bowls === 1
          ? [m]
          : two
            ? [m - w / 4, m + w / 4]
            : [m - each / 2 - 0.75, m + each / 2 + 0.75];
      const y0 = content.sink === "farmhouse" ? -1 : (r.depth - bd) / 2 - 1;
      for (const c of at) {
        symbols.push(...rect(c - each / 2, c + each / 2, y0, y0 + bd));
        symbols.push(...circle(onRun(r, c, y0 + bd / 2), 1));
      }
      for (const c of two ? at : [m]) symbols.push(...line([c, y0 + bd + 2.5], [c, y0 + bd - 3]));
    }
    const turns = susanCircle(u.unit.shape, w, u.unit.shape?.depth ?? r.depth);
    if (turns) symbols.push(...circle(onRun(r, u.x + turns.at[0], turns.at[1]), turns.r));
    if (content.kind === "corner") symbols.push(...line([u.x, 0], [u.x + w, r.depth]));
    if (content.kind !== "appliance") continue;
    const { type } = content;
    const deep = APPLIANCES[type].depth ?? r.depth;
    if (type !== "cooktop" && deep > r.depth)
      symbols.push(...rect(u.x, u.x + w, r.depth - deep, 0));
    if (type === "range" || type === "cooktop")
      for (const [x, y] of burners(w, r.depth)) symbols.push(...circle(onRun(r, u.x + x, y), 3.2));
    else labels.push({ u, text: APPLIANCES[type].short });
  }
  if (symbols.length) yield path(":symbols", symbols, high ? "high" : "thin");
  const { u: axis } = runAxes(r);
  const upright = Math.abs(axis[1]) > 0.7;
  for (const { u, text: words } of labels) {
    const scale = Math.min(0.85, (u.unit.width * 0.9) / (words.length * 0.6 * text));
    if (scale < 0.35) continue;
    const [x, y] = onRun(r, u.x + u.unit.width / 2, r.depth / 2);
    yield {
      id: `${id}:label:${u.unit.id}`,
      layer: "items",
      style: "item",
      kind: "text",
      x,
      y,
      text: words,
      scale,
      ...(upright ? { angle: 90 } : {}),
    };
  }
}
