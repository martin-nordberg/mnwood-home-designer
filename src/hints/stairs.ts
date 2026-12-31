/** Steep stairs, and where one hits one's head [HINT-01]. */

import { isWindow, openingKind } from "../data/openings.ts";
import { ceilingAt } from "../derive/ceilingAt.ts";
import { inStair, type StairPlan } from "../derive/stairs.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { formatAbout } from "../model/format.ts";
import type { Building } from "../model/types.ts";
import type { LevelRule } from "./hint.ts";

const HIGHEST = 8;
const SHALLOWEST = 9;
const HEAD = 80;

export const stairHints: LevelRule = ({ beside, item }) =>
  (beside.stairs ?? []).flatMap((s) => {
    const { tread } = s.stair;
    const high = s.rise > HIGHEST + 0.01 && `steps ${formatAbout(s.rise, "inches")} high`;
    const short = tread < SHALLOWEST - 0.01 && `treads ${formatAbout(tread, "inches")} deep`;
    const what = [high, short].filter(Boolean).join(" and ");
    return what
      ? [{ kind: "stairs", message: `Stairs: steep, with ${what}`, items: [item("stair", s.id)] }]
      : [];
  });

export const headroomHints: LevelRule = ({ level, beside, b, item }) => [
  ...(beside.stairs ?? []).flatMap((s) => {
    const h = stairHeadroom(b, s);
    return h < HEAD - 0.5
      ? [
          {
            kind: "headroom" as const,
            message: `Stairs: only ${formatAbout(Math.max(0, h))} of headroom`,
            items: [item("stair", s.id)],
          },
        ]
      : [];
  }),
  ...Object.entries(level.openings).flatMap(([id, o]) =>
    !isWindow(o.type) && o.sill < 20 && o.height < HEAD - 0.01
      ? [
          {
            kind: "headroom" as const,
            message: `${openingKind(o.type).name}: only ${formatAbout(o.height)} high`,
            items: [item("opening", id)],
          },
        ]
      : [],
  ),
];

/** From the edge of its steps up to the ceiling, or to that of the level above in its opening. */
function stairHeadroom(b: Building, s: StairPlan): number {
  const { from, to } = s;
  if (s.stair.drop !== undefined || !to) return Number.POSITIVE_INFINITY;
  const places = [
    ...s.treads.map(({ corners: [p, , , q], z }) => ({
      p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as P2,
      z,
    })),
    { p: s.path.at(-1) as P2, z: s.top },
  ];
  return Math.min(
    ...places.map(({ p, z }) => {
      const up = inStair(p, s.well) || z >= s.top;
      const ceiling = ceilingAt(b, up ? to : from, p);
      return ceiling === undefined ? Number.POSITIVE_INFINITY : ceiling + (up ? s.top : 0) - z;
    }),
  );
}
