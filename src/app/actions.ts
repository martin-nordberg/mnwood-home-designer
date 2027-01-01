// Copied from Emmenwood Designer, src/app/actions.ts at 9e81b76, and changed.
/**
 * Actions: everything a menu item, toolbar button or shortcut can do. Features register their
 * implementation with `bind`. Until then an action shows disabled.
 */

import { type Accessor, createSignal } from "solid-js";
import { ownWalls } from "../commands/clip.ts";
import { changeDim, restoreDims } from "../commands/dims.ts";
import { updateItem } from "../commands/items.ts";
import { addLevel, duplicateLevel, moveLevel } from "../commands/levels.ts";
import { deletePlatform, updatePlatform } from "../commands/platforms.ts";
import { deleteChimney, deleteDormer } from "../commands/roofParts.ts";
import { deleteRoof, updateRoof, updateRoofEdge } from "../commands/roofs.ts";
import { updateRoom } from "../commands/roomEdits.ts";
import { copyFeatures, deleteFeatures, updateFeature } from "../commands/site.ts";
import { deleteStairs } from "../commands/stairs.ts";
import {
  addBuilding,
  deleteBuilding,
  deleteLevel,
  duplicateBuilding,
  setSettings,
  updateBuilding,
  updateLevel,
} from "../commands/structure.ts";
import { removeTracing } from "../commands/tracing.ts";
import {
  addVariant,
  deleteVariant,
  duplicateVariant,
  renameVariant,
} from "../commands/variants.ts";
import { deleteItems } from "../commands/walls.ts";
import { newId } from "../model/ids.ts";
import { type Building, type BuildingKind, VIEW_LOOKS } from "../model/types.ts";
import { figureSpot } from "./figure.ts";
import { chooseImage } from "./images.ts";
import { selKey } from "./selection.ts";
import type { Place, Session } from "./session.ts";
import { goToSite, ON_SITE } from "./site.ts";
import { insertTracing } from "./tracing.ts";
import type { ToolId, ViewName } from "./ui.ts";
import { showWall, suggestWall } from "./wallView.ts";

interface Def {
  id: string;
  label: string;
  /** As shown, for example "Ctrl+Shift+Z". */
  shortcut?: string;
  /** A longer tooltip. */
  hint?: string;
}

export interface Action extends Def {
  enabled: Accessor<boolean>;
  checked: Accessor<boolean>;
  /** The action is a toggle or a choice: it reports a checked state. */
  isToggle: Accessor<boolean>;
  run(): void;
}

interface Impl {
  run(): void;
  enabled?: Accessor<boolean>;
  checked?: Accessor<boolean>;
}

export interface ActionRegistry {
  get(id: string): Action;
  all(): Action[];
  /** Provide or replace an action's implementation. */
  bind(id: string, impl: Impl): void;
  /** Run the action whose shortcut matches; true if one did. */
  handleKey(e: KeyboardEvent): boolean;
}

/** The same letters as Emmenwood Designer where the views correspond. */
export const VIEWS: [Exclude<ViewName, "top" | "bottom">, string, string?][] = [
  ["plan", "Plan", "T"],
  ["front", "Front", "F"],
  ["back", "Back", "B"],
  ["left", "Left", "L"],
  ["right", "Right", "R"],
  ["iso", "Iso", "I"],
];

/** Label, key, and what its tooltip says. */
const TOOLS: [ToolId, string, string?, string?][] = [
  ["select", "Select", "Escape", "Select and move things. Drag a wall, a door or a label"],
  ["wall", "Wall", "W", "Wall: click each corner, or drag. Type a length for the next one"],
  ["room", "Room", "O", "Room: drag from corner to corner, or type its width and depth"],
  ["door", "Door", "D", "Door: point at a wall and click. X changes the hinge side"],
  ["window", "Window", "N", "Window: point at a wall and click"],
  ["opening", "Opening", undefined, "Opening without a door: point at a wall and click"],
  ["stairs", "Stairs", "A", "Stairs: click where they start, or drag the way they go up"],
  ["cabinet", "Cabinets", "C", "Cabinets: drag along a wall for a run of them, or click for one"],
  ["fixture", "Fixtures", "V", "Fixtures: click where one goes. It turns its back to the wall"],
  ["furniture", "Size rectangle", "U", "Size rectangle: shows if a bed, sofa or car fits"],
  ["roof", "Roof", "Q", "Roof: click a part of the house, or an edge of a roof to change it"],
  ["platform", "Porch or deck", "Shift+Q", "Porch, deck or balcony: drag it against the house"],
  ["paint", "Paint", "K", "Paint: choose a color, then click walls, trim, doors or siding in 3-D"],
  ["dimension", "Dimension", "E", "Dimension of your own: click two points, then where it goes"],
  ["note", "Note", "J", "Note: click where it goes, then type"],
  ["measure", "Measure", "M", "Measure between two points. Enter keeps it as a dimension"],
  ["section", "Section", "S", "Section: click or drag a line to cut the house open along it"],
  ["garden", "Outdoors", "Y", "Outdoors: paths, paving, beds, fences and trees on the site plan"],
  ["route", "Routes", "Shift+G", "Routes and routines: how far one walks, and where"],
  ["sight", "Sightlines", "Shift+L", "Sightlines: click a place to see what's in sight from it"],
  ["walk", "Walk", "G", "Walk through the house: click where to go, drag to look around"],
];

