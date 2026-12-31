// Copied from Emmenwood Designer, src/commands/store.ts at 9e81b76, and made variant-aware.
/**
 * The model store (design §6.1, §6.2) [ARCH-05, NFR-03]: one immutable model per window, changed only by commands
 * run through Immer, with patch-based undo/redo and drag transactions.
 *
 * The authoritative model is a plain field, so commands dispatched in the same tick see each
 * other's results. It is mirrored into a Solid signal for the UI. Patch listeners (the geometry
 * worker mirror, autosave) receive every change in order, including previews and cancels.
 *
 * The store also knows which variant is being edited. That isn't part of the model, so switching
 * isn't an undo step. Undoing a change made in another variant switches to that variant (R-7).
 */

import { applyPatches, enablePatches, type Patch, produceWithPatches } from "immer";
import { type Accessor, createSignal } from "solid-js";
import { newId } from "../model/ids.ts";
import type { Design, VariantId } from "../model/types.ts";
import { followCabinets } from "./cabinetFollow.ts";
import { type Command, type CommandCtx, type CommandError, isCommandError } from "./command.ts";
import { followRoofs } from "./roofFollow.ts";

enablePatches();

export const MIN_UNDO_DEPTH = 200;

export interface HistoryEntry {
  seq: number;
  label: string;
  /** The variant being edited when it happened. */
  variant: VariantId;
  patches: Patch[];
  inverse: Patch[];
}

export type PatchListener = (patches: Patch[], model: Design) => void;

export type DispatchResult = { ok: true } | ({ ok: false } & CommandError);

export interface ModelStore {
  /** Reactive model, for the UI. */
  model: Accessor<Design>;
  /** The latest model, synchronously (commands, tools). */
  current(): Design;
  /** The variant being edited. */
  variant: Accessor<VariantId>;
  currentVariant(): VariantId;
  switchVariant(id: VariantId): boolean;
  dispatch<A>(command: Command<A>, args: A): DispatchResult;
  /** Run several commands as one undo step; all or nothing. */
  group(
    label: string,
    fn: (dispatch: <A>(command: Command<A>, args: A) => DispatchResult) => boolean | undefined,
  ): DispatchResult;

  /** Start a drag; previews apply to the live model, and only the net change is kept. */
  beginPreview(): void;
  preview<A>(command: Command<A>, args: A): DispatchResult;
  commit(): void;
  cancel(): void;
  inPreview(): boolean;

  undo(): boolean;
  redo(): boolean;
  canUndo: Accessor<boolean>;
  canRedo: Accessor<boolean>;
  /** Labels, oldest first, and how many of them are undone. */
  history: Accessor<{ labels: string[]; undone: number }>;

  /** Replace the model and clear history; `dirty` for unsaved work (a recovered autosave). */
  reset(model: Design, options?: { dirty?: boolean }): void;
  /** Mark the current state as saved. */
  markSaved(): void;
  dirty: Accessor<boolean>;

  onPatches(listener: PatchListener): () => void;
}

export interface StoreOptions {
  depth?: number;
  ctx?: Partial<Omit<CommandCtx, "variant">>;
}

