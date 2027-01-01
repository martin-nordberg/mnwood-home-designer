/**
 * Porches, decks and balconies [SITE-07]: drag a rectangle against the house, or click each corner
 * to go around it. Sides near a wall go against it.
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { addPlatform, updatePlatform } from "../commands/platforms.ts";
import { PLATFORMS } from "../data/platforms.ts";
import { PORCH_DROP, PORCH_PITCH, ROOF_OVERHANG, ROOF_THICKNESS } from "../data/roofs.ts";
import { STYLES } from "../data/styles.ts";
import { ccw, spots } from "../derive/features.ts";
import { groundBy } from "../derive/ground.ts";
import { platformPlans } from "../derive/platforms.ts";
import type { RegionEdge } from "../derive/regions.ts";
import { drawnEdges, fitOutline, styled } from "../derive/roofs.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { RoofStyle } from "../geometry/roofs/roof.ts";
import { newId } from "../model/ids.ts";
import { floorHeights } from "../model/levels.ts";
import type { Building, Level, LevelId, Platform, PlatformId, Roof } from "../model/types.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { roundTo, type Snap, stepFor } from "../plan/snap.ts";
import type { Moving } from "./openingDrag.ts";
import { feet, here, lengthLabel, run, segment, snapped, snapShapes } from "./shared.ts";
import { buildingHere } from "./stairs.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

const rect = (a: P2, b: P2): P2[] => [a, [b[0], a[1]], b, [a[0], b[1]]];
const same = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
const toSpots = (o: readonly P2[]) =>
  o.map(([x, y]) => ({ x: Math.round(x * 1e4) / 1e4 || 0, y: Math.round(y * 1e4) / 1e4 || 0 }));

/** A roof that follows an outline beside the house. */
export function roofOver(
  b: Building,
  level: LevelId,
  points: Platform["points"],
  style: RoofStyle,
): Roof {
  const edges = drawnEdges(ccw(spots(points)), b.levels[level]);
  const front = style === "gable" ? facing(edges) : undefined;
  const count = Object.values(b.roofs).filter((r) => r.name.startsWith("Porch roof")).length;
  return {
    name: `Porch roof${count ? ` ${count + 1}` : ""}`,
    level,
    outline: { points: points.map((p) => ({ ...p })) },
    overhang: ROOF_OVERHANG,
    levelEaves: true,
    thickness: ROOF_THICKNESS,
    raise: -PORCH_DROP,
    kind: "solid",
    ...(front ?? styled(edges, style, PORCH_PITCH)),
  };
}

/** A gable over the entrance looks away from the house, and isn't higher than 5 ft. */
function facing(edges: readonly RegionEdge[]): Pick<Roof, "pitch" | "edges"> | undefined {
  const house = edges.find((e) => e.against);
  if (!house) return undefined;
  const long = (e: RegionEdge) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
  const same = (e: RegionEdge) =>
    ((e.b[0] - e.a[0]) * (house.b[0] - house.a[0]) +
      (e.b[1] - e.a[1]) * (house.b[1] - house.a[1])) /
    (long(e) * long(house));
  const across = edges.filter((e) => !e.against && same(e) < -0.99);
  const pitch = Math.min(6, Math.max(2, Math.round((60 * 24) / long(house))));
  return {
    pitch,
    edges: Object.fromEntries(across.map((e) => [e.keys[0] as string, { type: "gable" as const }])),
  };
}

