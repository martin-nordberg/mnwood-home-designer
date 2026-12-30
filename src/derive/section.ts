/**
 * The section: an upright plane that everything on one side of is cut away [VIEW-09]. It's drawn
 * in the plan as a line from `a` to `b`, in the site's coordinates, and what stays is to its left.
 */

import type { Building, SectionLine } from "../model/types.ts";
import type { P2 } from "./wallGraph.ts";

/** As in a file, but it may come from a drawing. */
export interface Cut {
  readonly a: P2;
  readonly b: P2;
}

type Place = Building["place"];

/** The way you look at the cut: toward what stays. */
export function looking({ a, b }: Cut): P2 {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [-(b[1] - a[1]) / l + 0, (b[0] - a[0]) / l + 0];
}

/** How far a place is into what stays; below zero is cut away. */
export function intoSection(s: Cut, [x, y]: P2): number {
  const n = looking(s);
  return (x - s.a[0]) * n[0] + (y - s.a[1]) * n[1];
}

const turned = ([x, y]: P2, degrees: number): [number, number] => {
  const a = (degrees * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};

export const toSite = (place: Place, p: P2): [number, number] => {
  const [x, y] = turned(p, place.angle);
  return [x + place.x, y + place.y];
};
export const fromSite = (place: Place, [x, y]: P2): [number, number] =>
  turned([x - place.x, y - place.y], -place.angle);
export const lineToSite = (place: Place, s: Cut): SectionLine => ({
  a: toSite(place, s.a),
  b: toSite(place, s.b),
});
export const lineFromSite = (place: Place, s: Cut): SectionLine => ({
  a: fromSite(place, s.a),
  b: fromSite(place, s.b),
});
