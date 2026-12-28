// Copied from Emmenwood Designer, src/app/prefs.ts at 9e81b76, and changed.
/**
 * User preferences: per browser, kept apart from the design, stored in IndexedDB
 * `prefs` store. Loaded once before the UI renders; saved after changes.
 */

import { type Accessor, createSignal } from "solid-js";
import { idbGet, idbPut } from "../persistence/idb.ts";

/** Both themes, or whichever the computer uses. */
export type ThemeChoice = "dark" | "light" | "system";

/** The plan follows the theme, unless it's set to one style [UI-09]. */
export type PlanStyleChoice = "theme" | "blueprint" | "white";

export type ViewportLayout = "single" | "side" | "quad";

export interface Prefs {
  version: 1;
  layout: {
    /** Pane sizes in CSS px. */
    left: number;
    right: number;
    bottom: number;
    leftOpen: boolean;
    rightOpen: boolean;
    bottomOpen: boolean;
    viewports: ViewportLayout;
  };
  theme: ThemeChoice;
  planStyle: PlanStyleChoice;
  /** Click-vs-drag threshold in CSS px. */
  jitter: { pen: number; mouse: number };
  /** Scale drags by pen pressure. */
  pressureFine: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  version: 1,
  layout: {
    left: 240,
    right: 300,
    bottom: 140,
    leftOpen: true,
    rightOpen: true,
    bottomOpen: false,
    viewports: "single",
  },
  theme: "dark",
  planStyle: "theme",
  jitter: { pen: 4, mouse: 2 },
  pressureFine: false,
};

const KEY = "user";

/** Defaults filled in for anything missing, so older saved prefs keep working. */
export function mergePrefs(saved: unknown): Prefs {
  if (!saved || typeof saved !== "object") return structuredClone(DEFAULT_PREFS);
  const s = saved as Partial<Prefs>;
  return {
    ...DEFAULT_PREFS,
    ...s,
    version: 1,
    layout: { ...DEFAULT_PREFS.layout, ...(s.layout ?? {}) },
    jitter: { ...DEFAULT_PREFS.jitter, ...(s.jitter ?? {}) },
  };
}

export async function loadPrefs(): Promise<Prefs> {
  try {
    return mergePrefs(await idbGet<Prefs>("prefs", KEY));
  } catch {
    return structuredClone(DEFAULT_PREFS); // private mode, blocked storage: run with defaults
  }
}

export interface PrefsStore {
  prefs: Accessor<Prefs>;
  /** Change prefs (from event handlers); saved shortly after. */
  update(fn: (draft: Prefs) => void): void;
  current(): Prefs;
}

export function createPrefsStore(initial: Prefs, persist = true): PrefsStore {
  let value = initial;
  const [prefs, setPrefs] = createSignal(initial, { equals: false });
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    prefs,
    current: () => value,
    update(fn) {
      const next = structuredClone(value);
      fn(next);
      value = next;
      setPrefs(() => next);
      if (!persist) return;
      clearTimeout(timer);
      timer = setTimeout(() => void idbPut("prefs", KEY, value).catch(() => {}), 300);
    },
  };
}
