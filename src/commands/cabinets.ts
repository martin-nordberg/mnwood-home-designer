/** Changing what's in a run of cabinets [FIX-02, FIX-12]. */

import type { Draft } from "immer";
import { APPLIANCES, LEAST, SINKS } from "../data/cabinets.ts";
import { dropIn, fillGap, refill, resizeUnit, totalWidth } from "../derive/cabinetFill.ts";
import { CORNER_MORE, cornersOf, roomCorners, wallLines } from "../derive/cabinetPlaces.ts";
import { onRun, toRun } from "../derive/cabinetRuns.ts";
import type {
  BuildingId,
  CabinetRun,
  CabinetStyle,
  CabinetUnit,
  CustomShape,
  Design,
  ItemId,
  Level,
  LevelId,
  RoomId,
  UnitId,
} from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";
import { type At, levelIn, plain } from "./walls.ts";

type Of = At & { id: ItemId };
const GONE = { error: "Those cabinets aren't there anymore." };
const FULL = { error: "There's no room for that beside what keeps its width." };

function edit(
  draft: Draft<Design>,
  a: Of,
  ctx: CommandCtx,
  work: (run: CabinetRun) => CabinetUnit[] | undefined | { error: string },
) {
  const run = levelIn(draft, a, ctx)?.items[a.id];
  if (run?.type !== "cabinets") return GONE;
  const next = work(plain(run) as CabinetRun);
  if (!next) return FULL;
  if ("error" in next) return next;
  run.units = next;
  return undefined;
}

export const contentName = (c: CabinetUnit["content"]): string =>
  c.kind === "appliance"
    ? APPLIANCES[c.type].name
    : c.kind === "cabinet"
      ? c.sink
        ? SINKS[c.sink].name
        : "Cabinet"
      : { corner: "Corner", filler: "Filler", gap: "Open space" }[c.kind];

/** Of one in a run, where its shape can say more. */
export const unitName = (u: CabinetUnit): string => {
  const c = u.content.kind === "cabinet" && !u.content.sink ? u.shape?.corner : undefined;
  return c ? (c.susan ? "Lazy Susan" : "Corner cabinet") : contentName(u.content);
};

const wrongShape = (s: CustomShape): string | undefined => {
  if (s.depth !== undefined && (s.depth < 4 || s.depth > 60)) return "Depth: from 4 to 60 inches.";
  if (s.height !== undefined && (s.height < 6 || s.height > 240))
    return "Height: from 6 inches to 20 feet.";
  if (s.top && Math.min(s.top.left, s.top.right, s.top.back) < 4)
    return "The top is lower than 4 inches somewhere.";
  return undefined;
};

/** Without the parts that say nothing. */
function tidyShape(s: CustomShape): CustomShape {
  const { ends, ...rest } = s;
  const some = Object.fromEntries(Object.entries(ends ?? {}).filter(([, e]) => e && e.along > 0));
  const out = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
  return { ...out, ...(Object.keys(some).length ? { ends: some } : {}) } as CustomShape;
}

/** Puts an appliance, a sink or a cabinet in at a place; the others make room. */
export const dropInUnit = defineCommand<
  Of & {
    x: number;
    content: CabinetUnit["content"];
    width: number;
    style?: CabinetStyle;
    shape?: CustomShape;
  }
>({
  id: "cabinet.drop",
  label: (a) => `Add ${contentName(a.content).toLowerCase()}`,
  apply: (draft, a, ctx) =>
    edit(draft, a, ctx, (r) =>
      dropIn(
        r.units,
        a.x,
        {
          id: ctx.newId(),
          width: a.width,
          content: a.content,
          ...(a.style ? { style: a.style } : {}),
          ...(a.shape ? { shape: a.shape } : {}),
        },
        r.kind,
        ctx.newId,
      ),
    ),
});

export const changeUnit = defineCommand<
  Of & {
    unit: UnitId;
    content?: CabinetUnit["content"];
    width?: number;
    pinned?: boolean;
    /** Null goes back to the run's. */
    style?: CabinetStyle | null;
    /** Null makes it a plain box again. */
    shape?: CustomShape | null;
    label?: string;
  }
