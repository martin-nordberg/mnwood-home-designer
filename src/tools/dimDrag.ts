/** Moving dimensions and room labels with the select tool [DIM-02]. */

import type { Session } from "../app/session.ts";
import { moveManualDim, updateNote } from "../commands/annotate.ts";
import { changeDim } from "../commands/dims.ts";
import { updateTracing } from "../commands/tracing.ts";
import type { At } from "../commands/walls.ts";
import { rowOf } from "../derive/dimensions.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { DimId, Level, NoteId, RoomId, TracingImage } from "../model/types.ts";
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

/** `off` is how far it is from the room's middle already. */
export function moveLabel(session: Session, at: At, room: RoomId, off: P2, from: P2): Moving {
  const key = labelKey(room);
  return {
    move(p) {
      session.store.preview(changeDim, {
        ...at,
        keys: [key],
        dx: Math.round(off[0] + p.p[0] - from[0]),
        dy: Math.round(off[1] + p.p[1] - from[1]),
      });
    },
  };
}

/** One of the user's own dimensions, nearer to its points or farther. */
export function moveManual(
  session: Session,
  at: At,
  base: Level,
  id: DimId,
  from: P2,
): Moving | undefined {
  const d = base.dims.manual[id];
  if (!d) return undefined;
  const l = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) || 1;
  const n: P2 = [-(d.b.y - d.a.y) / l, (d.b.x - d.a.x) / l];
  return {
    move(p) {
      const by = (p.p[0] - from[0]) * n[0] + (p.p[1] - from[1]) * n[1];
      session.store.preview(moveManualDim, { ...at, id, off: Math.round(d.off + by) });
    },
  };
}

export function moveNote(
  session: Session,
  at: At,
  base: Level,
  id: NoteId,
  from: P2,
): Moving | undefined {
  const n = base.notes[id];
  if (!n) return undefined;
  return {
    move(p) {
      const change = {
        x: Math.round(n.x + p.p[0] - from[0]),
        y: Math.round(n.y + p.p[1] - from[1]),
      };
      session.store.preview(updateNote, { ...at, id, change });
    },
  };
}

/** The picture under the plan, while it isn't locked. */
export function moveTracing(session: Session, at: At, t: TracingImage, from: P2): Moving {
  return {
    move(p) {
      const change = { x: t.x + p.p[0] - from[0], y: t.y + p.p[1] - from[1] };
      session.store.preview(updateTracing, { ...at, change, label: "Move tracing image" });
    },
  };
}
