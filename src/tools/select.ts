/**
 * The select tool: click to select, Shift- or Ctrl-click to add, and drag a wall sideways to move
 * it [WALL-04]. The clear space on both sides shows while it moves. Doors and windows slide along
 * their walls; the one that's selected has handles to resize and flip it [OPEN-01, OPEN-02].
 */

import { createSignal } from "solid-js";
import { type SelItem, selKey } from "../app/selection.ts";
import type { Session } from "../app/session.ts";
import { underlayLevel } from "../app/underlay.ts";
import { updateItem } from "../commands/items.ts";
import { moveWall } from "../commands/moveWall.ts";
import { updateChimney } from "../commands/roofParts.ts";
import { setDim } from "../commands/setDim.ts";
import { updateStair } from "../commands/stairs.ts";
import { type At, against, wallEnds } from "../commands/walls.ts";
import {
  isRun,
  onRun,
  type PlacedUnit,
  placedUnits,
  roomUnder,
  unitAt,
} from "../derive/cabinetRuns.ts";
import { levelGraph, wallFaces } from "../derive/levelGraph.ts";
import { acrossRoom } from "../derive/roomSides.ts";
import { resolveStair } from "../derive/stairs.ts";
import { kitchenTriangle } from "../derive/triangle.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { CabinetRun, Item, Level, Wall, WallId } from "../model/types.ts";
import { labelAt, type PlanItem } from "../plan/pick.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
import { onTracing } from "../plan/tracing.ts";
import { dividerHandles, dragDivider, resizeRun } from "./cabinet.ts";
import { moveDim, moveLabel, moveManual, moveNote, moveTracing } from "./dimDrag.ts";
import { clearSpace } from "./fixture.ts";
import { itemHandles, moveItem, resizeItem } from "./furniture.ts";
import { gapShapes } from "./opening.ts";
import {
  deepenBay,
  FLIPS,
  flip,
  handleAt,
  type Moving,
  openingHandles,
  resizeOpening,
  slideOpening,
} from "./openingDrag.ts";
import { movePlatform, platformHandles, resizePlatform } from "./platform.ts";
import { moveChimney, moveDormer } from "./roofParts.ts";
import {
  feet,
  headroomHere,
  here,
  lengthLabel,
  roofsHere,
  run,
  segment,
  stairsHere,
  visibleDims,
} from "./shared.ts";
import { siteSelect } from "./siteSelect.ts";
import { buildingHere, moveStair, turnStair } from "./stairs.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

interface WallDrag {
  at: At;
  id: WallId;
  /** The level when the drag began, which every preview starts from. */
  base: Level;
  from: P2;
  /** The wall's left, which counts as forward. */
  n: P2;
  alone: boolean;
  by: number;
  /** Where the wall it lines up with is nearest. */
  guide?: P2;
}

/** The free space on each side of a wall, measured square to it. */
export function clearances(level: Level, id: WallId, near: P2): Shape[] {
  const graph = levelGraph(level);
  const out: Shape[] = [];
  let nearest: (typeof graph.segments)[number] | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const s of graph.segments) {
    if (s.wall !== id) continue;
    const { along, length } = against(near, s.from, s.to);
    const d = Math.max(0, -along, along - length);
    if (d < least) {
      least = d;
      nearest = s;
    }
  }
  if (!nearest) return out;
  const { from, to, leftFace, rightFace, leftRoom, rightRoom } = nearest;
  const { along, length, u } = against(near, from, to);
  const t = Math.min(length * 0.95, Math.max(length * 0.05, along));
  for (const [face, room, k] of [
    [leftFace, leftRoom, 1],
    [rightFace, rightRoom, -1],
  ] as const) {
    const area = graph.rooms[room];
    if (!area) continue;
    const n: P2 = [-u[1] * k, u[0] * k];
    const off = (face[0][0] - from[0]) * n[0] + (face[0][1] - from[1]) * n[1];
    const start: P2 = [from[0] + u[0] * t + n[0] * off, from[1] + u[1] * t + n[1] * off];
    const end = acrossRoom(area, start, n);
    if (end)
      out.push({ kind: "path", d: segment(start, end), style: "measure" }, lengthLabel(start, end));
  }
  return out;
}

/** The back of cabinets stays where it is: it has no handle. */
const handlesOf = (i: Item) => {
  const all = itemHandles(i);
  if (!isRun(i)) return all;
  return [...all.toSpliced(2, 1), ...dividerHandles(i)];
};