const NEW_BUILDINGS: [BuildingKind, string][] = [
  ["house", "House"],
  ["garage", "Garage"],
  ["workshop", "Workshop"],
  ["shed", "Shed"],
];

const DEFS: Def[] = [
  { id: "file.new", label: "New window", shortcut: "Ctrl+N" },
  {
    id: "file.starter",
    label: "New from the starter house",
    hint: "A small cottage with a porch, to change as you like",
  },
  { id: "file.open", label: "Open…", shortcut: "Ctrl+O" },
  { id: "file.save", label: "Save", shortcut: "Ctrl+S" },
  { id: "file.saveAs", label: "Save As…", shortcut: "Ctrl+Shift+S" },
  { id: "file.print", label: "Print or save plans…", shortcut: "Ctrl+P" },
  {
    id: "file.rooms",
    label: "Rooms and colors…",
    hint: "A list to print, or to save for a spreadsheet",
  },
  { id: "file.picture", label: "Save view as PNG…" },
  { id: "edit.undo", label: "Undo", shortcut: "Ctrl+Z" },
  { id: "edit.redo", label: "Redo", shortcut: "Ctrl+Y" },
  { id: "edit.redo2", label: "Redo", shortcut: "Ctrl+Shift+Z" },
  {
    id: "insert.tracing",
    label: "Tracing image…",
    hint: "A picture under the plan, to draw over",
  },
  { id: "edit.cut", label: "Cut", shortcut: "Ctrl+X" },
  { id: "edit.copy", label: "Copy", shortcut: "Ctrl+C" },
  { id: "edit.paste", label: "Paste", shortcut: "Ctrl+V" },
  {
    id: "edit.duplicate",
    label: "Duplicate",
    shortcut: "Ctrl+D",
    hint: "A copy of its own, which you place with a click",
  },
  { id: "edit.mirror", label: "Mirrored copy", shortcut: "Ctrl+Shift+D" },
  { id: "edit.rename", label: "Rename", shortcut: "F2" },
  { id: "edit.delete", label: "Delete", shortcut: "Delete" },
  { id: "edit.preferences", label: "Preferences…" },
  ...VIEWS.map(([view, label, shortcut]) => ({ id: `view.${view}`, label, shortcut })),
  {
    id: "view.site",
    label: "Site plan",
    shortcut: "Shift+Y",
    hint: "All buildings from above, to move and turn them, and what's around them",
  },
  {
    id: "view.wall",
    label: "Wall from inside",
    shortcut: "Shift+W",
    hint: "Look square at a wall of a room: the one that goes with what's selected",
  },
  { id: "view.fit", label: "Zoom to fit", shortcut: "Z" },
  { id: "view.fitSelection", label: "Zoom to selection", shortcut: "Shift+Z" },
  {
    id: "view.perspective",
    label: "Perspective",
    shortcut: "P",
    hint: "Draw the 3-D view in perspective",
  },
  { id: "view.closer", label: "Closer", shortcut: "[", hint: "Stronger perspective" },
  { id: "view.farther", label: "Farther", shortcut: "]", hint: "Flatter perspective" },
  { id: "view.layout.single", label: "One view" },
  { id: "view.layout.side", label: "Two views", hint: "Two views: plan and 3-D" },
  { id: "view.layout.quad", label: "Four views" },
  { id: "view.dimensions", label: "Dimensions" },
  { id: "view.ground", label: "Ground", hint: "Ground and garden in 3-D views" },
  {
    id: "view.roofs",
    label: "Roofs in 3-D",
    shortcut: "H",
    hint: "Lift the roofs off to look into the rooms",
  },
  { id: "view.look.clean", label: "Clean", hint: "Flat colors and lines" },
  {
    id: "view.look.shaded",
    label: "Shaded",
    hint: "Sunlight and shadows, by month and time of day",
  },
  { id: "view.look.sketch", label: "Sketch", hint: "Pencil lines and thin washes on paper" },
  { id: "view.eyeLevel", label: "From the street", hint: "The house as someone outdoors sees it" },
  { id: "view.birdsEye", label: "From the air", hint: "The house and its site from above" },
  {
    id: "view.dollhouse",
    label: "Dollhouse",
    shortcut: "Shift+H",
    hint: "Dollhouse: look into the chosen level from above, without its ceilings",
  },
  {
    id: "view.facingWalls",
    label: "Hide walls facing you",
    hint: "In 3-D, leave out the outer walls on your side",
  },
  {
    id: "view.section",
    label: "Cut at the section",
    shortcut: "Shift+S",
    hint: "Turn the section off, or on again",
  },
  {
    id: "view.figure",
    label: "Human figure",
    hint: "Someone 5′ 8″ tall, for scale. Drag them in an elevation or in 3-D",
  },
  { id: "view.saved", label: "Saved views…", hint: "Keep this view, or go back to one" },
  {
    id: "view.oneBuilding",
    label: "One building in elevations",
    hint: "Front, back, left and right show only the chosen building",
  },
  {
    id: "view.privacy",
    label: "Public and private",
    hint: "In the plan: public rooms blue, private ones rose, and service rooms gold",
  },
  {
    id: "view.traffic",
    label: "Traffic map",
    hint: "In the plan, where your daily routines walk the most",
  },
  {
    id: "view.suites",
    label: "Suite colors",
    hint: "In the plan, rooms have the color of their suite",
  },
  {
    id: "view.fullDimensions",
    label: "Full dimension strings",
    hint: "Along the outer walls, to each opening and partition",
  },
  {
    id: "view.restoreDimensions",
    label: "Restore dimensions",
    hint: "Put back the dimensions and room labels you moved or deleted on this level",
  },
  { id: "view.lightTheme", label: "Light theme", hint: "Switch between the dark and light themes" },
  { id: "view.planStyle.theme", label: "Like the theme" },
  { id: "view.planStyle.blueprint", label: "Blueprint" },
  { id: "view.planStyle.white", label: "Dark lines on white" },
  { id: "view.panel.tree", label: "Tree" },
  { id: "view.panel.properties", label: "Properties pane" },
  { id: "view.panel.problems", label: "Problems drawer" },
  { id: "level.up", label: "Level up", shortcut: "PageUp" },
  { id: "level.down", label: "Level down", shortcut: "PageDown" },
  {
    id: "level.addAbove",
    label: "Add level on top",
    hint: "Starts with the outer walls of the one below",
  },
  {
    id: "level.addBelow",
    label: "Add level at the bottom",
    hint: "Starts with the outer walls of the one above",
  },
  {
    id: "level.addAttic",
    label: "Add attic",
    hint: "Rooms within the roof: walls, floor and ceilings end at the slopes",
  },
  { id: "level.addEmpty", label: "Add empty level on top" },
  { id: "level.duplicate", label: "Duplicate level", hint: "A full copy, right above this one" },
  { id: "level.raise", label: "Move level up", hint: "Changes places with the level above" },
  { id: "level.lower", label: "Move level down", hint: "Changes places with the level below" },
  { id: "level.visible", label: "Show level in 3-D" },
  { id: "level.showAll", label: "Show all levels in 3-D" },
  { id: "view.underlay.none", label: "No other level" },
  { id: "view.underlay.below", label: "Level below, faintly" },
  { id: "view.underlay.above", label: "Level above, faintly" },
  ...NEW_BUILDINGS.map(([kind, label]) => ({ id: `building.${kind}`, label })),
  { id: "building.duplicate", label: "Duplicate building", hint: "A full copy, beside the others" },
  { id: "variant.add", label: "New empty variant" },
  {
    id: "variant.all",
    label: "Variants…",
    hint: "Name and compare them, and bring parts of one into another",
  },
  {
    id: "variant.next",
    label: "Next variant",
    shortcut: "Shift+V",
    hint: "Flip through the variants",
  },
  {
    id: "variant.compare",
    label: "Compare side by side",
    hint: "This variant's plan beside another's. They move and zoom together",
  },
  { id: "variant.duplicate", label: "Duplicate variant", hint: "Try a change on a full copy" },
  { id: "variant.rename", label: "Rename variant…" },
  { id: "variant.delete", label: "Delete variant" },
  ...TOOLS.map(([tool, label, shortcut, hint]) => ({ id: `tool.${tool}`, label, shortcut, hint })),
  {
    id: "tools.schemes",
    label: "Color schemes…",
    hint: "Colors by role, indoors and outdoors, to switch between",
  },
  {
    id: "tools.hints",
    label: "Hints…",
    hint: "Which kinds of advice to show in the problems drawer",
  },
  {
    id: "tools.roomGraph",
    label: "Room graph…",
    hint: "Rooms as bubbles, by how deep they lie from the front door",
  },
  {
    id: "tools.suites",
    label: "Suites…",
    hint: "Which rooms are for whom, and how large each part is",
  },
  {
    id: "tools.palettes",
    label: "Paint palettes…",
    hint: "Your own colors, and those that come with the program",
  },
  { id: "help.shortcuts", label: "Shortcuts and pen reference" },
  { id: "help.expressKeys", label: "ExpressKey card" },
  { id: "help.about", label: "About Emmenwood Home Designer" },
];

