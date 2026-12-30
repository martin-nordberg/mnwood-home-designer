// Copied from Emmenwood Designer, src/app/session.ts at 9e81b76, and changed.
/**
 * A window's session: one design per window, its store, the user's preferences and the UI state
 * that isn't part of undo. The UI gets it through context.
 */

import { type Accessor, createContext, createMemo } from "solid-js";
import { createModelStore, type ModelStore } from "../commands/store.ts";
import { newDesign } from "../model/factory.ts";
import type {
  Building,
  BuildingId,
  Design,
  Level,
  LevelId,
  Variant,
  VariantId,
} from "../model/types.ts";
import { createToolHost, type ToolHost } from "../tools/host.ts";
import { type Clipboard, createClipboard } from "./clipboard.ts";
import { createDialogs, type Dialogs } from "./dialogs.ts";
import { createFileOps, type FileOps } from "./files.ts";
import { planProblems } from "./planProblems.ts";
import type { PrefsStore } from "./prefs.ts";
import { createProblems, type Problems } from "./problems.ts";
import { createSelection, type Selection } from "./selection.ts";
import { createUiState, type UiState, type Underlay } from "./ui.ts";

/** What's being edited. A variant can be without buildings. */
export interface Place {
  variantId: VariantId;
  variant: Variant;
  buildingId?: BuildingId;
  building?: Building;
  levelId?: LevelId;
  level?: Level;
}

/** The level that shows faintly under the plan, if there is one [LEVEL-02]. */
export function underlayLevel({ building, levelId }: Place, which: Underlay): Level | undefined {
  if (which === "none" || !building || !levelId) return undefined;
  const at = building.levelOrder.indexOf(levelId) + (which === "above" ? 1 : -1);
  return building.levels[building.levelOrder[at] ?? ""];
}

export interface Session {
  store: ModelStore;
  prefs: PrefsStore;
  ui: UiState;
  selection: Selection;
  problems: Problems;
  dialogs: Dialogs;
  place: Accessor<Place>;
  files: FileOps;
  tools: ToolHost;
  clipboard: Clipboard;
}

/** The chosen building and level, or the nearest thing that exists. */
export function placeIn(
  design: Design,
  variantId: VariantId,
  chosen: { building?: BuildingId; level?: LevelId },
): Place {
  const variant = design.variants[variantId] as Variant;
  const buildingId =
    chosen.building && variant.buildings[chosen.building]
      ? chosen.building
      : variant.buildingOrder[0];
  const building = buildingId ? variant.buildings[buildingId] : undefined;
  if (!building) return { variantId, variant };
  const levelId =
    chosen.level && building.levels[chosen.level] ? chosen.level : building.firstFloor;
  return { variantId, variant, buildingId, building, levelId, level: building.levels[levelId] };
}

export function createSession(prefs: PrefsStore, design: Design = newDesign()): Session {
  const store = createModelStore(design);
  const ui = createUiState();
  const place = createMemo(() => placeIn(store.model(), store.variant(), ui.chosen()));
  const base: Omit<Session, "files" | "tools" | "clipboard"> = {
    store,
    prefs,
    ui,
    selection: createSelection(() => place().variant),
    problems: createProblems(),
    dialogs: createDialogs(),
    place,
  };
  // These two use the rest of the session, and the tools are part of it.
  const session = { ...base, files: createFileOps(base) } as Session;
  session.tools = createToolHost(session);
  session.clipboard = createClipboard(session);
  session.problems.register("plan", () => planProblems(place().variant));
  return session;
}

export const SessionContext = createContext<Session>();
