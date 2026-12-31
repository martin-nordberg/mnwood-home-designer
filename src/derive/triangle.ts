/** The kitchen triangle: how far it is between sink, range and refrigerator [FLOW-08]. */

import type { Level, RoomId } from "../model/types.ts";
import { type Thing, thingsIn } from "./roomContents.ts";
import type { P2 } from "./wallGraph.ts";

const CORNERS = {
  sink: (t) => t.startsWith("sink:"),
  range: (t) => t === "range" || t === "cooktop",
  refrigerator: (t) => t === "refrigerator",
} satisfies Record<string, (what: Thing["what"]) => boolean>;
export type Corner = keyof typeof CORNERS;

export interface Leg {
  from: Corner;
  to: Corner;
  /** The middles of their fronts. */
  a: P2;
  b: P2;
  length: number;
}
export interface Triangle {
  legs: Leg[];
  /** Only with all three. */
  total?: number;
  missing: Corner[];
}

const far = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Of two sinks or ranges, the one that makes the shortest way. */
export function kitchenTriangle(level: Level, room: RoomId): Triangle {
  const here = thingsIn(level).filter((t) => t.room === room);
  const names = Object.keys(CORNERS) as Corner[];
  const places = names.map((n) => here.filter((t) => CORNERS[n](t.what)).map((t) => t.at));
  let best: { at: (P2 | undefined)[]; length: number } | undefined;
  const [sinks, ranges, fridges] = places.map((p) => (p.length ? p : [undefined])) as [
    (P2 | undefined)[],
    (P2 | undefined)[],
    (P2 | undefined)[],
  ];
  for (const s of sinks)
    for (const r of ranges)
      for (const f of fridges) {
        const pairs = [
          [s, r],
          [r, f],
          [f, s],
        ];
        const length = pairs.reduce((n, [a, b]) => n + (a && b ? far(a, b) : 0), 0);
        if (!best || length < best.length) best = { at: [s, r, f], length };
      }
  const at = best?.at ?? [];
  const legs = names.flatMap((from, i): Leg[] => {
    const j = (i + 1) % 3;
    const [a, b] = [at[i], at[j]];
    return a && b ? [{ from, to: names[j] as Corner, a, b, length: far(a, b) }] : [];
  });
  return {
    legs,
    ...(legs.length === 3 && best ? { total: best.length } : {}),
    missing: names.filter((_, i) => !at[i]),
  };
}
