/** Daily routines: who walks where, and how often [FLOW-03]. */

import type { Routine, RoutineId } from "../model/types.ts";
import { activeVariant, defineCommand } from "./command.ts";

const GONE = { error: "That routine is gone." };

export const addRoutines = defineCommand<{ routines: Record<RoutineId, Routine> }>({
  id: "routine.add",
  label: (a) => (Object.keys(a.routines).length === 1 ? "Add routine" : "Add routines"),
  apply(draft, { routines }, ctx) {
    const v = activeVariant(draft, ctx);
    v.routines = { ...v.routines, ...routines };
  },
});

export const changeRoutine = defineCommand<{
  id: RoutineId;
  change: Partial<Routine>;
  label?: string;
}>({
  id: "routine.change",
  label: (a) => a.label ?? "Change routine",
  apply(draft, { id, change }, ctx) {
    const r = activeVariant(draft, ctx).routines?.[id];
    if (!r) return GONE;
    if (change.name !== undefined && !change.name.trim())
      return { error: "A routine needs a name." };
    Object.assign(r, change);
  },
});

export const deleteRoutine = defineCommand<{ id: RoutineId }>({
  id: "routine.delete",
  label: () => "Delete routine",
  apply(draft, { id }, ctx) {
    const v = activeVariant(draft, ctx);
    if (!v.routines?.[id]) return GONE;
    delete v.routines[id];
    if (!Object.keys(v.routines).length) delete v.routines;
  },
});