export function createModelStore(initial: Design, options: StoreOptions = {}): ModelStore {
  const depth = Math.max(MIN_UNDO_DEPTH, options.depth ?? 500);
  const tools = { newId, now: () => new Date(), ...options.ctx };

  let model = initial;
  let variant = initial.variantOrder[0] as VariantId;
  const [variantSig, setVariantSig] = createSignal(variant);
  const [modelSig, setModelSig] = createSignal(initial, { equals: false });
  const undoStack: HistoryEntry[] = [];
  let redoStack: HistoryEntry[] = [];
  let seq = 0;
  let savedSeq = 0;
  const listeners = new Set<PatchListener>();

  const [historySig, setHistorySig] = createSignal({ labels: [] as string[], undone: 0 });
  const [dirtySig, setDirtySig] = createSignal(false);

  /** Preview state: the model before the drag and the patches of the current preview. */
  let preview:
    | { base: Design; edited: VariantId; label: string; patches: Patch[]; inverse: Patch[] }
    | undefined;

  /** Edit this variant, or the first one if it's gone. */
  const settle = (id: VariantId) => {
    const next = model.variants[id] ? id : (model.variantOrder[0] as VariantId);
    if (next === variant) return;
    variant = next;
    setVariantSig(() => next);
  };

  const topSeq = () => undoStack[undoStack.length - 1]?.seq ?? 0;

  const publish = (next: Design, patches: Patch[], edit: VariantId = variant) => {
    model = next;
    settle(edit);
    setModelSig(() => next);
    if (patches.length) for (const l of listeners) l(patches, next);
  };

  const refreshHistory = () => {
    setHistorySig({
      labels: [...undoStack.map((e) => e.label), ...[...redoStack].reverse().map((e) => e.label)],
      undone: redoStack.length,
    });
    setDirtySig(topSeq() !== savedSeq || preview !== undefined);
  };

  type RunResult =
    { error: string } | { next: Design; patches: Patch[]; inverse: Patch[]; label: string };
  const run = <A>(base: Design, command: Command<A>, args: A): RunResult => {
    const failure: { error?: CommandError } = {};
    const [next, patches, inverse] = produceWithPatches(base, (draft) => {
      const r = command.apply(draft, args, { ...tools, variant });
      if (isCommandError(r)) failure.error = r;
      else {
        followRoofs(draft, base, variant);
        const wrong = followCabinets(draft, base, variant, tools.newId);
        if (wrong) failure.error = wrong;
      }
    });
    if (failure.error) return { error: failure.error.error };
    return { next, patches, inverse, label: command.label(args, base) };
  };

  const push = (label: string, edited: VariantId, patches: Patch[], inverse: Patch[]) => {
    if (patches.length === 0) return;
    undoStack.push({ seq: ++seq, label, variant: edited, patches, inverse });
    if (undoStack.length > depth) undoStack.shift();
    redoStack = [];
    refreshHistory();
  };

  const dispatch = <A>(command: Command<A>, args: A): DispatchResult => {
    if (preview) return { ok: false, error: "A drag is in progress." };
    const r = run(model, command, args);
    if ("error" in r) return { ok: false, error: r.error };
    const edited = variant;
    publish(r.next, r.patches);
    push(r.label, edited, r.patches, r.inverse);
    return { ok: true };
  };

  const group: ModelStore["group"] = (label, fn) => {
    if (preview) return { ok: false, error: "A drag is in progress." };
    const start = model;
    const edited = variant;
    const patches: Patch[] = [];
    const inverses: Patch[][] = [];
    const state: { failure?: DispatchResult } = {};
    const inner = <A>(command: Command<A>, args: A): DispatchResult => {
      if (state.failure) return state.failure;
      const r = run(model, command, args);
      if ("error" in r) {
        state.failure = { ok: false, error: r.error };
        return state.failure;
      }
      publish(r.next, r.patches);
      patches.push(...r.patches);
      inverses.unshift(r.inverse);
      return { ok: true };
    };
    const keep = fn(inner);
    const inverse = inverses.flat();
    if (state.failure || keep === false) {
      // Roll back everything the group did.
      publish(start, inverse, edited);
      return state.failure ?? { ok: false, error: "Cancelled" };
    }
    push(label, edited, patches, inverse);
    return { ok: true };
  };

  const store: ModelStore = {
    model: modelSig,
    current: () => model,
    variant: variantSig,
    currentVariant: () => variant,
    switchVariant(id) {
      if (preview) store.cancel();
      if (!model.variants[id]) return false;
      settle(id);
      return true;
    },
    dispatch,
    group,

    beginPreview() {
      if (preview) store.cancel();
      preview = { base: model, edited: variant, label: "", patches: [], inverse: [] };
      refreshHistory();
    },

    preview(command, args) {
      if (!preview) store.beginPreview();
      const p = preview as NonNullable<typeof preview>;
      // Always apply to the base, so the net change is just this preview.
      const r = run(p.base, command, args);
      if ("error" in r) return { ok: false, error: r.error };
      const undoLast = p.inverse;
      p.patches = r.patches;
      p.inverse = r.inverse;
      p.label = r.label;
      publish(r.next, [...undoLast, ...r.patches]);
      return { ok: true };
    },

    commit() {
      if (!preview) return;
      const p = preview;
      preview = undefined;
      push(p.label, p.edited, p.patches, p.inverse);
      refreshHistory();
    },

    cancel() {
      if (!preview) return;
      const p = preview;
      preview = undefined;
      publish(p.base, p.inverse, p.edited);
      refreshHistory();
    },

    inPreview: () => preview !== undefined,

    undo() {
      if (preview) store.cancel();
      const e = undoStack.pop();
      if (!e) return false;
      publish(applyPatches(model, e.inverse), e.inverse, e.variant);
      redoStack.push(e);
      refreshHistory();
      return true;
    },

    redo() {
      if (preview) store.cancel();
      const e = redoStack.pop();
      if (!e) return false;
      publish(applyPatches(model, e.patches), e.patches, e.variant);
      undoStack.push(e);
      refreshHistory();
      return true;
    },

    canUndo: () => historySig().labels.length - historySig().undone > 0,
    canRedo: () => historySig().undone > 0,
    history: historySig,

    reset(next, options) {
      preview = undefined;
      undoStack.length = 0;
      redoStack = [];
      seq++;
      savedSeq = options?.dirty ? -1 : 0;
      model = next;
      settle(next.variantOrder[0] as VariantId);
      setModelSig(() => next);
      for (const l of listeners) l([{ op: "replace", path: [], value: next }], next);
      refreshHistory();
    },

    markSaved() {
      savedSeq = topSeq();
      refreshHistory();
    },

    dirty: dirtySig,

    onPatches(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return store;
}
