/** The floor that a door needs to open (design §13.1) [HINT-01]. */

import { doorSpan } from "../data/openingStyles.ts";
import type { Level, Opening } from "../model/types.ts";
import { onWall, openingAxes } from "./openings.ts";
import type { P2 } from "./wallGraph.ts";

/** A quarter of a circle: where a leaf passes. */
export interface Swing {
  pin: P2;
  size: number;
  /** To where it's shut, and to where it's open. */
  shut: P2;
  open: P2;
}

export function swingsOf(level: Level, o: Opening): Swing[] {
  const w = o.type === "hinged" || o.type === "double" ? openingAxes(level, o) : undefined;
  if (!w) return [];
  const forward = o.hinge === "start" ? 1 : -1;
  const jamb = o.at - (forward * o.width) / 2;
  const [from, to] = doorSpan(o);
  const leaf = (hinge: number, toward: 1 | -1, size: number): Swing => {
    const pin = onWall(w, jamb + forward * hinge, o.swing === "left" ? w.left : w.right);
    const way = (along: number, left: number): P2 => {
      const [a, b] = [onWall(w, 0, 0), onWall(w, along, left)];
      return [b[0] - a[0], b[1] - a[1]];
    };
    return { pin, size, shut: way(forward * toward, 0), open: way(0, o.swing === "left" ? 1 : -1) };
  };
  if (o.type === "hinged") return [leaf(from, 1, to - from)];
  const half = (to - from) / 2;
  return [leaf(from, 1, half), leaf(to, -1, half)];
}

const EDGE = 1;

/** Points all over it, but not along its edge: touching is fine. */
export function swingPoints({ pin, size, shut, open }: Swing): P2[] {
  const out: P2[] = [];
  for (let r = 3; r <= size - EDGE; r += 3) {
    const n = Math.max(2, Math.ceil(r / 2));
    for (let i = 1; i < n; i++) {
      const a = (i / n) * (Math.PI / 2);
      const [c, s] = [r * Math.cos(a), r * Math.sin(a)];
      out.push([pin[0] + shut[0] * c + open[0] * s, pin[1] + shut[1] * c + open[1] * s]);
    }
  }
  return out;
}

export function inSwing({ pin, size, shut, open }: Swing, p: P2): boolean {
  const d: P2 = [p[0] - pin[0], p[1] - pin[1]];
  return (
    Math.hypot(...d) < size - EDGE &&
    d[0] * shut[0] + d[1] * shut[1] > EDGE &&
    d[0] * open[0] + d[1] * open[1] > EDGE
  );
}
