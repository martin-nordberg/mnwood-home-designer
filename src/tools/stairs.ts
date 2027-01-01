/**
 * Stairs: click where they start, or drag the way they climb [STAIR-01]. Over or under another
 * level's stair they take its place, one on top of the other [STAIR-06].
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { addStair, updateStair } from "../commands/stairs.ts";
import { isWindow } from "../data/openings.ts";
import { STAIR_WIDTH, STEP_TREAD } from "../data/stairs.ts";
import { groundBy } from "../derive/ground.ts";
import { againstFaces, facesOf } from "../derive/items.ts";
import { onWall, openingAxes, toWall, wallAxes } from "../derive/openings.ts";
import { openSide, type PlatformPlan, platformsOn } from "../derive/platforms.ts";
import {
  inStair,
  resolveStair,
  type StairPlan,
  stairBox,
  stairPlan,
  stepsUp,
} from "../derive/stairs.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { newId } from "../model/ids.ts";
import { floorHeights } from "../model/levels.ts";
import type { Building, Level, Stair, StairId, Variant } from "../model/types.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
import { hostAt } from "./opening.ts";
import type { Moving } from "./openingDrag.ts";
import { here, run } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

const GHOST = "ghost";
const reachOf = (p: ToolPointer) => (p.type === "pen" ? 12 : 9) * p.perPx;

/** The building being edited, as the store has it now. */
export function buildingHere(session: Session): Building | undefined {
  const { store } = session;
  const { buildingId } = session.place();
  return store.current().variants[store.currentVariant()]?.buildings[buildingId as string];
}

const planOf = (b: Building, stair: Stair, id = GHOST) =>
  stairPlan({ ...b, stairs: { ...b.stairs, [id]: stair } }, id) as StairPlan;

/** Moves it so that its sides go against the walls near them. */
function settled(b: Building, level: Level, stair: Stair, reach: number, id?: StairId): Stair {
  const box = stairBox(planOf(b, stair, id));
  const to = againstFaces(facesOf(level), box, reach);
  return { ...stair, x: stair.x + to.x - box.x, y: stair.y + to.y - box.y };
}

interface Ghost {
  stair: Stair;
  over?: StairId;
}

