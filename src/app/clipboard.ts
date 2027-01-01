// Copied from Emmenwood Designer, src/app/clipboard.ts at 9e81b76, and changed.
/**
 * The clipboard [FILE-05, FILE-10]. Copy, cut and paste from the keyboard go through the browser's
 * own clipboard events, which need no permission and work between this app's windows. The menu
 * uses the async Clipboard API. The last copy is also kept in memory, in case neither works.
 */

import { type Clip, copyItems, parseClip } from "../commands/clip.ts";
import { deleteItems } from "../commands/walls.ts";
import type { SelItem } from "./selection.ts";
import type { Session } from "./session.ts";

export interface Clipboard {
  /** The selection as clipboard text, if there's something in it to copy. */
  copyText(): string | undefined;
  copy(): boolean;
  cut(): boolean;
  /** Starts placing the clipboard's text, or the last copy. */
  paste(text?: string): boolean;
  pasteFromSystem(): Promise<boolean>;
  /** Starts placing a copy of the selection. */
  duplicate(mirror?: boolean): boolean;
  canCopy(): boolean;
  /** What the place tool is putting down. */
  held(): Held | undefined;
}

export interface Held {
  clip: Clip;
  mirror: boolean;
  label: string;
}

const KINDS = {
  room: "rooms",
  wall: "walls",
  opening: "openings",
  note: "notes",
  item: "items",
  manual: "dims",
} as const;

export function createClipboard(session: Session): Clipboard {
  const { store, selection, ui } = session;
  let memory: string | undefined;
  let held: Held | undefined;

  const chosen = () => {
    const items = selection
      .items()
      .flatMap((s: SelItem) =>
        s.kind in KINDS ? [s as Extract<SelItem, { kind: keyof typeof KINDS }>] : [],
      );
    const [first] = items;
    if (!first) return undefined;
    // The clipboard holds things from one level.
    const { building, level } = first;
    const here = items.filter((s) => s.building === building && s.level === level);
    const ids = (kind: keyof typeof KINDS) => here.flatMap((s) => (s.kind === kind ? [s.id] : []));
    const copied = Object.fromEntries(
      Object.entries(KINDS).map(([kind, key]) => [key, ids(kind as keyof typeof KINDS)]),
    );
    return { at: { building, level }, copied };
  };
  const clipOf = () => {
    const c = chosen();
    const variant = store.current().variants[store.currentVariant()];
    const level = c && variant?.buildings[c.at.building]?.levels[c.at.level];
    return level && copyItems(level, c.copied, store.current().colors);
  };
  const place = (clip: Clip, label: string, mirror = false) => {
    if (!session.place().level) return false;
    held = { clip, mirror, label };
    session.tools.set("select"); // starts anew, also from an earlier paste
    session.tools.set("place");
    return true;
  };

  const api: Clipboard = {
    held: () => held,
    canCopy: () => selection.items().some((s) => s.kind in KINDS),
    copyText() {
      const clip = clipOf();
      if (clip) memory = JSON.stringify(clip);
      return clip && memory;
    },
    copy() {
      const text = api.copyText();
      if (!text) return false;
      navigator.clipboard?.writeText(text).catch(() => undefined);
      return true;
    },
    cut() {
      const c = chosen();
      if (!c || !api.copy()) return false;
      const { rooms: _, ...rest } = c.copied;
      const r = store.dispatch(deleteItems, { ...c.at, ...rest });
      if (!r.ok) ui.notify(r.error, "error");
      return r.ok;
    },
    paste(text) {
      const clip = parseClip(text ?? "") ?? parseClip(memory ?? "");
      return clip ? place(clip, "Paste") : false;
    },
    async pasteFromSystem() {
      const text = await navigator.clipboard?.readText().catch(() => undefined);
      return api.paste(text);
    },
    duplicate(mirror = false) {
      const clip = clipOf();
      return clip ? place(clip, mirror ? "Mirrored copy" : "Duplicate", mirror) : false;
    },
  };
  return api;
}
