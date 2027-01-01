/** The shapes of what's outdoors, seen from above [SITE-04, SITE-05]. */

import type { SiteFeature, Spot } from "../model/types.ts";
import { type P2, polygonArea } from "./wallGraph.ts";

export const spots = (points: readonly Spot[]): P2[] => points.map((p) => [p.x, p.y]);

/** Counter-clockwise, whichever way it was drawn. */
export const ccw = (o: readonly P2[]): P2[] => (polygonArea(o) < 0 ? [...o].reverse() : [...o]);

const ROUND = 24;

/** A strip along a line: a rectangle for each part, and a round at each bend. */
export function stripShapes(points: readonly P2[], width: number): P2[][] {
  const h = width / 2;
  return points.flatMap((a, i): P2[][] => {
    const b = points[i + 1];
    if (!b) return [];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.01) return [];
    const n: P2 = [(-(b[1] - a[1]) / l) * h, ((b[0] - a[0]) / l) * h];
    const part: P2[] = [
      [a[0] - n[0], a[1] - n[1]],
      [b[0] - n[0], b[1] - n[1]],
      [b[0] + n[0], b[1] + n[1]],
      [a[0] + n[0], a[1] + n[1]],
    ];
    if (i + 2 >= points.length) return [part];
    const bend = Array.from({ length: ROUND }, (_, k): P2 => {
      const t = (2 * Math.PI * k) / ROUND;
      return [b[0] + h * Math.cos(t), b[1] + h * Math.sin(t)];
    });
    return [part, bend];
  });
}

/** What lies on the ground covers this. */
export function coverOf(f: SiteFeature): P2[][] {
  if (f.type === "strip") return stripShapes(spots(f.points), f.width);
  return f.type === "area" ? [ccw(spots(f.points))] : [];
}

export const fenceLine = (f: Extract<SiteFeature, { type: "fence" }>): P2[] => {
  const line = spots(f.points);
  return f.closed && line[0] ? [...line, line[0]] : line;
};

export const lineLength = (line: readonly P2[]): number =>
  line.slice(1).reduce((sum, b, i) => {
    const a = line[i] as P2;
    return sum + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }, 0);

/** Inches from a point to a line of several parts. */
export function awayFrom(p: P2, line: readonly P2[]): number {
  return line.slice(1).reduce((least, b, i) => {
    const a = line[i] as P2;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = dx * dx + dy * dy;
    const t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
    return Math.min(least, Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]));
  }, Number.POSITIVE_INFINITY);
}