>({
  id: "cabinet.unit",
  label: (a) => a.label ?? "Change cabinet",
  apply: (draft, a, ctx) =>
    edit(draft, a, ctx, (r) => {
      const at = r.units.findIndex((u) => u.id === a.unit);
      const old = r.units[at];
      if (!old) return GONE;
      const u: CabinetUnit = { ...old };
      if (a.content) u.content = a.content;
      if (a.style) u.style = a.style;
      if (a.style === null) delete u.style;
      if (a.shape === null) delete u.shape;
      if (a.shape) {
        const wrong = wrongShape(a.shape);
        if (wrong) return { error: wrong };
        u.shape = tidyShape(a.shape);
        u.pinned = true;
      }
      if (a.pinned === true || (a.content && a.content.kind === "appliance")) u.pinned = true;
      if (a.pinned === false) delete u.pinned;
      const units = r.units.with(at, u);
      if (a.width === undefined || Math.abs(a.width - u.width) < 0.001) return units;
      return resizeUnit(units, u.id, a.width, r.kind, ctx.newId);
    }),
});

/** In two halves, which then keep their widths. */
export const divideUnit = defineCommand<Of & { unit: UnitId }>({
  id: "cabinet.divide",
  label: () => "Divide cabinet",
  apply: (draft, a, ctx) =>
    edit(draft, a, ctx, (r) => {
      const at = r.units.findIndex((u) => u.id === a.unit);
      const u = r.units[at];
      if (!u) return GONE;
      if (u.width < LEAST * 2 - 0.01) return { error: "It's too narrow to divide." };
      const left = Math.round(u.width / 2);
      return r.units.toSpliced(
        at,
        1,
        { ...u, width: left, pinned: true },
        { ...u, id: ctx.newId(), width: u.width - left, pinned: true },
      );
    }),
});

/** Takes one out: the cabinets beside it fill the place. */
export const removeUnit = defineCommand<Of & { unit: UnitId }>({
  id: "cabinet.remove",
  label: () => "Remove from the run",
  apply: (draft, a, ctx) =>
    edit(draft, a, ctx, (r) => {
      const at = r.units.findIndex((u) => u.id === a.unit);
      if (at < 0) return GONE;
      if (r.units.length === 1)
        return { error: "It's the only one. Delete the whole run instead." };
      const rest = r.units.toSpliced(at, 1);
      const beside = [rest[at], rest[at - 1]].find((u) => u && !u.pinned);
      // Fixed ones on both sides: something has to fill the place.
      if (!beside)
        return rest.toSpliced(at, 0, ...fillGap(r.units[at]?.width ?? 0, [], r.kind, ctx.newId));
      const total = totalWidth(r.units);
      return refill(rest, total, r.kind, ctx.newId, beside === rest[at] ? "right" : "left");
    }),
});

/** Moves the line between one unit and the next. */
export const moveDivider = defineCommand<Of & { unit: UnitId; by: number }>({
  id: "cabinet.divider",
  label: () => "Resize cabinets",
  apply: (draft, a, ctx) =>
    edit(draft, a, ctx, (r) => {
      const at = r.units.findIndex((u) => u.id === a.unit);
      const [u, next] = [r.units[at], r.units[at + 1]];
      if (!u || !next) return GONE;
      const by = Math.min(next.width - 1, Math.max(1 - u.width, a.by));
      return r.units
        .with(at, { ...u, width: u.width + by, pinned: true })
        .with(at + 1, { ...next, width: next.width - by, pinned: true });
    }),
});

/** Changes places with the one beside it. */
export const swapUnit = defineCommand<Of & { unit: UnitId; by: -1 | 1 }>({
  id: "cabinet.swap",
  label: () => "Move along the run",
  apply: (draft, a, ctx) =>
    edit(draft, a, ctx, (r) => {
      const at = r.units.findIndex((u) => u.id === a.unit);
      const [u, other] = [r.units[at], r.units[at + a.by]];
      if (!u || !other || other.content.kind === "corner")
        return { error: "It's at the end already." };
      return r.units.with(at, other).with(at + a.by, u);
    }),
});

/** Fills everything again that doesn't keep its width. */
export const fillAgain = defineCommand<Of>({
  id: "cabinet.fill",
  label: () => "Fill the run again",
  apply: (draft, a, ctx) =>
    edit(draft, a, ctx, (r) => {
      const keeps = (u: CabinetUnit) => u.content.kind !== "cabinet" || !!u.content.sink;
      const free = r.units.map((u): CabinetUnit => {
        const { pinned: _, ...rest } = u;
        return keeps(u) && u.content.kind !== "filler" ? { ...rest, pinned: true as const } : rest;
      });
      const total = totalWidth(free);
      // Every gap changes, so every gap is filled.
      const out: CabinetUnit[] = [];
      let gap: CabinetUnit[] = [];
      const close = () => {
        out.push(...fillGap(totalWidth(gap), gap, r.kind, ctx.newId));
        gap = [];
      };
      for (const u of free) {
        if (u.pinned) {
          close();
          out.push(u);
        } else gap.push(u);
      }
      close();
      return Math.abs(totalWidth(out) - total) < 0.1 ? out : undefined;
    }),
});