export function platformTool(session: Session): Tool {
  const { ui } = session;
  const [line, setLine] = createSignal<P2[]>([], { ownedWrite: true });
  const [tip, setTip] = createSignal<Snap | undefined>(undefined, { ownedWrite: true });
  const [boxed, setBoxed] = createSignal(false, { ownedWrite: true });
  let points: P2[] = [];
  let pressed = false;
  let began = false;
  let dragging = false;
  let last: P2 | undefined;
  const start = (list: P2[]) => {
    points = list;
    setLine(list);
  };
  const reset = () => {
    pressed = dragging = false;
    setBoxed(false);
    start([]);
  };
  const look = (p: ToolPointer): Snap | undefined => {
    const h = here(session);
    if (!h) return undefined;
    const from = points.at(-1);
    const s = snapped(session, h.level, p, "draw", {
      ...(from && !dragging ? { from } : {}),
      extra: points.slice(0, 1),
    });
    last = s.point;
    setTip(() => s);
    return s;
  };
  const put = (list: readonly P2[]) => {
    const h = here(session);
    const b = buildingHere(session);
    reset();
    if (!h || !b || list.length < 3) return;
    const { platform: kind, porchRoof } = ui.drawing();
    const usual = PLATFORMS[kind];
    const outline = fitOutline(ccw([...list]), h.level);
    const v = session.place().variant;
    const floor = floorHeights(b).get(h.at.level) ?? 0;
    const middle = outline.reduce((s, p): P2 => [s[0] + p[0], s[1] + p[1]], [0, 0]);
    const n = outline.length;
    const ground = groundBy(v, b, [middle[0] / n, middle[1] / n]) - floor;
    const names = Object.values(b.platforms).filter((p) => p.kind === kind).length;
    const platform: Platform = {
      name: names ? `${usual.name} ${names + 1}` : usual.name,
      kind,
      level: h.at.level,
      points: toSpots(outline),
      z: -1,
      thickness: usual.thickness,
      // Where a fall would be more than a step or two.
      railing: kind === "balcony" || ground < -24,
      columns: {
        ...usual.columns,
        ...(b.style && kind === "porch" ? STYLES[b.style].columns : {}),
      },
    };
    const roof =
      kind === "porch" && porchRoof !== "none"
        ? { id: newId(), roof: roofOver(b, h.at.level, platform.points, porchRoof) }
        : undefined;
    const id = newId();
    const { building, level } = h.at;
    if (run(session, addPlatform, { building, id, platform, ...(roof ? { roof } : {}) }))
      session.selection.set([{ kind: "platform", building, level, id }]);
  };
  const add = (to: P2) => {
    const [first, before] = [points[0], points.at(-1)];
    if (first && points.length > 2 && same(first, to)) return put(points);
    if (before && same(before, to)) return put(points);
    start([...points, to]);
  };
  return {
    id: "platform",
    prompt() {
      const [a, t] = [line().at(-1), tip()?.point];
      if (!a || !t)
        return "Drag a rectangle against the house, or click each corner to go around it";
      if (boxed()) return `${feet(Math.abs(t[0] - a[0]))} by ${feet(Math.abs(t[1] - a[1]))}`;
      return `${feet(Math.hypot(t[0] - a[0], t[1] - a[1]))}. Click the next corner. Enter or the first corner: done`;
    },
    onHover: (p) => void look(p),
    onDown(p) {
      pressed = true;
      began = !points.length;
      const s = look(p);
      if (began && s) start([s.point]);
    },
    onDrag(p) {
      if (!pressed) return;
      if (began) {
        dragging = true;
        setBoxed(true);
      }
      look(p);
    },
    onUp(p, click) {
      if (!pressed) return;
      const s = look(p);
      pressed = false;
      const [a, box] = [points[0], dragging];
      dragging = false;
      setBoxed(false);
      if (!s || (click && began)) return;
      if (!box || !a) return add(s.point);
      if (Math.abs(a[0] - s.point[0]) < 12 || Math.abs(a[1] - s.point[1]) < 12) return reset();
      put(rect(a, s.point));
    },
    onKey(e) {
      if (!points.length) return false;
      if (e.key === "Enter") put(points);
      else if (e.key === "Escape") start([]);
      else if (e.key === "Backspace") start(points.slice(0, -1));
      else return false;
      return true;
    },
    busy: () => points.length > 0,
    onCancel() {
      reset();
      setTip(undefined);
    },
    entry: () =>
      !points.length
        ? undefined
        : dragging
          ? [
              { label: "Width", unit: "feet" },
              { label: "Depth", unit: "feet" },
            ]
          : [{ label: "Length", unit: "feet" }],
    onEntry([one, two]) {
      const [from, to] = [points.at(-1), last];
      if (!from || !to) return;
      if (dragging) {
        const way = (k: 0 | 1, v: number | undefined) =>
          from[k] + (v === undefined ? to[k] - from[k] : to[k] < from[k] ? -v : v);
        return put(rect(from, [way(0, one), way(1, two)]));
      }
      const l = Math.hypot(to[0] - from[0], to[1] - from[1]);
      if (!l || one === undefined) return;
      const tidy = (n: number) => Math.round(n * 1e6) / 1e6;
      add([
        tidy(from[0] + ((to[0] - from[0]) / l) * one),
        tidy(from[1] + ((to[1] - from[1]) / l) * one),
      ]);
    },
    shapes() {
      const s = tip();
      if (!s) return [];
      const list = line();
      const a = list.at(-1);
      if (!a) return snapShapes(s);
      if (boxed()) {
        const o = rect(a, s.point);
        return [
          { kind: "path", d: pathData(polygonOps(o)), style: "ghost" },
          lengthLabel(o[0] as P2, o[1] as P2),
          lengthLabel(o[1] as P2, o[2] as P2),
          ...snapShapes(s),
        ];
      }
      const all = [...list, s.point];
      const out: Shape[] =
        all.length > 2
          ? [{ kind: "path", d: pathData(polygonOps(all)), style: "ghost" }]
          : [{ kind: "path", d: segment(a, s.point), style: "outline" }];
      return [...out, lengthLabel(a, s.point), ...snapShapes(s)];
    },
  };
}

