// Copied from Emmenwood Designer, src/app/ui.ts at 9e81b76, and changed.
/**
 * A window's UI state that is never part of undo: the active tool, the building and level being
 * edited, menus, messages, and requests to the viewports.
 */

import { type Accessor, createSignal } from "solid-js";
import type { PaintTarget } from "../commands/finishes.ts";
import type { GardenChoice } from "../data/garden.ts";
import type { Choice } from "../derive/cabinetPlaces.ts";
import type { SchemeTrial } from "../derive/finishes.ts";
import { SUN_START, type SunTime } from "../derive/sun.ts";
import type { WallRef } from "../derive/wallViews.ts";
import type { RoofStyle } from "../geometry/roofs/roof.ts";
import type {
  BuildingId,
  DoorType,
  FixtureKind,
  LevelId,
  Opening,
  PlatformKind,
  SavedView,
  SectionLine,
  StairShape,
  UnitId,
  VariantId,
  ViewLook,
  WallKind,
  WindowType,
} from "../model/types.ts";
import type { Brush, Reach } from "./painting.ts";
import type { SelItem } from "./selection.ts";

export type ToolId =
  | "select"
  | "wall"
  | "room"
  | "door"
  | "window"
  | "opening"
  | "stairs"
  | "cabinet"
  | "fixture"
  | "roof"
  | "paint"
  | "dimension"
  | "note"
  /** Putting down a copy. It has no button of its own. */
  | "place"
  | "scaleImage"
  | "furniture"
  | "measure"
  | "section"
  | "walk"
  /** Picks routes, and stops for routines [FLOW-02]. */
  | "route"
  /** What one sees from a place [FLOW-07]. */
  | "sight"
  /** What's outdoors, on the site plan. */
  | "garden"
  | "platform";

/** "auto" draws exterior walls outdoors and interior ones inside a room [DP-02]. */
export type DrawKind = "auto" | WallKind;

/** What the wall and room tools draw. */
export interface Drawing {
  kind: DrawKind;
  /** The part of the wall that's drawn: "auto" is the outside of exterior walls [WALL-14]. */
  line: "auto" | "face" | "center" | "inside";
  /** The room tool's shape: a rectangle, or a regular one with this many sides [WALL-15]. */
  sides: 4 | 6 | 8;
  /** Turned by half a side. */
  turned: boolean;
  door: DoorType;
  window: WindowType;
  /** The size rectangle to place: a common size's ID. */
  size: string;
  /** What the cabinet tool puts down. */
  cabinet: Choice;
  fixture: FixtureKind;
  /** The next stairs. */
  stair: StairShape | "outdoor";
  turn: "left" | "right";
  /** Of the next doors and windows; nothing is the usual one. */
  style?: Opening["style"];
  grille?: Opening["grille"];
  head?: Opening["head"];
  /** What the outdoors tool adds, and how wide its next path is. */
  garden: GardenChoice;
  gardenWidth: number;
  roof: RoofStyle;
  platform: PlatformKind;
  porchRoof: RoofStyle | "none";
  roofPart: "roof" | "gable" | "shed" | "hip" | "chimney";
  /** The next door or window's width, if it isn't the usual one. */
  width?: number;
}

export type ViewName = "plan" | "front" | "back" | "left" | "right" | "iso" | "top" | "bottom";

export type ViewRequest =
  | { kind: "view"; view: ViewName }
  | { kind: "fit" }
  | { kind: "fitSelection" }
  /** The wall that `ui.wall` names, from inside its room [VIEW-03]. */
  | { kind: "wall" }
  /** Save the active view as a picture [OUT-02]. */
  | { kind: "picture" }
  /** Looks at the house from outdoors [VIEW-07]. */
  | { kind: "outside"; from: "eye" | "bird" }
  | { kind: "perspective"; on: boolean }
  /** The active perspective view's distance, a step closer or farther. */
  | { kind: "distance"; step: -1 | 1 }
  /** Where the active view's camera is, and putting it back [VIEW-09]. */
  | { kind: "camera"; done: (camera: SavedView["camera"]) => void }
  | { kind: "restoreCamera"; camera: SavedView["camera"] };

export interface Section {
  line?: SectionLine;
  /** Off, the line is kept for later. */
  on: boolean;
}

/** What the active viewport shows, for menus and actions. */
export interface ActiveView {
  index: number;
  kind: ViewName | "free" | "wall";
  perspective: boolean;
}