/** The style of the home, of a room or of a run. Without one it's as what's around it [FIX-02]. */
export const setCabinetStyle = defineCommand<{
  building: BuildingId;
  room?: { level: LevelId; id: RoomId };
  run?: { level: LevelId; id: ItemId };
  style?: CabinetStyle;
}>({
  id: "cabinet.style",
  label: () => "Change cabinet style",
  apply(draft, { building, room, run, style }, ctx) {
    const b = activeVariant(draft, ctx).buildings[building];
    const item = run && b?.levels[run.level]?.items[run.id];
    const on = run
      ? item?.type === "cabinets"
        ? item
        : undefined
      : room
        ? b?.levels[room.level]?.rooms[room.id]
        : b;
    if (!on) return { error: "That isn't there anymore." };
    const key = run ? "style" : "cabinets";
    const to = on as { style?: CabinetStyle; cabinets?: CabinetStyle };
    if (style) to[key] = { ...style };
    else delete to[key];
    return undefined;
  },
});

/**
 * A cabinet around the corner, with its front between the two walls or along both [FIX-13]. The
 * run on the other wall makes room for it.
 */
export const cornerCabinet = defineCommand<Of & { side: "left" | "right"; susan?: boolean }>({
  id: "cabinet.corner",
  label: ({ susan }) => (susan ? "Add lazy Susan" : "Add corner cabinet"),
  apply(draft, { id, side, susan, ...a }, ctx) {
    const level = levelIn(draft, a, ctx);
    const r = level?.items[id];
    if (!level || r?.type !== "cabinets") return GONE;
    const run = plain(r) as CabinetRun;
    if (!cornersOf(roomCorners(wallLines(plain(level) as Level)), run)[side])
      return { error: "That end isn't in a corner of the room." };
    const [x, last] = side === "left" ? [0, 0] : [run.width, run.units.length - 1];
    const old = run.units[last];
    if (old?.shape?.corner?.side === side) {
      const { susan: _, ...corner } = old.shape.corner;
      const shape = { ...old.shape, corner: { ...corner, ...(susan ? { susan: true } : {}) } };
      r.units = run.units.with(last, { ...old, shape } as CabinetUnit);
      return undefined;
    }
    const leg = run.depth + CORNER_MORE;
    const end = onRun(run, x, 0);
    /** How far in front of this one another begins on the other wall, if that's in the way. */
    const inWay = (c: CabinetRun) =>
      [0, c.width].flatMap((e) => {
        const p = toRun(run, onRun(c, e, c.depth));
        return Math.abs(p[0] - x) < 2 && p[1] < 3 && p[1] > -CORNER_MORE + 0.01 ? [-p[1]] : [];
      })[0];
    const beside = Object.entries(level.items).find(([other, o]) => {
      if (other === id || o.type !== "cabinets" || o.z >= run.z + run.height) return false;
      if (o.z + o.height <= run.z) return false;
      return inWay(plain(o) as CabinetRun) !== undefined;
    });
    const near = beside?.[1];
    if (near?.type === "cabinets") {
      const c = plain(near) as CabinetRun;
      const by = CORNER_MORE - (inWay(c) ?? 0);
      const [p] = toRun(c, end);
      const atLeft = Math.abs(p) < Math.abs(p - c.width);
      if (c.width - by < LEAST) return FULL;
      const [cx, cy] = onRun(c, (c.width + (atLeft ? by : -by)) / 2, c.depth / 2);
      const units = refill(c.units, c.width - by, c.kind, ctx.newId, atLeft ? "left" : "right");
      if (!units) return FULL;
      Object.assign(near, { x: cx, y: cy, width: c.width - by, units });
    }
    const rest = run.units.filter((u, i) => !(u.content.kind === "corner" && i === last));
    const others = refill(rest, run.width - leg, run.kind, ctx.newId, side);
    if (!others) return FULL;
    const unit: CabinetUnit = {
      id: ctx.newId(),
      width: leg,
      pinned: true,
      content: { kind: "cabinet", front: { fill: "door" } },
      shape: { corner: { side, leg, ...(susan ? { susan: true as const } : {}) } },
    };
    r.units = side === "left" ? [unit, ...others] : [...others, unit];
    return undefined;
  },
});