/** The middles of its sides, to move one of them. */
export function platformHandles(b: Building, id: PlatformId): Extract<Shape, { kind: "handle" }>[] {
  const o = platformPlans(b).get(id)?.outline ?? [];
  return o.map((p, i) => {
    const q = o[(i + 1) % o.length] as P2;
    return {
      kind: "handle",
      at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
      offset: [0, 0],
      icon: "size",
    };
  });
}

const sending = (session: Session, building: string, id: PlatformId, label: string) => {
  return (points: readonly P2[]) =>
    session.store.preview(updatePlatform, {
      building,
      id,
      change: { points: toSpots(points) },
      label,
    });
};

export function movePlatform(
  session: Session,
  building: string,
  b: Building,
  level: Level,
  id: PlatformId,
  from: P2,
): Moving {
  const o = platformPlans(b).get(id)?.outline ?? [];
  const send = sending(session, building, id, "Move porch");
  return {
    move(p) {
      const step = p.shift ? 0 : stepFor(session.store.current().settings.adjustSnap, p.fine);
      const by: P2 = [roundTo(p.p[0] - from[0], step), roundTo(p.p[1] - from[1], step)];
      const to = o.map(([x, y]): P2 => [x + by[0], y + by[1]]);
      send(p.shift ? to : slid(to, level));
    },
  };
}

/** As it is, but against a wall that one of its sides is near. */
function slid(o: P2[], level: Level): P2[] {
  const fit = fitOutline(o, level);
  for (const k of [0, 1] as const) {
    const off = fit.map((p, i) => p[k] - (o[i] as P2)[k]);
    const by = off.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
    o = o.map((p): P2 => (k ? [p[0], p[1] + by] : [p[0] + by, p[1]]));
  }
  return o;
}

/** Moves one side, in or out. */
export function resizePlatform(
  session: Session,
  building: string,
  b: Building,
  level: Level,
  id: PlatformId,
  side: number,
): Moving {
  const o = platformPlans(b).get(id)?.outline ?? [];
  const n = o.length;
  const [a, c] = [o[side] as P2, o[(side + 1) % n] as P2];
  const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
  const out: P2 = [(c[1] - a[1]) / l, -(c[0] - a[0]) / l];
  const was = a[0] * out[0] + a[1] * out[1];
  const send = sending(session, building, id, "Resize porch");
  return {
    move(p) {
      const step = p.shift ? 0 : stepFor(session.store.current().settings.adjustSnap, p.fine);
      const by = roundTo(p.p[0] * out[0] + p.p[1] * out[1] - was, step);
      /** Along the side next to it, until it's as far out. */
      const moved = (p0: P2, q: P2): P2 => {
        const d = (p0[0] - q[0]) * out[0] + (p0[1] - q[1]) * out[1];
        if (Math.abs(d) < 1e-6) return [p0[0] + out[0] * by, p0[1] + out[1] * by];
        return [p0[0] + ((p0[0] - q[0]) * by) / d, p0[1] + ((p0[1] - q[1]) * by) / d];
      };
      const to = [...o];
      to[side] = moved(a, o[(side + n - 1) % n] as P2);
      to[(side + 1) % n] = moved(c, o[(side + 2) % n] as P2);
      const fit = p.shift ? to : fitOutline(to, level);
      const area = fit.reduce((s, q, i) => {
        const r = fit[(i + 1) % n] as P2;
        return s + q[0] * r[1] - q[1] * r[0];
      }, 0);
      if (area > 2 * 144) send(fit);
    },
  };
}
