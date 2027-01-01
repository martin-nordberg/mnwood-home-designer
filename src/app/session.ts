// Copied from Emmenwood Designer, src/app/session.ts at 9e81b76, and changed.
/**
 * A window's session: one design per window, its store, the user's preferences and the UI state
 * that isn't part of undo. The UI gets it through context.
 */

import { type Accessor, createContext, createMemo } from "solid-js";
import { createModelStore, type ModelStore } from "../commands/store.ts";
import type { Side } from "../derive/dimensions.ts";
import type { WallRef } from "../derive/wallViews.ts";
import { newDesign } from "../model/factory.ts";
import type {
  Building,
  BuildingId,
  Design,
  Level,
  LevelId,
  Variant,
  VariantId,
  ViewLook,
} from "../model/types.ts";
import type { Lines } from "../outputs/hiddenLines.ts";
import { createToolHost, type ToolHost } from "../tools/host.ts";
import { type CabinetLibrary, createCabinetLibrary } from "./cabinetLibrary.ts";
import { type Clipboard, createClipboard } from "./clipboard.ts";
import { createDialogs, type Dialogs } from "./dialogs.ts";
import { createFileOps, type FileOps } from "./files.ts";
import { createFlow, type Flow } from "./flow.ts";
import { createHints } from "./hints.ts";
import { createPainter, type Painter } from "./painting.ts";
import { createPaletteStore, type PaletteStore } from "./palettes.ts";
import { planProblems } from "./planProblems.ts";
import type { PrefsStore } from "./prefs.ts";
import { createProblems, type Problems } from "./problems.ts";
import { createSelection, type Selection } from "./selection.ts";
import { type Chosen, createUiState, type UiState } from "./ui.ts";
import { createWalker, type Walker } from "./walker.ts";

/** What's being edited. A variant can be without buildings. */
export interface Place {
  variantId: VariantId;
  variant: Variant;
  /** The whole site, and no building. */
  site?: true;
  buildingId?: BuildingId;
  building?: Building;
  levelId?: LevelId;
  level?: Level;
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
  walker: Walker;
  clipboard: Clipboard;
  palettes: PaletteStore;
  /** The user's own cabinets [FIX-13]. */
  cabinets: CabinetLibrary;
  painter: Painter;
  /** Routes, routines and traffic [FLOW-02]. */
  flow: Flow;
  /** The lines of one side of a building, while there's a 3-D view to take them from [OUT-01]. */
  /** The lines of a wall from inside its room, from its left end and the level's floor. */
  /** The building from outdoors, for the presentation page [OUT-05]. */
  drawPicture?:
    | ((
        building: BuildingId,
        from: "eye" | "bird",
        look: ViewLook,
      ) => Promise<HTMLCanvasElement | undefined>)
    | undefined;
  drawWall?: ((ref: WallRef) => Promise<Lines>) | undefined;
  drawElevation?: ((building: BuildingId, side: Side) => Promise<Lines>) | undefined;
}

/** The chosen building and level, or the nearest thing that exists. */
export function placeIn(design: Design, variantId: VariantId, chosen: Chosen): Place {
  const variant = design.variants[variantId] as Variant;
  if (chosen.site) return { variantId, variant, site: true };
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
  const base: Omit<Session, "files" | "tools" | "clipboard" | "walker" | "painter" | "flow"> = {
    store,
    prefs,
    ui,
    selection: createSelection(() => place().variant),
    problems: createProblems(),
    dialogs: createDialogs(),
    palettes: createPaletteStore(typeof indexedDB !== "undefined"),
    cabinets: createCabinetLibrary(typeof indexedDB !== "undefined"),
    place,
  };
  // These use the rest of the session, and the tools are part of it.
  const session = { ...base, files: createFileOps(base) } as Session;
  session.walker = createWalker(session);
  session.painter = createPainter(session);
  session.flow = createFlow(session);
  session.tools = createToolHost(session);
  session.clipboard = createClipboard(session);
  session.problems.register("plan", () => planProblems(place().variant));
  session.problems.register("hints", createHints(session));
  return session;
}

export const SessionContext = createContext<Session>();