const unitShape = (r: CabinetRun, { unit, x }: PlacedUnit): Shape[] => {
  const to = x + unit.width;
  const ops = polygonOps([
    onRun(r, x, 0),
    onRun(r, to, 0),
    onRun(r, to, r.depth),
    onRun(r, x, r.depth),
  ]);
  return [{ kind: "path", d: pathData(ops), style: "outline" }];
};

export function selectTool(session: Session): Tool {
  const { selection, store } = session;
  let drag: WallDrag | undefined;
  const [dragging, setDragging] = createSignal(false, { ownedWrite: true });
  let pressed: { item?: PlanItem; p: P2; handle: number } | undefined;
  /** A door, window, dimension or label on the move. */
  let sliding: Moving | undefined;

  /** The only thing selected, if it's a door or window on this level. */
  const chosen = () => {
    const h = here(session);
    const s = selection.one();
    const o =
      s?.kind === "opening" && s.level === h?.at.level && s.building === h.at.building
        ? h.level.openings[s.id]
        : undefined;
    return h && s?.kind === "opening" && o ? { ...h, id: s.id, o } : undefined;
  };
  /** Between sink, range and refrigerator, while their kitchen or a cabinet in it is selected. */
  const triangleShapes = (): Shape[] => {
    const h = here(session);
    const s = selection.one();
    if (!h || !s || !("level" in s) || s.level !== h.at.level || s.building !== h.at.building)
      return [];
    const i = s.kind === "item" ? h.level.items[s.id] : undefined;
    const id =
      s.kind === "room"
        ? s.id
        : isRun(i)
          ? roomUnder(h.level, onRun(i, i.width / 2, i.depth / 2))?.id
          : undefined;
    if (!id) return [];
    return kitchenTriangle(h.level, id).legs.flatMap(({ a, b }): Shape[] => [
      { kind: "path", d: segment(a, b), style: "measure" },
      lengthLabel(a, b),
    ]);
  };
  /** The only thing selected, if it's a size rectangle on this level. */
  const chosenItem = () => {
    const h = here(session);
    const s = selection.one();
    if (!h || s?.kind !== "item" || s.level !== h.at.level || s.building !== h.at.building)
      return undefined;
    const i = h.level.items[s.id];
    return i && { ...h, id: s.id, i };
  };
  /** The only thing selected, if it's a stair of this building. */
  const chosenStair = () => {
    const s = selection.one();
    const at = here(session)?.at;
    return s?.kind === "stair" && s.building === at?.building ? s : undefined;
  };
  /** The only thing selected, if it's a dimension that shows. */
  const chosenDim = () => {
    const h = here(session);
    const s = selection.one();
    if (!h || s?.kind !== "dim" || s.level !== h.at.level || s.building !== h.at.building)
      return undefined;
    const dim = visibleDims(session, h.level).find((d) => d.key === s.id);
    return dim && { at: h.at, dim };
  };
  /** The only thing selected, if it's a porch, deck or balcony of this level. */
  const chosenPlatform = () => {
    const s = selection.one();
    const at = here(session)?.at;
    const b = buildingHere(session);
    return b && s?.kind === "platform" && s.building === at?.building && s.level === at.level
      ? { b, id: s.id }
      : undefined;
  };
  const handles = () => {
    const c = chosen();
    const i = chosenItem();
    const p = chosenPlatform();
    if (p) return platformHandles(p.b, p.id);
    return c ? openingHandles(c.level, c.o) : i ? handlesOf(i.i) : [];
  };

  const preview = (d: WallDrag, by: number) => {
    d.by = by;
    store.preview(moveWall, { ...d.at, id: d.id, by, alone: d.alone });
  };
  const finish = () => {
    setDragging(false);
    drag = undefined;
    sliding = undefined;
    pressed = undefined;
  };
  const site = siteSelect(session);
  const inside: Tool = {
    id: "select",
    prompt: () =>
      dragging()
        ? sliding
          ? "Shift: no snapping. Esc: put it back"
          : "Ctrl: only this wall. Shift: no snapping. Esc: put it back"
        : chosen()
          ? "Drag it along the wall, or a jamb to resize it. X: flip"
          : chosenItem()
            ? isRun(chosenItem()?.i)
              ? "Drag it, an end, or a line between two. Click again to choose one. R: turn"
              : "Drag it, or a side to resize it. R: turn"
            : chosenDim()
              ? "Type a new size, or click it again. Drag it to move it. Delete hides it"
              : chosenStair()
                ? "Drag it to move it. R: turn. X: turn to the other side"
                : selection.one()?.kind === "dormer"
                  ? "Drag it along its slope, or up and down"
                  : selection.one()?.kind === "chimney"
                    ? "Drag it to move it. R: turn"
                    : chosenPlatform()
                      ? "Drag it, or a side to resize it. Steps: point at its edge with the stairs tool"
                      : "",
    highlights: true,
    onDown(p) {
      pressed = { item: p.hit(), p: p.p, handle: handleAt(handles(), p) };
    },
    onDrag(p) {
      const h = here(session);
      if (!drag && !sliding && pressed && h) {
        const { item, handle } = pressed;
        const c = chosen();
        if (c && handle >= 0 && handle < 2)
          sliding = resizeOpening(session, h.at, h.level, c.id, handle ? 1 : -1);
        else if (c?.o.type === "bay" && handles()[handle]?.icon === "size")
          sliding = deepenBay(session, h.at, h.level, c.id);
        else if (chosenItem() && handle >= 0) {
          const i = chosenItem();
          if (i)
            sliding = !isRun(i.i)
              ? resizeItem(session, i.at, i.level, i.id, handle)
              : handle > 2
                ? dragDivider(session, i.at, i.level, i.id, handle - 3)
                : resizeRun(session, i.at, i.level, i.id, handle === 2 ? 3 : handle);
        } else if (chosenPlatform() && handle >= 0) {
          const c = chosenPlatform();
          if (c) sliding = resizePlatform(session, h.at.building, c.b, h.level, c.id, handle);
        } else if (item?.kind === "platform") {
          const b = buildingHere(session);
          const { building } = h.at;
          if (b) sliding = movePlatform(session, building, b, h.level, item.id, pressed.p);
          selection.set([{ ...item, building }]);
        } else if (item?.kind === "item") {
          sliding = moveItem(session, h.at, h.level, item.id, pressed.p);
          selection.set([{ kind: "item", ...h.at, id: item.id }]);
        } else if (item?.kind === "stair") {
          const b = buildingHere(session);
          const { building } = h.at;
          if (b) sliding = moveStair(session, building, b, h.level, item.id, pressed.p);
          selection.set([{ ...item, building }]);
        } else if (item?.kind === "dormer" || item?.kind === "chimney") {
          const b = buildingHere(session);
          const { building } = h.at;
          if (b)
            sliding =
              item.kind === "dormer"
                ? moveDormer(session, building, b, roofsHere(session).roofs, item.id, pressed.p)
                : moveChimney(session, building, b, h.level, item.id, pressed.p);
          selection.set([{ ...item, building }]);
        } else if (item?.kind === "opening") {
          sliding = slideOpening(session, h.at, h.level, item.id, pressed.p);
          selection.set([{ kind: "opening", ...h.at, id: item.id }]);
        } else if (item?.kind === "dim") {
          sliding = moveDim(session, h.at, h.level, item.id, pressed.p);
          selection.set([{ kind: "dim", ...h.at, id: item.id }]);
        } else if (item?.kind === "manual" || item?.kind === "note") {
          const move = item.kind === "note" ? moveNote : moveManual;
          sliding = move(session, h.at, h.level, item.id, pressed.p);
          selection.set([{ kind: item.kind, ...h.at, id: item.id }]);
        } else if (!item && pressed) {
          const t = h.level.tracing;
          const asset = t && store.current().assets[t.asset];
          if (t && asset && !t.locked && !t.hidden && onTracing(pressed.p, t, asset)) {
            sliding = moveTracing(session, h.at, t, pressed.p);
            selection.set([{ kind: "tracing", ...h.at }]);
          }
        } else if (item?.kind === "room") {
          const text = store.current().settings.dimTextSize * p.perPx;
          const label = labelAt(h.level, pressed.p, text, session.ui.dimensionsVisible(), {
            ...stairsHere(session),
            ...roofsHere(session),
            ...headroomHere(session),
          });
          if (label) sliding = moveLabel(session, h.at, label.room, label.off, pressed.p);
        }
        if (sliding) {
          setDragging(true);
          store.beginPreview();
        }
      }
      if (sliding) return sliding.move(p);
      if (!drag && pressed?.item?.kind === "wall" && h) {
        const { id } = pressed.item;
        const wall = h.level.walls[id];
        if (!wall) return;
        const [a, b] = wallEnds(h.level, wall);
        const { u } = against(b, a, b);
        selection.set([{ kind: "wall", ...h.at, id }]);
        drag = {
          at: h.at,
          id,
          base: h.level,
          from: pressed.p,
          n: [-u[1], u[0]],
          alone: false,
          by: 0,
        };
        setDragging(true);
        store.beginPreview();
      }
      if (!drag) return;
      drag.alone = p.ctrl;
      preview(drag, moved(drag, p));
    },
    onUp(p, click) {
      const c = chosen();
      const flips = handles()[pressed?.handle ?? -1]?.icon;
      if (drag || sliding) store.commit();
      else if (click && c && (flips === "hinge" || flips === "swing"))
        flip(session, c.at, c.id, flips);
      else if (click) {
        const [h, hit] = [here(session), p.hit()];
        const t = h?.level.tracing;
        const asset = t && store.current().assets[t.asset];
        const under = t && asset && !t.locked && !t.hidden && onTracing(p.p, t, asset);
        const item =
          h && hit
            ? ({ ...h.at, ...hit } as SelItem)
            : h && under
              ? ({ kind: "tracing", ...h.at } as const)
              : undefined;
        const one = selection.one();
        if (item?.kind === "note" && one?.kind === "note" && one.id === item.id)
          session.ui.setRenaming(selKey(item)); // a second click writes in it
        const again = chosenDim();
        if (again && item?.kind === "dim" && item.id === again.dim.key && !p.shift && !p.ctrl) {
          finish();
          return session.tools.ask([feet(again.dim.value)]);
        }
        if (p.shift || p.ctrl) {
          if (item) selection.toggle(item);
        } else {
          // A second click on cabinets is for one of them.
          const run = item?.kind === "item" ? h?.level.items[item.id] : undefined;
          const twice = one && item && selKey(one) === selKey(item);
          session.ui.setUnit(twice && isRun(run) ? unitAt(run, p.p)?.unit.id : undefined);
          selection.set(item ? [item] : []);
        }
      }
      finish();
    },
    onKey(e) {
      const c = chosen();
      if (c && !dragging() && (e.key === "x" || e.key === "X")) {
        const [first, second] = FLIPS[c.o.type];
        // With Shift, the other way of the two.
        const what = e.key === "X" ? (second ?? first) : first;
        if (what) flip(session, c.at, c.id, what);
        return !!what;
      }
      const s = dragging() ? undefined : chosenStair();
      const key = e.key.toLowerCase();
      if (s && key === "r") {
        turnStair(session, s.building, s.id, e.key === "R" ? -90 : 90);
        return true;
      }
      const chimney = selection.one();
      const b = buildingHere(session);
      if (chimney?.kind === "chimney" && !dragging() && key === "r") {
        const angle = (b?.chimneys[chimney.id]?.angle ?? 0) + (e.key === "R" ? -90 : 90);
        const { building, id } = chimney;
        run(session, updateChimney, { building, id, change: { angle }, label: "Turn chimney" });
        return true;
      }
      const stair = s && b && resolveStair(b, s.id);
      if (s && key === "x" && stair && stair.shape !== "straight") {
        const turn = stair.turn === "left" ? "right" : "left";
        const { building, id } = s;
        run(session, updateStair, { building, id, change: { turn }, label: "Turn stairs" });
        return true;
      }
      const i = chosenItem();
      if (i && !dragging() && (e.key === "r" || e.key === "R")) {
        const change = { angle: i.i.angle + (e.key === "R" ? -90 : 90) };
        run(session, updateItem, {
          ...i.at,
          id: i.id,
          change,
          label: `Turn ${i.i.name.toLowerCase()}`,
        });
        return true;
      }
      if (e.key !== "Escape" || !(drag || sliding)) return false;
      store.cancel();
      finish();
      return true;
    },
    onCancel() {
      if (drag || sliding) store.cancel();
      finish();
    },
    entry: () =>
      drag
        ? [{ label: "Move by", unit: "inches" }]
        : chosenDim()
          ? [{ label: "Size", unit: "feet" }]
          : undefined,
    onEntry([by]) {
      const d = drag ? undefined : chosenDim();
      if (d && by !== undefined) {
        const { fullDims: full } = store.current().settings;
        run(session, setDim, { ...d.at, key: d.dim.key, value: by, full });
      }
      if (drag && by !== undefined) {
        preview(drag, drag.by < 0 ? -by : by);
        store.commit();
      }
      finish();
    },
    shapes() {
      const c = chosen();
      if (dragging() && sliding && !c) return [];
      if (c && (!dragging() || sliding))
        return dragging() ? gapShapes(c.level, c.o) : openingHandles(c.level, c.o);
      const i = chosenItem();
      if (i && !dragging()) {
        const unit = isRun(i.i) ? placedUnits(i.i).find((u) => u.unit.id === session.ui.unit()) : 0;
        const around = unit && isRun(i.i) ? unitShape(i.i, unit) : [];
        const clear = i.i.type === "fixture" ? clearSpace(i.i) : [];
        return [...triangleShapes(), ...clear, ...handlesOf(i.i), ...around];
      }
      const p = dragging() ? undefined : chosenPlatform();
      if (p) return platformHandles(p.b, p.id);
      const triangle = dragging() ? [] : triangleShapes();
      if (triangle.length) return triangle;
      const d = dragging() ? drag : undefined;
      const level = d ? here(session)?.level : undefined;
      if (!d || !level?.walls[d.id]) return [];
      const now: P2 = [d.from[0] + d.n[0] * d.by, d.from[1] + d.n[1] * d.by];
      const out = clearances(level, d.id, now);
      if (d.guide) {
        // Along the line they share, from the other wall to this one.
        const { along, u } = against(now, d.guide, [d.guide[0] + d.n[1], d.guide[1] - d.n[0]]);
        const to: P2 = [d.guide[0] + u[0] * along, d.guide[1] + u[1] * along];
        out.push({ kind: "path", d: segment(d.guide, to), style: "guide" });
      }
      return out;
    },
  };
  /** On the site plan, another set of things can be selected. */
  const now = () => (session.place().site ? site : inside);
  return {
    id: "select",
    highlights: true,
    prompt: () => now().prompt(),
    onDown: (p) => now().onDown?.(p),
    onDrag: (p) => now().onDrag?.(p),
    onUp: (p, click) => now().onUp?.(p, click),
    onKey: (e) => now().onKey?.(e) ?? false,
    onCancel() {
      inside.onCancel?.();
      site.onCancel?.();
    },
    entry: () => now().entry?.(),
    onEntry: (v) => now().onEntry?.(v),
    shapes: () => now().shapes?.() ?? [],
  };

  /** How far the wall goes: in line with another wall's end or face, or on the step. */
  function moved(d: WallDrag, p: ToolPointer): number {
    const by = (p.p[0] - d.from[0]) * d.n[0] + (p.p[1] - d.from[1]) * d.n[1];
    d.guide = undefined;
    if (p.shift) return by;
    const wall = d.base.walls[d.id] as Wall;
    const [a] = wallEnds(d.base, wall);
    let best: number | undefined;
    const consider = (q: P2, face = 0) => {
      const at = (q[0] - a[0]) * d.n[0] + (q[1] - a[1]) * d.n[1] - face;
      if (Math.abs(at) < 0.01 || Math.abs(at - by) > 6 * p.perPx) return;
      if (best !== undefined && Math.abs(at - by) >= Math.abs(best - by) - 1e-6) return;
      best = at;
      d.guide = q;
    };
    for (const x of Object.values(d.base.nodes)) consider([x.x, x.y]);
    // Its faces with the same faces of walls alongside, which can be thicker, or underneath.
    const mine = wallFaces(wall);
    const under = underlayLevel(session.place(), session.ui.underlay());
    for (const s of [d.base, under].flatMap((l) => (l ? levelGraph(l).segments : []))) {
      const { u } = against(s.to, s.from, s.to);
      if (s.wall === d.id || Math.abs(u[0] * d.n[0] + u[1] * d.n[1]) > 0.001) continue;
      const same = u[0] * d.n[1] - u[1] * d.n[0] > 0;
      const [left, right] = same ? [s.leftFace, s.rightFace] : [s.rightFace, s.leftFace];
      consider(left[0], mine.left);
      consider(right[0], -mine.right);
    }
    return best ?? roundTo(by, stepFor(store.current().settings.adjustSnap, p.fine));
  }
}