export function stairTool(session: Session): Tool {
  const [ghost, setGhost] = createSignal<Ghost | undefined>(undefined, { ownedWrite: true });
  let now: Ghost | undefined;
  let from: P2 | undefined;
  let turns = 0;
  let last: ToolPointer | undefined;
  const show = (g: Ghost | undefined) => {
    now = g;
    setGhost(() => g);
  };
  const { ui, store } = session;

  const look = (p: ToolPointer, angle = 90 + turns * 90, start = p.p) => {
    last = p;
    const h = here(session);
    const b = buildingHere(session);
    if (!h || !b) return;
    const { stair: chosen, turn } = ui.drawing();
    const shape = chosen === "outdoor" ? "straight" : chosen;
    const drop =
      chosen === "outdoor"
        ? usualDrop(session.place().variant, b, h.at.level, h.level, p.p)
        : undefined;
    const plain: Stair = {
      from: h.at.level,
      shape,
      turn,
      x: start[0],
      y: start[1],
      angle: ((angle % 360) + 360) % 360,
      width: STAIR_WIDTH,
      tread: STEP_TREAD,
      sides: { left: "auto", right: "auto" },
      ...(drop === undefined ? {} : { drop }),
    };
    if (drop !== undefined && !from) return show({ stair: toDoor(b, h.level, plain, p) });
    if (p.shift) return show({ stair: plain });
    const same = from ? undefined : stacked(b, h.at.level, p.p);
    if (same) {
      const { place, under, over } = same;
      return show({
        stair: { ...plain, ...place, ...(under === undefined ? {} : { under }) },
        ...(over === undefined ? {} : { over }),
      });
    }
    const step = store.current().settings.adjustSnap;
    const round = { ...plain, x: roundTo(plain.x, step), y: roundTo(plain.y, step) };
    show({ stair: settled(b, h.level, round, Math.max(12, reachOf(p))) });
  };
  const put = () => {
    const b = session.place().buildingId;
    if (!b || !now) return;
    const id = newId();
    if (run(session, addStair, { building: b, id, ...now }))
      session.selection.set([{ kind: "stair", building: b, level: now.stair.from, id }]);
  };
  /** The way it was dragged, to a quarter turn. */
  const way = (a: P2, p: ToolPointer) => {
    const d = (Math.atan2(p.p[1] - a[1], p.p[0] - a[0]) * 180) / Math.PI;
    return roundTo(d, p.shift ? 15 : 90);
  };
  return {
    id: "stairs",
    prompt: () =>
      ghost()?.stair.under !== undefined || ghost()?.over !== undefined
        ? "Click to put it in line with the other level's stairs. Shift: anywhere"
        : ghost()?.stair.drop !== undefined
          ? "Point at a door from outside, and click. Or drag the way they go up"
          : "Click where they start, or drag the way they go up. R: turn. X: other side",
    onHover: (p) => look(p),
    onDown(p) {
      look(p);
      from = p.p;
    },
    onDrag(p) {
      if (from) look(p, way(from, p), from);
    },
    onUp(p, click) {
      if (!click && from) look(p, way(from, p), from);
      from = undefined;
      put();
      show(undefined);
    },
    onKey(e) {
      const k = e.key.toLowerCase();
      if (k === "x") ui.setDrawing({ turn: ui.drawing().turn === "left" ? "right" : "left" });
      else if (k === "r") turns += e.key === "R" ? -1 : 1;
      else return false;
      // Signals lag behind by a microtask.
      if (last && !from) queueMicrotask(() => last && look(last));
      return true;
    },
    onCancel() {
      from = undefined;
      show(undefined);
    },
    shapes(): Shape[] {
      const g = ghost();
      const b = buildingHere(session);
      if (!g || !b) return [];
      const plan = planOf(b, g.stair);
      const [a, z] = [plan.path[0] as P2, plan.path[1] as P2];
      return [
        {
          kind: "path",
          d: pathData(plan.treads.flatMap((t) => polygonOps(t.corners))),
          style: "ghost",
        },
        { kind: "label", at: [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], text: `${plan.steps} steps` },
      ];
    },
  };
}

/** The place of a stair of the level above or below, if the pointer is on it. */
function stacked(b: Building, level: string, p: P2) {
  for (const id of Object.keys(b.stairs)) {
    const plan = stairPlan(b, id);
    if (!plan || plan.stair.drop !== undefined || !inStair(p, plan.outline)) continue;
    const { x, y, angle, width, tread, shape, turn, split } = plan.stair;
    const place = { x, y, angle, width, tread, shape, turn, ...(split ? { split } : {}) };
    if (b.levelOrder.indexOf(plan.from) === b.levelOrder.indexOf(level) + 1)
      return { place, under: id };
    if (plan.to === level) return { place, over: id };
  }
  return undefined;
}

/** From the floor to the ground, or past the structure under it if that's nearer. */
function usualDrop(v: Variant, b: Building, id: string, level: Level, p: P2): number {
  const floor = floorHeights(b).get(id) ?? 0;
  // Until the ground has been looked at, the first floor is a little above it.
  if (v.site.ground === undefined) return Math.max(level.floorThickness, b.place.floorZ + floor, 6);
  return Math.max(6, Math.round((floor - groundBy(v, b, p)) * 4) / 4);
}

