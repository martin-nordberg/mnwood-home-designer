// Copied from Emmenwood Designer, src/commands/command.ts at 9e81b76, and changed.
/** Commands: named, undoable model changes (design §6). */

import type { Draft } from "immer";
import type { Design, Variant, VariantId } from "../model/types.ts";

/** Returned by a command that can't run; nothing changes. */
export interface CommandError {
  error: string;
}

export interface CommandCtx {
  /** The variant being edited. */
  variant: VariantId;
  /** New IDs; deterministic in tests. */
  newId(): string;
  now(): Date;
}

export interface Command<A> {
  id: string;
  /** Undo-history label, e.g. "Move wall". */
  label: (args: A, design: Design) => string;
  apply: (draft: Draft<Design>, args: A, ctx: CommandCtx) => undefined | CommandError;
}

export function defineCommand<A>(command: Command<A>): Command<A> {
  return command;
}

export const isCommandError = (x: unknown): x is CommandError =>
  typeof x === "object" &&
  x !== null &&
  "error" in x &&
  typeof (x as CommandError).error === "string";

/** The variant a command works on. */
export function activeVariant(draft: Draft<Design>, ctx: CommandCtx): Draft<Variant> {
  const v = draft.variants[ctx.variant];
  if (!v) throw new Error(`No variant ${ctx.variant}`);
  return v;
}
