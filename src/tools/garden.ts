/**
 * The outdoors tool [SITE-04 to SITE-06], on the site plan: paths and fences are lines, beds and
 * paving are outlines or a dragged rectangle, and a click puts down a tree.
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { goToSite } from "../app/site.ts";
import { addFeature } from "../commands/site.ts";
import { FENCES, featureName, PLANTS } from "../data/garden.ts";
import { stripShapes } from "../derive/features.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { newId } from "../model/ids.ts";
import type {
  FenceStyle,
  GroundSurface,
  PlantKind,
  SiteFeature,
  Spot,
  Variant,
} from "../model/types.ts";
import { type PathOp, pathData, polygonOps } from "../plan/primitives.ts";
import { siteSnap } from "../plan/siteSnap.ts";
import { freePoint, type Snap, stepFor } from "../plan/snap.ts";
import { angleOf, feet, lengthLabel, run, segment, snapShapes } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

const same = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
const circle = ([x, y]: P2, r: number): PathOp[] => [
  ["M", x + r, y],
  ["A", r, true, x - r, y],
  ["A", r, true, x + r, y],
  ["Z"],
];
const rect = (a: P2, b: P2): P2[] => [a, [b[0], a[1]], b, [a[0], b[1]]];

export function gardenTool(session: Session): Tool {
  const { ui, store } = session;
  const [line, setLine] = createSignal<P2[]>([], { ownedWrite: true });
  const [tip, setTip] = createSignal<Snap | undefined>(undefined, { ownedWrite: true });
  const [dragged, setDragged] = createSignal(false, { ownedWrite: true });
  /** The same, without the signals' delay. */
  let points: P2[] = [];
  let pressed = false;
  let began = false;
  let dragging = false;
  let last: P2 | undefined;
  const start = (list: P2[]) => {
    points = list;
    setLine(list);
  };
  const choice = () => {
    const [type, of = ""] = ui.drawing().garden.split(":") as [SiteFeature["type"], string];
    return { type, of, closes: type === "area" || type === "lot" };
  };
  const look = (p: ToolPointer): Snap => {
    const { type } = choice();
    const v = store.current().variants[store.currentVariant()] as Variant;
    const s =
      p.shift || type === "plant"
        ? freePoint(p.p)
        : siteSnap(v, p.p, {
            tolerance: (p.type === "pen" ? 12 : 9) * p.perPx,
            step: stepFor(store.current().settings.drawSnap, p.fine),
            ...(points.length && !dragging ? { from: points.at(-1) as P2 } : {}),
            extra: points.slice(0, 1),
          });
    last = s.point;
    setTip(() => s);
    return s;
  };
  const put = (list: readonly P2[], closed = false) => {
    const { type, of } = choice();
    const spots = list.map(([x, y]): Spot => ({ x, y }));
    const name = featureName(ui.drawing().garden);
    const feature: SiteFeature | undefined =
      type === "strip"
        ? {
            type,
            name,
            surface: of as GroundSurface,
            width: ui.drawing().gardenWidth,
            points: spots,
          }
        : type === "area"
          ? { type, name, surface: of as GroundSurface, points: spots }
          : type === "lot"
            ? { type, name, points: spots }
            : type === "fence"
              ? {
                  type,
                  name,
                  style: of as FenceStyle,
                  height: FENCES[of as FenceStyle].height,
                  points: spots,
                  ...(closed ? { closed } : {}),
                }
              : undefined;
    const few = spots.length < (choice().closes || closed ? 3 : 2);
    start([]);
    if (feature && !few) run(session, addFeature, { id: newId(), feature });
  };
  const plant = ([x, y]: P2) => {
    const kind = choice().of as PlantKind;
    const { name, width, height } = PLANTS[kind];
    const feature: SiteFeature = { type: "plant", name, kind, x, y, width, height };
    run(session, addFeature, { id: newId(), feature });
  };
  const add = (to: P2) => {
    const [first, before] = [points[0], points.at(-1)];
    if (first && points.length > 2 && same(first, to) && choice().type !== "strip")
      return put(points, true);
    // A second click in the same place ends it.
    if (before && same(before, to)) return put(points);
    start([...points, to]);
  };
  return {
    id: "garden",
    prompt() {
      const { type, closes } = choice();
      if (type === "plant") return "Click where it goes";
      const [a, t] = [line().at(-1), tip()?.point];
      if (!a || !t)
        return closes
          ? "Drag a rectangle, or click each corner"
          : `Click where the ${type === "fence" ? "fence" : "path"} starts, and then each bend`;
      const size = dragged()
        ? `${feet(Math.abs(t[0] - a[0]))} by ${feet(Math.abs(t[1] - a[1]))}`
        : `${feet(Math.hypot(t[0] - a[0], t[1] - a[1]))} at ${angleOf(a, t)}°`;
      return dragged()
        ? size
        : `${size}. Click the next ${closes ? "corner" : "bend"} or type a length. Enter${closes ? " or the first corner" : ""}: done`;
    },
    onHover(p) {
      if (session.place().site) look(p);
    },
    onDown(p) {
      // Another building was chosen in the meantime.
      if (!session.place().site) return goToSite(session);
      pressed = true;
      began = !points.length;
      const s = look(p);
      if (began && choice().type !== "plant") start([s.point]);
    },
    onDrag(p) {
      if (!pressed) return;
      if (began && choice().type !== "plant") {
        dragging = true;
        setDragged(true);
      }
      look(p);
    },
    onUp(p, click) {
      if (!pressed) return;
      const s = look(p);
      pressed = false;
      if (choice().type === "plant") return plant(s.point);
      const [a, boxed] = [points[0], dragging];
      dragging = false;
      setDragged(false);
      if (click && began) return; // that was the first corner
      if (boxed && a) {
        const flat = Math.abs(a[0] - s.point[0]) < 1 || Math.abs(a[1] - s.point[1]) < 1;
        if (!choice().closes) return put([a, s.point]);
        return flat ? start([]) : put(rect(a, s.point));
      }
      add(s.point);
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
      pressed = dragging = false;
      setDragged(false);
      start([]);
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
          : [
              { label: "Length", unit: "feet" },
              { label: "Angle", unit: "degrees" },
            ],
    onEntry([one, two]) {
      const [from, to] = [points.at(-1), last];
      if (!from || !to) return;
      if (dragging) {
        dragging = pressed = false;
        setDragged(false);
        const way = (k: 0 | 1, v: number | undefined) =>
          from[k] + (v === undefined ? to[k] - from[k] : to[k] < from[k] ? -v : v);
        return put(rect(from, [way(0, one), way(1, two)]));
      }
      const length = one ?? Math.hypot(to[0] - from[0], to[1] - from[1]);
      const a = ((two ?? angleOf(from, to)) * Math.PI) / 180;
      const tidy = (n: number) => Math.round(n * 1e6) / 1e6;
      add([tidy(from[0] + Math.cos(a) * length), tidy(from[1] + Math.sin(a) * length)]);
    },
    shapes() {
      const [s, { type, of, closes }] = [tip(), choice()];
      if (!s) return [];
      if (type === "plant")
        return [
          {
            kind: "path",
            d: pathData(circle(s.point, PLANTS[of as PlantKind].width / 2)),
            style: "ghost",
          },
        ];
      const list = line();
      const a = list.at(-1);
      if (!a) return snapShapes(s);
      const out: Shape[] = [];
      if (dragged() && closes) {
        const box = rect(a, s.point);
        out.push({ kind: "path", d: pathData(polygonOps(box)), style: "ghost" });
        out.push(lengthLabel(box[0] as P2, box[1] as P2), lengthLabel(box[1] as P2, box[2] as P2));
        return [...out, ...snapShapes(s)];
      }
      const all = [...list, s.point];
      if (type === "strip")
        out.push({
          kind: "path",
          d: pathData(stripShapes(all, ui.drawing().gardenWidth).flatMap(polygonOps)),
          style: "ghost",
        });
      else if (closes && all.length > 2)
        out.push({ kind: "path", d: pathData(polygonOps(all)), style: "ghost" });
      else
        for (const [i, b] of all.slice(1).entries())
          out.push({ kind: "path", d: segment(all[i] as P2, b), style: "outline" });
      return [...out, lengthLabel(a, s.point), ...snapShapes(s)];
    },
  };
}