/**
 * Every shortcut, for the reference under Help: by group (the start of the ID), one row
 * per command. It's made from the commands themselves, so it can't drift from what the keys do.
 */
export function shortcutList(): { group: string; id: string; keys: string; label: string }[] {
  const rows: ReturnType<typeof shortcutList> = [];
  for (const d of DEFS) {
    if (!d.shortcut) continue;
    const group = d.id.split(".")[0] ?? "";
    const same = rows.find((r) => r.group === group && r.label === d.label);
    if (same) same.keys += ` or ${d.shortcut}`;
    else rows.push({ group, id: d.id, keys: d.shortcut, label: d.label });
  }
  return rows;
}

/** Does the key press match, say, "Ctrl+Shift+Z"? Ctrl also matches ⌘. Letters ignore case. */
export function shortcutMatches(
  shortcut: string,
  e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">,
): boolean {
  const parts = shortcut.split("+");
  const key = parts[parts.length - 1] ?? "";
  const ctrl = parts.includes("Ctrl");
  const shift = parts.includes("Shift");
  if (ctrl !== (e.ctrlKey || e.metaKey) || shift !== e.shiftKey || e.altKey) return false;
  return e.key.length === 1 ? e.key.toUpperCase() === key.toUpperCase() : e.key === key;
}

