/** Snapping on the site plan: to corners, along buildings, square to what's drawn, and the grid. */

import { spots } from "../derive/features.ts";
import { siteOutlines } from "../derive/site.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Variant } from "../model/types.ts";
import { freePoint, roundTo, type Snap } from "./snap.ts";

const gap = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const TURN = Math.PI / 12;

export function siteSnap(
  v: Variant,
  raw: P2,
  {
    tolerance,
    step,
    from,
    extra = [],
    except,
  }: { tolerance: number; step: number; from?: P2; extra?: readonly P2[]; except?: string },
): Snap {
  const houses = Object.values(v.buildings).flatMap((b) => siteOutlines(b));
  const drawn = Object.entries(v.site.features).flatMap(([id, f]) =>
    id === except || f.type === "plant" ? [] : spots(f.points),
  );
  const near = [...extra, ...houses.flat(), ...drawn]
    .map((p) => ({ p, d: gap(p, raw) }))
    .filter((c) => c.d < tolerance)
    .sort((a, b) => a.d - b.d)[0];
  if (near) return { point: near.p, kind: "node", guides: [] };
  let best: P2 | undefined;
  let least = tolerance * 0.7;
  for (const o of houses)
    for (const [i, a] of o.entries()) {
      const b = o[(i + 1) % o.length] as P2;
      const l = gap(a, b);
      if (!l) continue;
      const u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const t = (raw[0] - a[0]) * u[0] + (raw[1] - a[1]) * u[1];
      if (t < 0 || t > l) continue;
      // On a step from the corner.
      const q: P2 = [a[0] + u[0] * roundTo(t, step), a[1] + u[1] * roundTo(t, step)];
      const d = Math.abs((raw[0] - a[0]) * u[1] - (raw[1] - a[1]) * u[0]);
      if (d < least) [least, best] = [d, q];
    }
  if (best) return { point: best, kind: "wall", guides: [] };
  if (from && gap(from, raw) > tolerance) {
    const l = gap(from, raw);
    const a = Math.round(Math.atan2(raw[1] - from[1], raw[0] - from[0]) / TURN) * TURN;
    const to = roundTo(l, step);
    const tidy = (n: number) => Math.round(n * 1e6) / 1e6;
    const q: P2 = [tidy(from[0] + Math.cos(a) * to), tidy(from[1] + Math.sin(a) * to)];
    if (gap(q, raw) < Math.max(tolerance, step))
      return { point: q, kind: "angle", guides: [{ from, to: q }] };
  }
  const point: P2 = [roundTo(raw[0], step), roundTo(raw[1], step)];
  return step > 0 ? { point, kind: "grid", guides: [] } : freePoint(raw);
}
