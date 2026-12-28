/** Moving dimensions and room labels with the select tool [DIM-02]. */

import type { Session } from "../app/session.ts";
import { changeDim } from "../commands/dims.ts";
import type { At } from "../commands/walls.ts";
import { rowOf } from "../derive/dimensions.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Level, RoomId } from "../model/types.ts";
import { labelKey } from "../plan/labels.ts";
import type { Moving } from "./openingDrag.ts";
import { visibleDims } from "./shared.ts";

/** Moves a dimension nearer or farther, with the others in its row. */
export function moveDim(
  session: Session,
  at: At,
  base: Level,
  key: string,
  from: P2,
): Moving | undefined {
  const dims = visibleDims(session, base);
  const dim = dims.find((d) => d.key === key);
  if (!dim) return undefined;
  const upright = dim.side === "left" || dim.side === "right";
  const keys = rowOf(dims, key);
  const was = base.dims.changes[key];
  return {
    move(p) {
      const by = Math.round(upright ? p.p[0] - from[0] : p.p[1] - from[1]);
      const to = upright ? { dx: (was?.dx ?? 0) + by } : { dy: (was?.dy ?? 0) + by };
      session.store.preview(changeDim, { ...at, keys, ...to });
    },
  };
}

export function moveLabel(session: Session, at: At, base: Level, room: RoomId, from: P2): Moving {
  const key = labelKey(room);
  const was = base.dims.changes[key];
  return {
    move(p) {
      session.store.preview(changeDim, {
        ...at,
        keys: [key],
        dx: (was?.dx ?? 0) + Math.round(p.p[0] - from[0]),
        dy: (was?.dy ?? 0) + Math.round(p.p[1] - from[1]),
      });
    },
  };
}