/** Outdoor steps go up to the outside of the nearest wall, in the middle of a door if it's near. */
function toDoor(b: Building, level: Level, plain: Stair, p: ToolPointer): Stair {
  const near = p.shift ? undefined : toEdge(b, plain, p.p);
  if (near) return near;
  const id = p.shift ? undefined : hostAt(level, p.p, 60);
  const wall = id === undefined ? undefined : level.walls[id];
  const w = wall && wallAxes(level, wall);
  if (!w || id === undefined) return plain;
  const [along, left] = toWall(w, p.p);
  const side = left > (w.left + w.right) / 2 ? 1 : -1;
  const door = Object.values(level.openings).find(
    (o) => o.host.wall === id && !isWindow(o.type) && Math.abs(o.at - along) < o.width / 2 + 18,
  );
  const width = door ? Math.max(plain.width, door.width + 12) : plain.width;
  // Up against the wall's face, climbing toward it.
  const angle = (Math.atan2(-w.u[0] * side, w.u[1] * side) * 180) / Math.PI;
  const run = planOf(b, { ...plain, width }).treads.length * plain.tread;
  const [x, y] = onWall(w, door ? door.at : along, (side > 0 ? w.left : w.right) + run * side);
  return { ...plain, width, x, y, angle: (Math.round(angle * 1000) / 1000 + 360) % 360 };
}

/** To the open edge of a porch or a deck, in front of the door if that's near. */
function toEdge(b: Building, plain: Stair, p: P2): Stair | undefined {
  let best:
    | { side: NonNullable<ReturnType<typeof openSide>>; z: number; plan: PlatformPlan }
    | undefined;
  for (const plan of platformsOn(b, plain.from)) {
    const side = openSide(plan, p, 60);
    if (side) best = { side, z: plan.platform.z, plan };
  }
  if (!best || plain.drop === undefined) return undefined;
  const { side, z } = best;
  const width = Math.min(side.to - side.from, Math.max(plain.width, 60));
  const level = b.levels[plain.from] as Level;
  const doors = Object.values(level.openings).flatMap((o) => {
    const w = isWindow(o.type) ? undefined : openingAxes(level, o);
    if (!w) return [];
    const [x, y] = onWall(w, o.at, 0);
    const across = Math.abs(w.u[0] * side.out[0] + w.u[1] * side.out[1]) < 0.01;
    return across ? [(x - side.a[0]) * side.u[0] + (y - side.a[1]) * side.u[1]] : [];
  });
  const middle = (side.from + side.to) / 2;
  const t = [...doors, middle].find((d) => Math.abs(d - side.t) < 24) ?? Math.round(side.t / 6) * 6;
  const on = Math.min(side.to - width / 2, Math.max(side.from + width / 2, t));
  const run = (stepsUp(plain.drop + z) - 1) * plain.tread;
  return {
    ...plain,
    width,
    x: side.a[0] + side.u[0] * on + side.out[0] * run,
    y: side.a[1] + side.u[1] * on + side.out[1] * run,
    angle:
      (Math.round((Math.atan2(-side.out[1], -side.out[0]) * 180 * 1000) / Math.PI) / 1000 + 360) %
      360,
  };
}

export function moveStair(
  session: Session,
  building: string,
  b: Building,
  level: Level,
  id: StairId,
  from: P2,
): Moving {
  const stair = resolveStair(b, id) as Stair;
  const { under: _, ...own } = stair;
  return {
    move(p) {
      const step = stepFor(session.store.current().settings.adjustSnap, p.fine);
      const raw = { ...own, x: own.x + p.p[0] - from[0], y: own.y + p.p[1] - from[1] };
      const to = p.shift
        ? raw
        : settled(
            b,
            level,
            { ...raw, x: roundTo(raw.x, step), y: roundTo(raw.y, step) },
            reachOf(p),
            id,
          );
      session.store.preview(updateStair, {
        building,
        id,
        change: { x: to.x, y: to.y },
        label: "Move stairs",
      });
    },
  };
}

/** Turns it about its own middle. */
export function turnStair(session: Session, building: string, id: StairId, by: number): void {
  const b = buildingHere(session);
  const plan = b && stairPlan(b, id);
  if (!plan) return;
  const { x, y } = plan.stair;
  const box = stairBox(plan);
  const a = (by * Math.PI) / 180;
  const [dx, dy] = [x - box.x, y - box.y];
  run(session, updateStair, {
    building,
    id,
    change: {
      x: box.x + dx * Math.cos(a) - dy * Math.sin(a),
      y: box.y + dx * Math.sin(a) + dy * Math.cos(a),
      angle: plan.stair.angle + by,
    },
    label: "Turn stairs",
  });
}
