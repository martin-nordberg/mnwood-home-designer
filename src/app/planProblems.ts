/** What's really broken in a plan, for the problems drawer (design §13) [DP-03]. */

import { openingKind } from "../data/openings.ts";
import { openingFits, overlappingOpenings } from "../derive/openings.ts";
import type { Level, OpeningId, Variant } from "../model/types.ts";
import type { Problem } from "./problems.ts";

const known = new WeakMap<Level, { id: OpeningId; message: string }[]>();

function levelProblems(level: Level) {
  const hit = known.get(level);
  if (hit) return hit;
  const over = new Set(overlappingOpenings(level));
  const out = Object.entries(level.openings).flatMap(([id, o]) => {
    const name = openingKind(o.type).name;
    if (!openingFits(level, o)) return [{ id, message: `${name}: runs past the end of its wall` }];
    return over.has(id) ? [{ id, message: `${name}: overlaps the one beside it` }] : [];
  });
  known.set(level, out);
  return out;
}

export function planProblems(variant: Variant): Problem[] {
  return variant.buildingOrder.flatMap((building) => {
    const b = variant.buildings[building];
    return (b?.levelOrder ?? []).flatMap((level) =>
      levelProblems(b?.levels[level] as Level).map(
        ({ id, message }): Problem => ({
          id: `${building}/${level}/${id}`,
          kind: "wall",
          severity: "warning",
          message,
          items: [{ kind: "opening", building, level, id }],
        }),
      ),
    );
  });
}
