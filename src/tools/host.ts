// Copied from Emmenwood Designer, src/tools/host.ts at 9e81b76, and changed.
/**
 * The tool host (design §15): owns the active tool, passes it the pointer and the keys, and runs
 * the exact-entry box.
 */

import { type Accessor, createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import type { ToolId } from "../app/ui.ts";
import { parseLength } from "../model/parse.ts";
import { createFacade, type FacadeTool } from "./facade.ts";
import { TOOLS } from "./index.ts";
import type { EntryField, Tool, ToolPointer } from "./tool.ts";

export interface EntryState {
  fields: EntryField[];
  /** Page position to show the box at. */
  x: number;
  y: number;
  /** The text of each box; the first starts with the key that opened it. */
  texts: string[];
  /** The first text is a value to replace, not the start of one. */
  replace?: boolean;
  error?: string;
}

/** What each box says, in inches or degrees. An empty box is undefined. */
export function parseEntry(
  texts: readonly string[],
  fields: readonly EntryField[],
): { values: (number | undefined)[] } | { error: string } {
  const values: (number | undefined)[] = [];
  for (const [i, f] of fields.entries()) {
    const text = (texts[i] ?? "").trim();
    if (!text) values.push(undefined);
    else if (f.unit === "degrees") {
      const v = Number(text.replace(/°$/, ""));
      if (!Number.isFinite(v)) return { error: `${f.label}: not a number` };
      values.push(v);
    } else {
      const r = parseLength(text, f.unit);
      if (!r.ok) return { error: r.message };
      if (r.value <= 0) return { error: "Must be greater than zero" };
      values.push(r.value);
    }
  }
  if (values.every((v) => v === undefined)) return { error: "Type a value" };
  return { values };
}

/** Keys that start an exact entry. */
const ENTRY_START = /^[0-9.(]$/;

export interface ToolHost {
  tool: Accessor<Tool>;
  /** What a pointer does in an elevation, whichever tool is active. */
  facade: FacadeTool;
  /** Switch tools. Choosing the current one again changes nothing. */
  set(id: ToolId): void;
  has(id: ToolId): boolean;
  entry: Accessor<EntryState | undefined>;
  hover(p: ToolPointer, page: { x: number; y: number }): void;
  down(p: ToolPointer): void;
  drag(p: ToolPointer, page: { x: number; y: number }): void;
  up(p: ToolPointer, click: boolean): void;
  /** Something is being drawn or dragged, also between two clicks. */
  busy(): boolean;
  /** The press turned into something else, such as the menu. */
  release(): void;
  /** Drop what's in progress. */
  cancel(): void;
  /** The tool's first look at a key. True when it was used. */
  key(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">): boolean;
  /** Opens the exact entry with these texts, where the pointer is. */
  ask(texts: string[]): void;
  submitEntry(texts: string[]): boolean;
  closeEntry(): void;
}

export function createToolHost(session: Session): ToolHost {
  const make = (id: ToolId) =>
    (TOOLS[id] ?? (TOOLS.select as NonNullable<typeof TOOLS.select>))(session);
  // The signal lags behind by a microtask, so the tool itself is kept too.
  let current = make("select");
  let state: EntryState | undefined;
  let pressed = false;
  let last: ToolPointer | undefined;
  let page = { x: 0, y: 0 };
  const [tool, setTool] = createSignal<Tool>(current, { ownedWrite: true });
  const [entry, setEntry] = createSignal<EntryState | undefined>(undefined, { ownedWrite: true });
  const show = (e: EntryState | undefined) => {
    state = e;
    setEntry(() => e);
  };
  const facade = createFacade(session);
  const host: ToolHost = {
    tool,
    facade,
    entry,
    has: (id) => !!TOOLS[id],
    set(id) {
      if (current.id === id || !TOOLS[id]) return;
      host.cancel();
      session.ui.setDrawing({ width: undefined });
      current = make(id);
      setTool(() => current);
      session.ui.setTool(id);
      // It starts from where the pointer is, also if a pen then jumps somewhere else.
      if (last) current.onHover?.(last);
    },
    hover(p, at) {
      last = p;
      if (!state) page = at;
      if (!pressed && !state) current.onHover?.(p);
    },
    down(p) {
      host.closeEntry();
      pressed = true;
      current.onDown?.(p);
    },
    drag(p, at) {
      if (!state) page = at;
      if (pressed && !state) current.onDrag?.(p);
    },
    up(p, click) {
      if (!pressed) return;
      pressed = false;
      last = p;
      // An open entry box keeps the drag going until Enter.
      if (!state) current.onUp?.(p, click);
    },
    busy: () => pressed || facade.busy() || !!current.busy?.(),
    release() {
      pressed = false;
    },
    cancel() {
      pressed = false;
      host.closeEntry();
      current.onCancel?.();
    },
    key(e) {
      if (state) return false; // the box handles its own keys
      if (facade.busy()) {
        if (e.key === "Escape") facade.cancel();
        return true;
      }
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
      const fields = plain && ENTRY_START.test(e.key) ? current.entry?.() : undefined;
      if (fields) {
        show({ fields, ...page, texts: fields.map((_, i) => (i ? "" : e.key)) });
        return true;
      }
      return plain && !!current.onKey?.(e);
    },
    ask(texts) {
      const fields = current.entry?.();
      if (fields) show({ fields, ...page, texts, replace: true });
    },
    submitEntry(texts) {
      if (!state) return false;
      const r = parseEntry(texts, state.fields);
      if ("error" in r) {
        show({ ...state, texts, error: r.error });
        return false;
      }
      show(undefined);
      pressed = false;
      current.onEntry?.(r.values);
      return true;
    },
    closeEntry() {
      if (state) show(undefined);
    },
  };
  return host;
}
