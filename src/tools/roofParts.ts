/** Placing and moving dormers and chimneys [ROOF-04, ROOF-05]. */

import type { Session } from "../app/session.ts";
import { updateChimney, updateDormer } from "../commands/roofParts.ts";
import { STYLES } from "../data/styles.ts";
import { dormerPlan, newDormer } from "../derive/dormers.ts";
import { againstFaces, backToWall, facesOf } from "../derive/items.ts";
import { roofHeight } from "../derive/roofLines.ts";
import type { RoofPlan } from "../derive/roofs.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import type { Building, Chimney, Dormer, Level } from "../model/types.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
import type { Moving } from "./openingDrag.ts";
import type { ToolPointer } from "./tool.ts";

/** The middle of a slope pulls a dormer this strongly, in pixels. */
const PULL = 9;

/** A place on a slope: the edge below it, along that and in from it. */
function onSlope(r: RoofPlan, p: P2, key?: string) {
  if (!r.result.ok) return undefined;
  let index = key === undefined ? -1 : r.edges.findIndex((e) => e.keys.includes(key));
  if (key === undefined) {
    // The slope that's there, seen from above.
    const z = roofHeight(r, p);
    if (z === undefined) return undefined;
    index =
      r.result.roof.faces.find(
        (f) =>
          f.speed > 0 &&
          f.edge >= 0 &&
          inPolygon(
            p,
            (f.loops[0] ?? []).map(([x, y]): P2 => [x, y]),
          ),
      )?.edge ?? -1;
  }
  const e = r.edges[index];
  if (!e || (key === undefined && e.spec.kind !== "slope")) return undefined;
  const long = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1;
  const u: P2 = [(e.b[0] - e.a[0]) / long, (e.b[1] - e.a[1]) / long];
  const [dx, dy] = [p[0] - e.a[0], p[1] - e.a[1]];
  return {
    edge: e.keys[0] as string,
    pitch: e.spec.pitch,
    long,
    along: dx * u[0] + dy * u[1],
    up: -dx * u[1] + dy * u[0],
  };
}

const settle = (session: Session, p: ToolPointer, along: number, up: number, long: number) => {
  if (p.shift) return { along, up: Math.max(0, up) };
  const step = stepFor(session.store.current().settings.adjustSnap, p.fine);
  const middle = Math.abs(along - long / 2) < PULL * p.perPx;
  return {
    along: middle ? long / 2 : roundTo(along, step),
    up: Math.max(0, roundTo(up, step)),
  };
};

/** The dormer that a click would put there. */
export function dormerAt(
  session: Session,
  roofs: readonly RoofPlan[],
  p: ToolPointer,
  type: Dormer["type"],
): { dormer: Dormer; outline: P2[] } | undefined {
  const on = roofs.flatMap((r) => {
    const s = onSlope(r, p.p);
    return s ? [{ r, s, z: roofHeight(r, p.p) ?? 0 }] : [];
  });
  const best = on.sort((a, b) => b.z - a.z)[0];
  if (!best) return undefined;
  const { r, s } = best;
  const spot = settle(session, p, s.along, s.up, s.long);
  const e = r.edges.find((x) => x.keys[0] === s.edge) as RoofPlan["edges"][number];
  const inward = (d: number): P2 => {
    const l = s.long;
    const u: P2 = [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l];
    return [e.a[0] + u[0] * spot.along - u[1] * d, e.a[1] + u[1] * spot.along + u[0] * d];
  };
  const low = roofHeight(r, inward(spot.up)) ?? s.up;
  const room = { up: 0, back: 0 };
  for (let d = 3; d < 1200; d += 3) {
    const up = (roofHeight(r, inward(spot.up + d)) ?? -1e9) - low;
    if (up <= room.up) break;
    Object.assign(room, { up, back: d });
  }
  const made = newDormer(type, s.pitch, room);
  const style = session.place().building?.style;
  const grille = style && STYLES[style].grille;
  const dormer: Dormer = {
    roof: r.id,
    edge: s.edge,
    ...made,
    windows: { ...made.windows, ...(grille ? { grille } : {}) },
    ...spot,
  };
  const plan = dormerPlan(r, "new", dormer);
  return plan && { dormer, outline: plan.outline };
}

/** The chimney that a click would put there, with its back to a wall that's near. */
export function chimneyAt(
  session: Session,
  at: { level: Level; id: string },
  p: ToolPointer,
  turned: number,
): Chimney {
  const raw = { from: at.id, x: p.p[0], y: p.p[1], angle: 0, width: 48, depth: 24 };
  if (p.shift) return { ...raw, angle: turned };
  const faces = facesOf(at.level);
  const reach = Math.max(12, 9 * p.perPx);
  const angle = ((backToWall(faces, raw, reach) ?? 0) + turned) % 360;
  const step = session.store.current().settings.adjustSnap;
  return againstFaces(
    faces,
    { ...raw, angle, x: roundTo(raw.x, step), y: roundTo(raw.y, step) },
    reach,
  );
}

export function moveDormer(
  session: Session,
  building: string,
  b: Building,
  roofs: readonly RoofPlan[],
  id: string,
  from: P2,
): Moving {
  const d = b.dormers[id] as Dormer;
  const roof = roofs.find((r) => r.id === d.roof);
  const start = roof && onSlope(roof, from, d.edge);
  return {
    move(p) {
      const now = roof && onSlope(roof, p.p, d.edge);
      if (!start || !now) return;
      const change = settle(
        session,
        p,
        d.along + now.along - start.along,
        d.up + now.up - start.up,
        now.long,
      );
      session.store.preview(updateDormer, { building, id, change, label: "Move dormer" });
    },
  };
}

export function moveChimney(
  session: Session,
  building: string,
  b: Building,
  level: Level,
  id: string,
  from: P2,
): Moving {
  const c = b.chimneys[id] as Chimney;
  const faces = facesOf(level);
  return {
    move(p) {
      const step = stepFor(session.store.current().settings.adjustSnap, p.fine);
      const raw = { ...c, x: c.x + p.p[0] - from[0], y: c.y + p.p[1] - from[1] };
      const { x, y } = p.shift
        ? raw
        : againstFaces(
            faces,
            { ...raw, x: roundTo(raw.x, step), y: roundTo(raw.y, step) },
            9 * p.perPx,
          );
      session.store.preview(updateChimney, {
        building,
        id,
        change: { x, y },
        label: "Move chimney",
      });
    },
  };
}