export function createEmitter<T>() {
  const listeners = new Set<(value: T) => void>();
  return {
    emit(value: T) {
      for (const l of listeners) l(value);
    },
    on(listener: (value: T) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type Emitter<T> = ReturnType<typeof createEmitter<T>>;

export interface PieState {
  x: number;
  y: number;
  sector: number | undefined;
}

export interface ContextMenuState {
  x: number;
  y: number;
  /** What was under the pointer; undefined for empty space. */
  target?: SelItem;
  /** Its own items, instead of the usual ones: entries, or registered actions by ID. */
  items?: (string | ContextItem)[];
}

/** A context-menu entry that isn't a registered action. */
export type ContextItem =
  | "-"
  | { heading: string }
  | {
      label: string;
      shortcut?: string;
      checked?: boolean;
      radio?: boolean;
      disabled?: boolean;
      run: () => void;
    };

export interface Notice {
  id: number;
  text: string;
  level: "info" | "error";
}

export interface Chosen {
  building?: BuildingId;
  level?: LevelId;
  /** The site, instead of a building. */
  site?: true;
}

export type Underlay = "none" | "below" | "above";

export interface UiState {
  tool: Accessor<ToolId>;
  setTool(tool: ToolId): void;
  drawing: Accessor<Drawing>;
  setDrawing(change: Partial<Drawing>): void;
  /** The building and level last chosen. `Session.place` settles on ones that exist [UI-04]. */
  chosen: Accessor<Chosen>;
  choose(building: BuildingId, level?: LevelId): void;
  /** The plan shows the whole site [SITE-03]. */
  chooseSite(): void;
  dimensionsVisible: Accessor<boolean>;
  /** In 3-D. */
  groundShown: Accessor<boolean>;
  setGroundShown(shown: boolean): void;
  roofsShown: Accessor<boolean>;
  setRoofsShown(shown: boolean): void;
  /** What 3-D leaves out, to look inside [VIEW-05]: all above the chosen level, and the walls
   * that face you. */
  dollhouse: Accessor<{ above: boolean; walls: boolean }>;
  setDollhouse(change: Partial<{ above: boolean; walls: boolean }>): void;
  /** How 3-D views and elevations are drawn [VIEW-08]. */
  look: Accessor<ViewLook>;
  setLook(look: ViewLook): void;
  /** When the sun of the shaded look shines [VIEW-10]. */
  sun: Accessor<SunTime>;
  setSun(sun: SunTime): void;
  /** Elevations show only the chosen building [VIEW-02]. */
  oneBuilding: Accessor<boolean>;
  setOneBuilding(v: boolean): void;
  setDimensionsVisible(v: boolean): void;
  /** The cut that every view but the plan is seen with [VIEW-09]. */
  /** Rooms have the color of their suite in the plan [SUITE-02]. */
  suiteTints: Accessor<boolean>;
  setSuiteTints(on: boolean): void;
  /** The variant whose plan shows beside this one's [FILE-11]. */
  compare: Accessor<VariantId | undefined>;
  setCompare(id: VariantId | undefined): void;
  /** Or of who they're for [FLOW-06]. */
  privacyTints: Accessor<boolean>;
  setPrivacyTints(on: boolean): void;
  /** Where people walk the most, in the plan [FLOW-04]. */
  trafficShown: Accessor<boolean>;
  setTrafficShown(on: boolean): void;
  /** The wall that's seen from inside its room [VIEW-03]. */
  wall: Accessor<WallRef | undefined>;
  setWall(ref: WallRef | undefined): void;
  section: Accessor<Section>;
  setSection(change: Partial<Section>): void;
  /** Where the human figure stands in the site [FIX-08]. */
  figure: Accessor<readonly [number, number, number] | undefined>;
  setFigure(at: readonly [number, number, number] | undefined): void;
  /** The light theme is showing, whether chosen or because the computer uses it [UI-02]. */
  lightTheme: Accessor<boolean>;
  setLightTheme(v: boolean): void;
  /** Levels hidden in 3-D, to look into the ones below [LEVEL-04]. */
  levelShown(building: BuildingId, level: LevelId): boolean;
  toggleLevel(building: BuildingId, level: LevelId): void;
  showAllLevels(): void;
  /** As `building/level`. */
  hiddenLevels: Accessor<ReadonlySet<string>>;
  setHiddenLevels(levels: Iterable<string>): void;
  anyHidden: Accessor<boolean>;
  /** Which other level shows faintly under the plan [LEVEL-02]. */
  underlay: Accessor<Underlay>;
  setUnderlay(u: Underlay): void;
  /** What the paint tool paints with, and how far it reaches [COLOR-08]. */
  brush: Accessor<Brush | undefined>;
  setBrush(b: Brush | undefined): void;
  reach: Accessor<Reach>;
  setReach(r: Reach): void;
  /** The next click takes up a color instead. */
  sampling: Accessor<boolean>;
  setSampling(on: boolean): void;
  /** A scheme shown while it's pointed at [COLOR-09]. */
  schemeTrial: Accessor<SchemeTrial | undefined>;
  setSchemeTrial(t: SchemeTrial | undefined): void;
  /** What a click would paint. */
  paintTarget: Accessor<PaintTarget | undefined>;
  setPaintTarget(t: PaintTarget | undefined): void;
  /** One of the selected cabinets [FIX-12]. */
  unit: Accessor<UnitId | undefined>;
  setUnit(id: UnitId | undefined): void;
  viewRequests: Emitter<ViewRequest>;
  activeView: Accessor<ActiveView | undefined>;
  setActiveView(v: ActiveView | undefined): void;
  /** Text for the status bar while a tool runs. */
  prompt: Accessor<string>;
  setPrompt(text: string): void;
  /** Pointer position in building coordinates, while over a viewport. */
  cursor: Accessor<[number, number] | undefined>;
  setCursor(p: [number, number] | undefined): void;
  hover: Accessor<SelItem | undefined>;
  setHover(item: SelItem | undefined): void;
  pie: Accessor<PieState | undefined>;
  setPie(state: PieState | undefined): void;
  contextMenu: Accessor<ContextMenuState | undefined>;
  openContextMenu(state: ContextMenuState): void;
  closeContextMenu(): void;
  /** The tree row whose name is being typed, by `selKey`. */
  renaming: Accessor<string | undefined>;
  setRenaming(key: string | undefined): void;
  /** Short messages shown as toasts. */
  notices: Accessor<Notice[]>;
  notify(text: string, level?: Notice["level"]): void;
  dismiss(id: number): void;
}

export function createUiState(): UiState {
  const [tool, setTool] = createSignal<ToolId>("select");
  const [drawing, setDrawing] = createSignal<Drawing>({
    kind: "auto",
    line: "auto",
    sides: 4,
    turned: false,
    door: "hinged",
    window: "doubleHung",
    size: "king-bed",
    cabinet: "base",
    fixture: "toilet",
    stair: "straight",
    turn: "left",
    garden: "strip:concrete",
    gardenWidth: 120,
    platform: "porch",
    porchRoof: "hip",
    roof: "gable",
    roofPart: "roof",
  });
  const [unit, setUnit] = createSignal<UnitId | undefined>(undefined);
  const [chosen, setChosen] = createSignal<Chosen>({});
  const [dimensionsVisible, setDimensionsVisible] = createSignal(true);
  const [groundShown, setGroundShown] = createSignal(true);
  const [roofsShown, setRoofsShown] = createSignal(true);
  const [dollhouse, setDollhouse] = createSignal({ above: false, walls: false });
  const [oneBuilding, setOneBuilding] = createSignal(false);
  const [look, setLook] = createSignal<ViewLook>("clean");
  const [sun, setSun] = createSignal<SunTime>(SUN_START);
  const [figure, setFigure] = createSignal<readonly [number, number, number] | undefined>(
    undefined,
  );
  const [section, setSection] = createSignal<Section>({ on: false });
  const [suiteTints, setSuiteTints] = createSignal(true);
  const [compare, setCompare] = createSignal<VariantId | undefined>(undefined);
  const [privacyTints, setPrivacyTints] = createSignal(false);
  const [trafficShown, setTrafficShown] = createSignal(false);
  const [wall, setWall] = createSignal<WallRef | undefined>(undefined);
  const [lightTheme, setLightTheme] = createSignal(false);
  const [prompt, setPrompt] = createSignal("");
  const [notices, setNotices] = createSignal<Notice[]>([]);
  const [hover, setHover] = createSignal<SelItem | undefined>(undefined);
  const [contextMenu, setContextMenu] = createSignal<ContextMenuState | undefined>(undefined);
  const [pie, setPie] = createSignal<PieState | undefined>(undefined);
  const [cursor, setCursor] = createSignal<[number, number] | undefined>(undefined);
  const [activeView, setActiveView] = createSignal<ActiveView | undefined>(undefined);
  const [renaming, setRenaming] = createSignal<string | undefined>(undefined);
  const [hidden, setHidden] = createSignal<ReadonlySet<string>>(new Set());
  const [brush, setBrush] = createSignal<Brush | undefined>(undefined);
  const [reach, setReach] = createSignal<Reach>("auto");
  const [sampling, setSampling] = createSignal(false);
  const [schemeTrial, setSchemeTrial] = createSignal<SchemeTrial | undefined>(undefined);
  const [paintTarget, setPaintTarget] = createSignal<PaintTarget | undefined>(undefined);
  const [underlay, setUnderlay] = createSignal<Underlay>("none");
  let nextNotice = 1;
  const dismiss = (id: number) => setNotices((list) => list.filter((n) => n.id !== id));
  return {
    tool,
    setTool: (t) => setTool(t),
    groundShown,
    setGroundShown: (shown) => setGroundShown(shown),
    roofsShown,
    dollhouse,
    setDollhouse: (c) => setDollhouse((d) => ({ ...d, ...c })),
    oneBuilding,
    look,
    setLook: (l) => setLook(l),
    sun,
    setSun: (s) => setSun(() => s),
    setOneBuilding: (v) => setOneBuilding(v),
    figure,
    setFigure: (at) => setFigure(() => at),
    section,
    suiteTints,
    setSuiteTints: (on) => setSuiteTints(on),
    compare,
    setCompare: (id) => setCompare(() => id),
    privacyTints,
    setPrivacyTints: (on) => setPrivacyTints(on),
    trafficShown,
    setTrafficShown: (on) => setTrafficShown(on),
    wall,
    setWall: (ref) => setWall(() => ref),
    setSection: (c) => setSection((s) => ({ ...s, ...c })),
    setRoofsShown: (on) => setRoofsShown(on),
    drawing,
    setDrawing: (change) => setDrawing((d) => ({ ...d, ...change })),
    chosen,
    choose: (building, level) => setChosen(() => ({ building, level })),
    chooseSite: () => setChosen(() => ({ site: true })),
    dimensionsVisible,
    setDimensionsVisible: (v) => setDimensionsVisible(v),
    lightTheme,
    setLightTheme: (v) => setLightTheme(v),
    levelShown: (b, l) => !hidden().has(`${b}/${l}`),
    toggleLevel: (b, l) =>
      setHidden((s) => {
        const next = new Set(s);
        if (!next.delete(`${b}/${l}`)) next.add(`${b}/${l}`);
        return next;
      }),
    showAllLevels: () => setHidden(new Set<string>()),
    hiddenLevels: hidden,
    setHiddenLevels: (levels) => setHidden(new Set(levels)),
    anyHidden: () => hidden().size > 0,
    underlay,
    setUnderlay: (u) => setUnderlay(u),
    brush,
    setBrush: (b) => setBrush(() => b),
    reach,
    setReach: (r) => setReach(r),
    sampling,
    setSampling: (on) => setSampling(on),
    schemeTrial,
    unit,
    setUnit: (id) => setUnit(() => id),
    setSchemeTrial: (t) => setSchemeTrial(() => t),
    paintTarget,
    setPaintTarget: (t) => setPaintTarget(() => t),
    viewRequests: createEmitter<ViewRequest>(),
    activeView,
    setActiveView: (v) => setActiveView(() => v),
    prompt,
    setPrompt: (t) => setPrompt(t),
    cursor,
    setCursor: (p) => setCursor(() => p),
    hover,
    setHover: (h) => setHover(() => h),
    pie,
    setPie: (s) => setPie(() => s),
    contextMenu,
    openContextMenu: (c) => setContextMenu(() => c),
    closeContextMenu: () => setContextMenu(undefined),
    renaming,
    setRenaming: (k) => setRenaming(() => k),
    notices,
    notify(text, level = "info") {
      const id = nextNotice++;
      setNotices((list) => [...list.slice(-3), { id, text, level }]);
      setTimeout(() => dismiss(id), level === "error" ? 6000 : 3500);
    },
    dismiss,
  };
}
