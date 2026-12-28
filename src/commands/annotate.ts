/** Dimensions and notes that the user adds [DIM-04]. */

import type { DimId, ManualDim, Note, NoteId } from "../model/types.ts";
import { defineCommand } from "./command.ts";
import { type At, levelIn, NO_LEVEL } from "./walls.ts";

export const addDim = defineCommand<At & { dim: ManualDim; id?: DimId }>({
  id: "dim.add",
  label: () => "Add dimension",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    level.dims.manual[a.id ?? ctx.newId()] = a.dim;
  },
});

export const moveManualDim = defineCommand<At & { id: DimId; off: number }>({
  id: "dim.move",
  label: () => "Move dimension",
  apply(draft, a, ctx) {
    const dim = levelIn(draft, a, ctx)?.dims.manual[a.id];
    if (!dim) return NO_LEVEL;
    dim.off = a.off;
  },
});

export const addNote = defineCommand<At & { note: Note; id?: NoteId }>({
  id: "note.add",
  label: () => "Add note",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    level.notes[a.id ?? ctx.newId()] = a.note;
  },
});

export const updateNote = defineCommand<At & { id: NoteId; change: Partial<Note> }>({
  id: "note.update",
  label: (a) => (a.change.text === undefined ? "Move note" : "Change note"),
  apply(draft, a, ctx) {
    const note = levelIn(draft, a, ctx)?.notes[a.id];
    if (!note) return NO_LEVEL;
    Object.assign(note, a.change);
  },
});