/** "Shed", then "Shed 2" and so on. */
export function freeName(name: string, taken: string[]): string {
  if (!taken.includes(name)) return name;
  let n = 2;
  while (taken.includes(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}

const ORDINALS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"];

/** What a new level is called: floors above, basements below. */
export function levelName(b: Building, at: "top" | "bottom"): string {
  const taken = Object.values(b.levels).map((l) => l.name);
  if (at === "bottom") return freeName("Basement", taken);
  const above = b.levelOrder.length - b.levelOrder.indexOf(b.firstFloor);
  return freeName(ORDINALS[above] ? `${ORDINALS[above]} floor` : `Floor ${above + 1}`, taken);
}

export function createActions(session: Session): ActionRegistry {
  const impls = new Map<string, Impl>();
  const [version, setVersion] = createSignal(0);
  const impl = (id: string) => {
    version();
    return impls.get(id);
  };
  const make = (d: Def): Action => ({
    ...d,
    enabled: () => {
      const i = impl(d.id);
      return !!i && (i.enabled?.() ?? true);
    },
    checked: () => impl(d.id)?.checked?.() ?? false,
    isToggle: () => !!impl(d.id)?.checked,
    run: () => {
      const i = impls.get(d.id);
      if (i && (i.enabled?.() ?? true)) i.run();
    },
  });
  const actions = new Map(DEFS.map((d) => [d.id, make(d)]));
  const registry: ActionRegistry = {
    get(id) {
      const a = actions.get(id);
      if (!a) throw new Error(`Unknown action ${id}`);
      return a;
    },
    all: () => [...actions.values()],
    bind(id, i) {
      if (!actions.has(id)) throw new Error(`Unknown action ${id}`);
      impls.set(id, i);
      setVersion((v) => v + 1);
    },
    handleKey(e) {
      for (const a of actions.values())
        if (a.shortcut && shortcutMatches(a.shortcut, e) && a.enabled()) {
          a.run();
          return true;
        }
      return false;
    },
  };
  bindBuiltIns(session, registry);
  return registry;
}

function bindBuiltIns(session: Session, { bind, get }: ActionRegistry): void {
  const { store, prefs, ui, selection, place, dialogs } = session;
  /** Where one was before going to the site. */
  let lastPlace: Partial<Place> = {};
  const toSitePlan = () => {
    lastPlace = place();
    goToSite(session);
    if (ui.activeView()?.kind !== "plan" && prefs.current().layout.viewports === "single")
      ui.viewRequests.emit({ kind: "view", view: "plan" });
  };
  const report = (r: { ok: boolean; error?: string }) => {
    if (r.error) ui.notify(r.error, "error");
    return r.ok;
  };

  bind("file.new", { run: () => session.files.newWindow() });
  bind("file.starter", { run: () => void session.files.newStarter() });
  bind("file.open", { run: () => void session.files.open() });
  bind("file.save", { run: () => void session.files.save() });
  bind("file.rooms", {
    run: () => void import("../ui/dialogs/roomList.tsx").then((m) => m.openRoomList(session)),
  });
  bind("file.print", {
    // Loaded on demand: it's UI, and this module also runs in unit tests.
    run: () => void import("../ui/dialogs/print.tsx").then((m) => m.openPrint(session)),
    enabled: () => !!place().level || !!place().site,
  });
  bind("file.picture", { run: () => ui.viewRequests.emit({ kind: "picture" }) });
  bind("file.saveAs", { run: () => void session.files.saveAs() });

  bind("edit.undo", { run: () => store.undo(), enabled: store.canUndo });
  for (const id of ["edit.redo", "edit.redo2"])
    bind(id, { run: () => store.redo(), enabled: store.canRedo });
  const structural = () => {
    const s = selection.one();
    return s?.kind === "building" || s?.kind === "level" ? s : undefined;
  };
  const nameable = () => {
    const s = selection.one();
    return s?.kind === "room" ||
      s?.kind === "note" ||
      s?.kind === "item" ||
      s?.kind === "roof" ||
      s?.kind === "feature" ||
      s?.kind === "platform"
      ? s
      : structural();
  };
  bind("edit.rename", {
    run: () => {
      const s = nameable();
      if (!s) return;
      prefs.update((p) => {
        p.layout.leftOpen = true;
      });
      ui.setRenaming(selKey(s));
    },
    enabled: () => !!nameable(),
  });
  bind("insert.tracing", {
    run: () => void chooseImage().then((file) => file && insertTracing(session, file)),
    enabled: () => !!place().level,
  });
  const { clipboard } = session;
  bind("edit.copy", { run: () => clipboard.copy(), enabled: clipboard.canCopy });
  bind("edit.cut", {
    run: () => clipboard.cut(),
    enabled: () => clipboard.canCopy() && !selection.items().some((s) => s.kind === "room"),
  });
  bind("edit.paste", {
    run: () =>
      void clipboard.pasteFromSystem().then((ok) => {
        if (!ok) ui.notify("There's nothing on the clipboard to paste here.");
      }),
    enabled: () => !!place().level,
  });
  const features = () => selection.items().flatMap((s) => (s.kind === "feature" ? [s.id] : []));
  bind("edit.duplicate", {
    run: () => {
      const ids = features().map((id): [string, string] => [id, newId()]);
      if (!ids.length) return clipboard.duplicate();
      if (report(store.dispatch(copyFeatures, { ids, by: [48, -48] })))
        selection.set(ids.map(([, id]) => ({ kind: "feature", id })));
    },
    enabled: () => clipboard.canCopy() || features().length > 0,
  });
  bind("edit.mirror", { run: () => clipboard.duplicate(true), enabled: clipboard.canCopy });
  bind("edit.delete", {
    run: () => {
      if (features().length) return report(store.dispatch(deleteFeatures, { ids: features() }));
      const one = selection.one();
      if (one?.kind === "tracing") {
        const { building, level } = one;
        return report(store.dispatch(removeTracing, { building, level }));
      }
      const dims = selection.items().filter((s) => s.kind === "dim");
      const [dim] = dims;
      if (dim) {
        const { building, level } = dim;
        const keys = dims.filter((d) => d.level === level).map((d) => d.id);
        return report(store.dispatch(changeDim, { building, level, keys, hidden: true }));
      }
      if (one?.kind === "roof")
        return report(store.dispatch(deleteRoof, { building: one.building, id: one.id }));
      if (one?.kind === "dormer")
        return report(store.dispatch(deleteDormer, { building: one.building, id: one.id }));
      if (one?.kind === "chimney")
        return report(store.dispatch(deleteChimney, { building: one.building, id: one.id }));
      if (one?.kind === "platform")
        return report(store.dispatch(deletePlatform, { building: one.building, id: one.id }));
      if (one?.kind === "roofEdge") {
        const [id, edge] = one.id.split("/") as [string, string];
        return report(store.dispatch(updateRoofEdge, { building: one.building, id, edge }));
      }
      const stairs = selection.items().flatMap((s) => (s.kind === "stair" ? [s] : []));
      const [stair] = stairs;
      if (stair && stairs.length === selection.items().length) {
        const { building } = stair;
        const ids = stairs.flatMap((s) => (s.building === building ? [s.id] : []));
        return report(store.dispatch(deleteStairs, { building, ids }));
      }
      const standing = selection
        .items()
        .flatMap((s) =>
          s.kind === "wall" ||
          s.kind === "opening" ||
          s.kind === "manual" ||
          s.kind === "note" ||
          s.kind === "item"
            ? [s]
            : [],
        );
      const [first] = standing;
      if (first) {
        const { building, level } = first;
        const ids = (kind: (typeof first)["kind"]) =>
          standing.flatMap((s) => (s.kind === kind && s.level === level ? [s.id] : []));
        const args = {
          building,
          level,
          walls: ids("wall"),
          openings: ids("opening"),
          dims: ids("manual"),
          notes: ids("note"),
          items: ids("item"),
        };
        return report(store.dispatch(deleteItems, args));
      }
      const rooms = selection.items().filter((s) => s.kind === "room");
      const [room] = rooms;
      if (room) {
        const { building, level } = room;
        const l = place().variant.buildings[building]?.levels[level];
        const walls = l ? rooms.flatMap((r) => (r.level === level ? ownWalls(l, r.id) : [])) : [];
        if (walls.length)
          return report(
            store.dispatch(deleteItems, { building, level, walls: [...new Set(walls)] }),
          );
        return ui.notify(
          "Its walls belong to other rooms too. Delete a wall to join it with the room next to it.",
        );
      }
      const s = structural();
      if (s?.kind === "building") report(store.dispatch(deleteBuilding, { id: s.building }));
      if (s?.kind === "level")
        report(store.dispatch(deleteLevel, { building: s.building, id: s.level }));
    },
    enabled: () =>
      !!structural() ||
      selection
        .items()
        .some((s) =>
          [
            "room",
            "wall",
            "opening",
            "dim",
            "manual",
            "note",
            "item",
            "stair",
            "roof",
            "roofEdge",
            "dormer",
            "chimney",
            "tracing",
            "feature",
            "platform",
          ].includes(s.kind),
        ),
  });
  bind("edit.preferences", {
    // Loaded on demand: the form is UI, and this module also runs in unit tests.
    run: () =>
      void import("../ui/dialogs/preferences.tsx").then(({ PreferencesForm }) =>
        dialogs.ask({
          title: "Preferences",
          body: () => PreferencesForm({ prefs }),
          buttons: [{ label: "Done", value: "done", primary: true }],
          dismissValue: "done",
        }),
      ),
  });

  bind("tools.hints", {
    run: () => void import("../ui/dialogs/hints.tsx").then((m) => m.openHints(session)),
  });
  bind("tools.roomGraph", {
    run: () => void import("../ui/dialogs/roomGraph.tsx").then((m) => m.openRoomGraph(session)),
  });
  bind("tools.suites", {
    run: () => void import("../ui/dialogs/suites.tsx").then((m) => m.openSuites(session)),
  });
  bind("view.privacy", {
    run: () => ui.setPrivacyTints(!ui.privacyTints()),
    checked: ui.privacyTints,
  });
  bind("view.traffic", {
    run: () => ui.setTrafficShown(!ui.trafficShown()),
    checked: ui.trafficShown,
  });
  bind("view.suites", {
    run: () => ui.setSuiteTints(!ui.suiteTints()),
    checked: ui.suiteTints,
  });
  bind("tools.schemes", { run: () => ui.tool() !== "paint" && get("tool.paint").run() });
  bind("tools.palettes", {
    run: () =>
      void import("../ui/dialogs/palettes.tsx").then(({ PaletteManager }) =>
        dialogs.ask({
          title: "Paint palettes",
          body: () => PaletteManager({ palettes: session.palettes, notify: (m) => ui.notify(m) }),
          buttons: [{ label: "Done", value: "done", primary: true }],
          dismissValue: "done",
        }),
      ),
  });
  for (const [view] of VIEWS)
    bind(`view.${view}`, { run: () => ui.viewRequests.emit({ kind: "view", view }) });
  bind("view.site", {
    run: () => {
      if (place().site) {
        const id = lastPlace.buildingId ?? place().variant.buildingOrder[0];
        return id && ui.choose(id, lastPlace.levelId);
      }
      toSitePlan();
    },
    checked: () => !!place().site,
  });
  bind("view.wall", {
    run: () => showWall(session, suggestWall(session)),
    enabled: () => !!place().level,
  });
  bind("view.fit", { run: () => ui.viewRequests.emit({ kind: "fit" }) });
  bind("view.fitSelection", {
    run: () => ui.viewRequests.emit({ kind: "fitSelection" }),
    enabled: () => selection.items().length > 0,
  });
  const inPerspective = () => ui.activeView()?.perspective === true;
  bind("view.perspective", {
    run: () => ui.viewRequests.emit({ kind: "perspective", on: !inPerspective() }),
    checked: inPerspective,
  });
  bind("view.closer", {
    run: () => ui.viewRequests.emit({ kind: "distance", step: -1 }),
    enabled: inPerspective,
  });
  bind("view.farther", {
    run: () => ui.viewRequests.emit({ kind: "distance", step: 1 }),
    enabled: inPerspective,
  });
  for (const layout of ["single", "side", "quad"] as const)
    bind(`view.layout.${layout}`, {
      run: () =>
        prefs.update((p) => {
          p.layout.viewports = layout;
        }),
      checked: () => prefs.prefs().layout.viewports === layout,
    });
  for (const style of ["theme", "blueprint", "white"] as const)
    bind(`view.planStyle.${style}`, {
      run: () =>
        prefs.update((p) => {
          p.planStyle = style;
        }),
      checked: () => prefs.prefs().planStyle === style,
    });
  bind("view.fullDimensions", {
    run: () =>
      report(store.dispatch(setSettings, { fullDims: !store.current().settings.fullDims })),
    checked: () => store.model().settings.fullDims,
  });
  bind("view.restoreDimensions", {
    run: () => {
      const { buildingId: building, levelId: level } = place();
      if (building && level) report(store.dispatch(restoreDims, { building, level }));
    },
    enabled: () => Object.keys(place().level?.dims.changes ?? {}).length > 0,
  });
  bind("view.dimensions", {
    run: () => ui.setDimensionsVisible(!ui.dimensionsVisible()),
    checked: ui.dimensionsVisible,
  });
  bind("view.ground", {
    run: () => ui.setGroundShown(!ui.groundShown()),
    checked: ui.groundShown,
  });
  bind("view.roofs", {
    run: () => ui.setRoofsShown(!ui.roofsShown()),
    checked: ui.roofsShown,
  });
  /** Looking inside is for 3-D, so it goes there. */
  const inside = (change: Parameters<typeof ui.setDollhouse>[0]) => {
    ui.setDollhouse(change);
    const kind = ui.activeView()?.kind;
    const three = kind === "iso" || kind === "free";
    const on = Object.values(change).some(Boolean);
    // With the plan beside it, a 3-D view may well be showing already.
    if (on && !three && prefs.current().layout.viewports === "single")
      ui.viewRequests.emit({ kind: "view", view: "iso" });
  };
  bind("view.figure", {
    run: () =>
      ui.setFigure(ui.figure() ? undefined : figureSpot(place().variant, place().building)),
    checked: () => !!ui.figure(),
  });
  bind("view.section", {
    run: () => ui.setSection({ on: !ui.section().on }),
    checked: () => ui.section().on,
    enabled: () => !!ui.section().line,
  });
  for (const look of VIEW_LOOKS)
    bind(`view.look.${look}`, {
      // From the toolbar, a second click goes back.
      run: () => ui.setLook(ui.look() === look ? "clean" : look),
      checked: () => ui.look() === look,
    });
  bind("view.eyeLevel", { run: () => ui.viewRequests.emit({ kind: "outside", from: "eye" }) });
  bind("view.birdsEye", { run: () => ui.viewRequests.emit({ kind: "outside", from: "bird" }) });
  bind("view.saved", {
    run: () => void import("../ui/dialogs/savedViews.tsx").then((m) => m.openSavedViews(session)),
  });
  bind("view.dollhouse", {
    run: () => inside({ above: !ui.dollhouse().above }),
    checked: () => ui.dollhouse().above,
  });
  bind("view.facingWalls", {
    run: () => inside({ walls: !ui.dollhouse().walls }),
    checked: () => ui.dollhouse().walls,
  });
  bind("view.oneBuilding", {
    run: () => ui.setOneBuilding(!ui.oneBuilding()),
    checked: ui.oneBuilding,
  });
  bind("view.lightTheme", {
    run: () =>
      prefs.update((p) => {
        p.theme = ui.lightTheme() ? "dark" : "light";
      }),
    checked: ui.lightTheme,
  });
  for (const [pane, key] of [
    ["tree", "leftOpen"],
    ["properties", "rightOpen"],
    ["problems", "bottomOpen"],
  ] as const)
    bind(`view.panel.${pane}`, {
      run: () =>
        prefs.update((p) => {
          p.layout[key] = !p.layout[key];
        }),
      checked: () => prefs.prefs().layout[key],
    });

  // Levels.
  const levelAt = (step: 1 | -1) => {
    const { building, levelId } = place();
    return building?.levelOrder[building.levelOrder.indexOf(levelId as string) + step];
  };
  for (const [id, step] of [
    ["level.up", 1],
    ["level.down", -1],
  ] as const)
    bind(id, {
      run: () => {
        const { buildingId } = place();
        const next = levelAt(step);
        if (buildingId && next) ui.choose(buildingId, next);
      },
      enabled: () => !!levelAt(step),
    });
  for (const [id, at, walls] of [
    ["level.addAbove", "top", true],
    ["level.addBelow", "bottom", true],
    ["level.addAttic", "top", true],
    ["level.addEmpty", "top", false],
  ] as const)
    bind(id, {
      run: () => {
        const { building, buildingId } = place();
        if (!building || !buildingId) return;
        const level = newId();
        const attic = id === "level.addAttic";
        const name = attic ? "Attic" : levelName(building, at);
        const args = { building: buildingId, id: level, name, at, walls, attic };
        if (!report(store.dispatch(addLevel, args))) return;
        ui.choose(buildingId, level);
        selection.set([{ kind: "level", building: buildingId, level }]);
      },
      enabled: () => !!place().building,
    });

  /** The level that's selected, or the one the plan shows. */
  const levelHere = () => {
    const s = selection.one();
    const { buildingId, levelId } = place();
    if (s?.kind === "level") return { building: s.building, id: s.level };
    return buildingId && levelId ? { building: buildingId, id: levelId } : undefined;
  };
  const buildingOf = (l: ReturnType<typeof levelHere>) =>
    l && place().variant.buildings[l.building];
  bind("level.duplicate", {
    run: () => {
      const l = levelHere();
      const b = buildingOf(l);
      if (!l || !b) return;
      const id = newId();
      const names = Object.values(b.levels).map((x) => x.name);
      const name = freeName(`${b.levels[l.id]?.name} copy`, names);
      const args = { building: l.building, from: l.id, id, name };
      if (!report(store.dispatch(duplicateLevel, args))) return;
      ui.choose(l.building, id);
      selection.set([{ kind: "level", building: l.building, level: id }]);
    },
    enabled: () => !!levelHere(),
  });
  for (const [id, by] of [
    ["level.raise", 1],
    ["level.lower", -1],
  ] as const)
    bind(id, {
      run: () => {
        const l = levelHere();
        if (l) report(store.dispatch(moveLevel, { ...l, by }));
      },
      enabled: () => {
        const l = levelHere();
        const order = buildingOf(l)?.levelOrder ?? [];
        return !!l && order[order.indexOf(l.id) + by] !== undefined;
      },
    });
  bind("level.visible", {
    run: () => {
      const l = levelHere();
      if (l) ui.toggleLevel(l.building, l.id);
    },
    checked: () => {
      const l = levelHere();
      return !!l && ui.levelShown(l.building, l.id);
    },
    enabled: () => !!levelHere(),
  });
  bind("level.showAll", { run: () => ui.showAllLevels(), enabled: ui.anyHidden });
  for (const which of ["none", "below", "above"] as const)
    bind(`view.underlay.${which}`, {
      run: () => ui.setUnderlay(which),
      checked: () => ui.underlay() === which,
    });

  for (const [kind, label] of NEW_BUILDINGS)
    bind(`building.${kind}`, {
      run: () => {
        const names = Object.values(place().variant.buildings).map((b) => b.name);
        const id = newId();
        if (!report(store.dispatch(addBuilding, { id, name: freeName(label, names), kind })))
          return;
        ui.choose(id);
        selection.set([{ kind: "building", building: id }]);
      },
    });

  bind("building.duplicate", {
    run: () => {
      const s = selection.one();
      const from = s?.kind === "building" ? s.building : place().buildingId;
      const old = from && place().variant.buildings[from];
      if (!old) return;
      const id = newId();
      const names = Object.values(place().variant.buildings).map((b) => b.name);
      const name = freeName(`${old.name} copy`, names);
      if (!report(store.dispatch(duplicateBuilding, { from, id, name }))) return;
      goToSite(session);
      selection.set([{ kind: "building", building: id }]);
    },
    enabled: () => selection.one()?.kind === "building" || !!place().building,
  });

  // Variants.
  const variantNames = () => Object.values(store.current().variants).map((v) => v.name);
  bind("variant.add", {
    run: () => {
      const id = newId();
      const name = freeName(`Variant ${store.current().variantOrder.length + 1}`, variantNames());
      if (report(store.dispatch(addVariant, { id, name }))) store.switchVariant(id);
    },
  });
  bind("variant.duplicate", {
    run: () => {
      const id = newId();
      const from = store.currentVariant();
      const old = store.current().variants[from]?.name ?? "Variant";
      const name = freeName(`${old} copy`, variantNames());
      if (report(store.dispatch(duplicateVariant, { from, id, name }))) store.switchVariant(id);
    },
  });
  bind("variant.all", {
    run: () => void import("../ui/dialogs/variants.tsx").then((m) => m.openVariants(session)),
  });
  bind("variant.next", {
    run: () => {
      const { variantOrder } = store.current();
      const n = variantOrder.indexOf(store.currentVariant());
      const next = variantOrder[(n + 1) % variantOrder.length];
      if (next) store.switchVariant(next);
    },
    enabled: () => store.model().variantOrder.length > 1,
  });
  bind("variant.compare", {
    run: () => {
      const { variantOrder } = store.current();
      const now = variantOrder.indexOf(store.currentVariant());
      const other = variantOrder[(now + 1) % variantOrder.length];
      if (ui.compare() === undefined && prefs.current().layout.viewports !== "side")
        get("view.layout.side").run();
      ui.setCompare(ui.compare() === undefined ? other : undefined);
    },
    checked: () => ui.compare() !== undefined,
    enabled: () => store.model().variantOrder.length > 1,
  });
  bind("variant.rename", {
    run: async () => {
      const { askText } = await import("../ui/dialogs/prompt.tsx");
      const id = store.currentVariant();
      const name = await askText(dialogs, {
        title: "Rename variant",
        label: "Name",
        value: store.current().variants[id]?.name ?? "",
        ok: "Rename",
      });
      if (name) report(store.dispatch(renameVariant, { id, name }));
    },
  });
  bind("variant.delete", {
    run: () => report(store.dispatch(deleteVariant, { id: store.currentVariant() })),
    enabled: () => store.model().variantOrder.length > 1,
  });

  // Esc leaves the active tool, or clears the selection. The other tools come with their phases.
  for (const [tool] of TOOLS) {
    if (!session.tools.has(tool)) continue;
    bind(`tool.${tool}`, {
      run: () => {
        if (tool === "select" && ui.tool() === "select") selection.clear();
        if (tool === "garden" && !place().site) toSitePlan();
        session.tools.set(tool === "walk" && ui.tool() === "walk" ? "select" : tool);
        // There's nothing to paint in a plan.
        if (tool === "paint" && prefs.current().layout.viewports === "single")
          if (ui.activeView()?.kind === "plan") ui.viewRequests.emit({ kind: "view", view: "iso" });
      },
      checked: () => ui.tool() === tool,
      enabled: () =>
        tool === "select" ||
        tool === "garden" ||
        !!place().level ||
        (!!place().site && ON_SITE.includes(tool)),
    });
  }
}

/** Rename a building or level, from the tree or the properties. */
export function renameItem(
  session: Session,
  item: { building?: string; level?: string; kind?: string; id?: string },
  name: string,
): void {
  const text = name.trim();
  if (!text) return;
  const { store, ui } = session;
  const { building, level, id } = item;
  if (item.kind === "feature" && id) {
    const r = store.dispatch(updateFeature, { id, change: { name: text }, label: "Rename" });
    if (!r.ok) ui.notify(r.error, "error");
    return;
  }
  if (!building) return;
  if (item.kind === "room" && level && id) {
    const r = store.dispatch(updateRoom, { building, level, id, name: text });
    if (!r.ok) ui.notify(r.error, "error");
    return;
  }
  if (item.kind === "item" && level && id) {
    const r = store.dispatch(updateItem, { building, level, id, change: { name: text } });
    if (!r.ok) ui.notify(r.error, "error");
    return;
  }
  if (item.kind === "platform" && id) {
    const r = store.dispatch(updatePlatform, {
      building,
      id,
      change: { name: text },
      label: "Rename",
    });
    if (!r.ok) ui.notify(r.error, "error");
    return;
  }
  if (item.kind === "roof" && id) {
    const r = store.dispatch(updateRoof, {
      building,
      id,
      change: { name: text },
      label: "Rename roof",
    });
    if (!r.ok) ui.notify(r.error, "error");
    return;
  }
  const r = item.level
    ? store.dispatch(updateLevel, { building, id: item.level, name: text })
    : store.dispatch(updateBuilding, { id: building, name: text });
  if (!r.ok) ui.notify(r.error, "error");
}
