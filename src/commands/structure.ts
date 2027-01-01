/** The design's own settings, its site, buildings and levels [SITE-01, LEVEL-01, LEVEL-03]. */

import { current, type Draft, original } from "immer";
import { groundOf } from "../derive/ground.ts";
import { boxOf, hasWalls, siteBox, siteOutlines } from "../derive/site.ts";
import { stairPlan, stepsUp } from "../derive/stairs.ts";
import { wantHint } from "../hints/hint.ts";
import { newBuilding } from "../model/factory.ts";
import type {
  Building,
  BuildingId,
  BuildingKind,
  Design,
  DesignSettings,
  HintSettings,
  LevelId,
  Site,
  Variant,
} from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";
import { removeRoof } from "./roofs.ts";
import { removeStairs } from "./stairs.ts";
import { plain } from "./walls.ts";

const GONE = { error: "That building or level isn't there anymore." };

const building = (draft: Draft<Design>, id: BuildingId, ctx: CommandCtx) =>
  activeVariant(draft, ctx).buildings[id] as Draft<Building> | undefined;

export const setMeta = defineCommand<{ title?: string; notes?: string }>({
  id: "design.meta",
  label: (a) => (a.title === undefined ? "Edit notes" : "Rename design"),
  apply(draft, a) {
    Object.assign(draft.meta, a);
  },
});

export const setSettings = defineCommand<Partial<DesignSettings>>({
  id: "design.settings",
  label: () => "Change settings",
  apply(draft, a) {
    Object.assign(draft.settings, a);
  },
});

/** Which hints are wanted. One that's dismissed stays away until all of them are brought back. */
export const changeHints = defineCommand<{
  off?: boolean;
  kind?: { id: string; off: boolean };
  dismiss?: string;
  restore?: boolean;
}>({
  id: "design.hints",
  label: (a) =>
    a.dismiss ? "Dismiss hint" : a.restore ? "Bring back hints" : "Change which hints show",
  apply({ settings }, { off, kind, dismiss, restore }) {
    const before = (settings.hints ? plain(settings.hints) : {}) as HintSettings;
    const hints = kind ? wantHint(before, kind.id, !kind.off) : before;
    const gone = new Set(restore ? [] : hints.dismissed);
    if (dismiss) gone.add(dismiss);
    const next = {
      ...((off ?? hints.off) ? { off: true as const } : {}),
      ...(hints.kindsOff ? { kindsOff: hints.kindsOff } : {}),
      ...(hints.kindsOn ? { kindsOn: hints.kindsOn } : {}),
      ...(gone.size ? { dismissed: [...gone] } : {}),
    };
    if (Object.keys(next).length) settings.hints = next;
    else delete settings.hints;
  },
});

export const setSite = defineCommand<Partial<Site>>({
  id: "site.set",
  label: () => "Change site",
  apply(draft, a, ctx) {
    Object.assign(activeVariant(draft, ctx).site, a);
  },
});

/** Moves or turns a building on the site [SITE-03]. */
export const placeBuilding = defineCommand<{
  id: BuildingId;
  place: Partial<Building["place"]>;
  label?: string;
}>({
  id: "building.place",
  label: (a) => a.label ?? "Move building",
  apply(draft, { id, place }, ctx) {
    const b = building(draft, id, ctx);
    if (!b) return GONE;
    Object.assign(b.place, place);
  },
});

/** How far the first floor is above the ground before it, and the ground along each side [SITE-08]. */
export const setGround = defineCommand<{
  id: BuildingId;
  above?: number;
  ground?: NonNullable<Building["ground"]>;
}>({
  id: "building.ground",
  label: (a) => (a.ground ? "Change the ground" : "Raise the first floor"),
  apply(draft, { id, above, ground }, ctx) {
    const v = activeVariant(draft, ctx);
    const b = v.buildings[id];
    if (!b) return GONE;
    // From here on the ground stays, whatever the first building does.
    v.site.ground ??= groundOf(original(v) as Variant);
    if (ground) b.ground = { ...ground };
    if (above === undefined) return;
    const by = v.site.ground + above - b.place.floorZ;
    b.place.floorZ += by;
    // Outdoor steps still come down to the ground.
    for (const [id, s] of Object.entries(b.stairs)) {
      if (s.drop === undefined) continue;
      const top = stairPlan(original(b) as Building, id)?.top ?? 0;
      const before = stepsUp(s.drop + top);
      s.drop = Math.max(4, s.drop + by);
      // Their top stays at the door, and they start farther out.
      const a = (s.angle * Math.PI) / 180;
      const more = (stepsUp(s.drop + top) - before) * s.tread;
      s.x -= Math.cos(a) * more;
      s.y -= Math.sin(a) * more;
    }
  },
});

