/**
 * Stairs: click where they start, or drag the way they climb [STAIR-01]. Over or under another
 * level's stair they take its place, one on top of the other [STAIR-06].
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { addStair, updateStair } from "../commands/stairs.ts";
import { STAIR_WIDTH, STEP_TREAD } from "../data/stairs.ts";
import { againstFaces, facesOf } from "../derive/items.ts";
import { inStair, resolveStair, type StairPlan, stairBox, stairPlan } from "../derive/stairs.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { newId } from "../model/ids.ts";
import type { Building, Level, Stair, StairId } from "../model/types.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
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
    const { stair: shape, turn } = ui.drawing();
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
    };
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
    if (!plan || !inStair(p, plan.outline)) continue;
    const { x, y, angle, width, tread, shape, turn, split } = plan.stair;
    const place = { x, y, angle, width, tread, shape, turn, ...(split ? { split } : {}) };
    if (b.levelOrder.indexOf(plan.from) === b.levelOrder.indexOf(level) + 1)
      return { place, under: id };
    if (plan.to === level) return { place, over: id };
  }
  return undefined;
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
