/** Changes to dimensions and room labels [DIM-02]. */

import { defineCommand } from "./command.ts";
import { type At, levelIn, NO_LEVEL } from "./walls.ts";

/** Moves a dimension or label, or hides it. */
export const changeDim = defineCommand<
  At & { keys: string[]; dx?: number; dy?: number; hidden?: boolean }
>({
  id: "dim.change",
  label: (a) =>
    a.hidden === undefined ? "Move dimension" : a.hidden ? "Hide dimension" : "Show dimension",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    const { changes } = level.dims;
    for (const key of a.keys) {
      const c = { ...changes[key] };
      if (a.dx !== undefined) c.dx = a.dx;
      if (a.dy !== undefined) c.dy = a.dy;
      if (a.hidden !== undefined) c.hidden = a.hidden;
      if (!c.dx) delete c.dx;
      if (!c.dy) delete c.dy;
      if (!c.hidden) delete c.hidden;
      if (Object.keys(c).length) changes[key] = c;
      else delete changes[key];
    }
  },
});

/** Puts all of a level's dimensions and labels back as they were. */
export const restoreDims = defineCommand<At>({
  id: "dim.restore",
  label: () => "Restore dimensions",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    level.dims.changes = {};
  },
});