/** A full copy, 10 ft to the right of everything. */
export const duplicateBuilding = defineCommand<{ from: BuildingId; id: BuildingId; name: string }>({
  id: "building.duplicate",
  label: (a) => `Add ${a.name}`,
  apply(draft, { from, id, name }, ctx) {
    const v = activeVariant(draft, ctx);
    const b = v.buildings[from];
    if (!b) return GONE;
    const copy = structuredClone(current(b)) as Building;
    const own = boxOf(siteOutlines(copy).flat());
    const all = siteBox(original(v) as Variant);
    if (own && all) copy.place.x += all[2] + 120 - own[0];
    v.buildings[id] = { ...copy, name };
    v.buildingOrder.push(id);
  },
});

export const addBuilding = defineCommand<{ id: BuildingId; name: string; kind: BuildingKind }>({
  id: "building.add",
  label: (a) => `Add ${a.name}`,
  apply(draft, { id, name, kind }, ctx) {
    const v = activeVariant(draft, ctx);
    const b = newBuilding(name, kind, ctx.newId);
    // Beside what's there, at the same height.
    const was = original(v) as Variant;
    const first = was.buildings[was.buildingOrder[0] as BuildingId];
    const box = first && hasWalls(first) ? siteBox(was) : undefined;
    if (box && first)
      b.place = { x: box[2] + 240, y: box[1], angle: 0, floorZ: first.place.floorZ };
    v.buildings[id] = b;
    v.buildingOrder.push(id);
  },
});

export const updateBuilding = defineCommand<{
  id: BuildingId;
  name?: string;
  kind?: BuildingKind;
}>({
  id: "building.update",
  label: (a) => (a.name === undefined ? "Change building" : "Rename building"),
  apply(draft, { id, ...rest }, ctx) {
    const b = building(draft, id, ctx);
    if (!b) return GONE;
    Object.assign(b, rest);
  },
});

export const deleteBuilding = defineCommand<{ id: BuildingId }>({
  id: "building.delete",
  label: () => "Delete building",
  apply(draft, { id }, ctx) {
    const v = activeVariant(draft, ctx);
    if (!v.buildings[id]) return GONE;
    delete v.buildings[id];
    v.buildingOrder = v.buildingOrder.filter((x) => x !== id);
  },
});

export const updateLevel = defineCommand<{
  building: BuildingId;
  id: LevelId;
  name?: string;
  ceiling?: number;
  floorThickness?: number;
  /** Within the roof of the level below, or a full story. */
  attic?: boolean;
}>({
  id: "level.update",
  label: (a) =>
    a.name !== undefined
      ? "Rename level"
      : a.attic === undefined
        ? "Change level heights"
        : "Change level",
  apply(draft, { building: b, id, attic, ...rest }, ctx) {
    const own = building(draft, b, ctx);
    const level = own?.levels[id];
    if (!own || !level) return GONE;
    if (attic && (own.levelOrder.at(-1) !== id || own.levelOrder.length < 2))
      return { error: "Only the top level can be an attic." };
    if (attic) level.attic = true;
    else if (attic === false) delete level.attic;
    Object.assign(level, rest);
  },
});

export const deleteLevel = defineCommand<{ building: BuildingId; id: LevelId }>({
  id: "level.delete",
  label: () => "Delete level",
  apply(draft, a, ctx) {
    const b = building(draft, a.building, ctx);
    if (!b?.levels[a.id]) return GONE;
    if (b.levelOrder.length === 1) return { error: "A building needs at least one level." };
    const at = b.levelOrder.indexOf(a.id);
    // Stairs that start here, and those that would lead nowhere.
    const top = b.levelOrder.at(-1) === a.id ? b.levelOrder[at - 1] : undefined;
    const gone = Object.entries(b.stairs).flatMap(([id, s]) =>
      s.from === a.id || (s.from === top && s.drop === undefined) ? [id] : [],
    );
    removeStairs(b as Building, gone);
    for (const [id, r] of Object.entries(b.roofs))
      if (r.level === a.id) removeRoof(b as Building, id);
    for (const [id, c] of Object.entries(b.chimneys)) if (c.from === a.id) delete b.chimneys[id];
    for (const [id, p] of Object.entries(b.platforms)) if (p.level === a.id) delete b.platforms[id];
    delete b.levels[a.id];
    b.levelOrder = b.levelOrder.filter((x) => x !== a.id);
    // The next level up becomes the first floor, or the one below if there is none.
    if (b.firstFloor === a.id)
      b.firstFloor = b.levelOrder[Math.min(at, b.levelOrder.length - 1)] as LevelId;
  },
});
