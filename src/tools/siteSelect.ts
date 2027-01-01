/**
 * Selecting on the site plan [SITE-03]: a building is dragged as a whole, and turned by its handle
 * or with R. The distance to the nearest ones shows while it moves. A second click goes inside.
 */

import { createSignal } from "solid-js";
import type { SelItem } from "../app/selection.ts";
import type { Session } from "../app/session.ts";
import { moveFeatures, updateFeature } from "../commands/site.ts";
import { placeBuilding } from "../commands/structure.ts";
import { toSite } from "../derive/section.ts";
import { boxOf, gapsFrom, middleOf, siteOutlines } from "../derive/site.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Building, BuildingId, FeatureId, Spot, Variant } from "../model/types.ts";
import { pickSite } from "../plan/sitePlan.ts";
import { siteSnap } from "../plan/siteSnap.ts";
import { freePoint, roundTo, stepFor } from "../plan/snap.ts";
import { lengthLabel, run, segment } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

const reachOf = (p: ToolPointer) => (p.type === "pen" ? 12 : 9) * p.perPx;
/** Turns catch on these. */
const TURN = 15;

/** The same place, turned about the middle of the building. */
export function turnedPlace(b: Building, angle: number): Building["place"] {
  const middle = middleOf(b);
  const [x, y] = toSite(b.place, middle);
  const [mx, my] = toSite({ x: 0, y: 0, angle, floorZ: 0 }, middle);
  return { ...b.place, x: x - mx, y: y - my, angle: ((((angle + 180) % 360) + 360) % 360) - 180 };
}

const variantOf = ({ store }: Session) =>
  store.current().variants[store.currentVariant()] as Variant;

type Handle = Extract<Shape, { kind: "handle" }>;

export type SiteSelect = Omit<Tool, "id" | "highlights">;

export function siteSelect(session: Session): SiteSelect {
  const { selection, store } = session;
  const [moving, setMoving] = createSignal<BuildingId | undefined>(undefined, {
    ownedWrite: true,
  });
  const [dragging, setDragging] = createSignal(false, { ownedWrite: true });
  const [guides, setGuides] = createSignal<Shape[]>([], { ownedWrite: true });
  let pressed:
    | {
        p: P2;
        turning: boolean;
        building?: BuildingId;
        base?: Building;
        /** Things outdoors that are moved, or the corner of one. */
        features?: FeatureId[];
        corner?: { id: FeatureId; index: number; points: Spot[] };
      }
    | undefined;
  /** The corners of the selected line or outline. */
  const line = () => {
    const s = selection.one();
    const f = s?.kind === "feature" ? variantOf(session).site.features[s.id] : undefined;
    return s?.kind === "feature" && f && f.type !== "plant"
      ? { id: s.id, points: f.points }
      : undefined;
  };

  const chosen = () => {
    const s = selection.one();
    const b = s?.kind === "building" ? variantOf(session).buildings[s.building] : undefined;
    return s?.kind === "building" && b ? { id: s.building, b } : undefined;
  };
  /** Above the building, however it's turned. */
  const handle = (): Handle | undefined => {
    const c = chosen();
    const box = c && boxOf(siteOutlines(c.b).flat());
    return (
      box && { kind: "handle", at: [(box[0] + box[2]) / 2, box[3]], offset: [0, 24], icon: "turn" }
    );
  };
  const onHandle = (p: ToolPointer) => {
    const h = handle();
    if (!h) return false;
    const at: P2 = [h.at[0] + h.offset[0] * p.perPx, h.at[1] + h.offset[1] * p.perPx];
    return Math.hypot(p.p[0] - at[0], p.p[1] - at[1]) < Math.max(13 * p.perPx, reachOf(p));
  };

  /** In line with another building's sides, or on the step. */
  const snappedBy = (id: BuildingId, b: Building, by: P2, p: ToolPointer): P2 => {
    setGuides([]);
    if (p.shift) return by;
    const step = stepFor(store.current().settings.drawSnap, p.fine);
    const out: [number, number] = [
      roundTo(b.place.x + by[0], step) - b.place.x,
      roundTo(b.place.y + by[1], step) - b.place.y,
    ];
    const mine = siteOutlines(b).flat();
    const others = Object.entries(variantOf(session).buildings).flatMap(([k, o]) =>
      k === id ? [] : siteOutlines(o).flat(),
    );
    const shown: Shape[] = [];
    for (const k of [0, 1] as const) {
      let least = reachOf(p);
      let hit: [P2, P2] | undefined;
      for (const m of mine)
        for (const o of others) {
          const d = o[k] - m[k] - by[k];
          if (Math.abs(d) >= least) continue;
          least = Math.abs(d);
          out[k] = o[k] - m[k];
          hit = [o, m];
        }
      if (!hit) continue;
      const [o, m] = hit;
      const end: P2 = [m[0] + out[0], m[1] + out[1]];
      const to: P2 = k ? [end[0], o[1]] : [o[0], end[1]];
      shown.push({ kind: "path", d: segment(o, to), style: "guide" });
    }
    setGuides(shown);
    return out;
  };
  const finish = () => {
    pressed = undefined;
    setMoving(undefined);
    setDragging(false);
    setGuides([]);
  };
  const turn = (by: number) => {
    const c = chosen();
    if (!c) return false;
    const place = turnedPlace(c.b, c.b.place.angle + by);
    return run(session, placeBuilding, { id: c.id, place, label: `Turn ${c.b.name}` });
  };
  return {
    prompt: () =>
      moving() || dragging()
        ? "Shift: no snapping. Esc: put it back"
        : chosen()
          ? "Drag it, or turn it by its handle. R: a quarter turn. Click again to go inside"
          : line()
            ? "Drag it, or one of its corners. Delete: take it away"
            : "Click a building, or anything outdoors, to move or change it",
    onDown(p) {
      const l = line();
      const index = l
        ? l.points.findIndex((c) => Math.hypot(c.x - p.p[0], c.y - p.p[1]) < reachOf(p))
        : -1;
      if (l && index >= 0) {
        pressed = { p: p.p, turning: false, corner: { ...l, index } };
        return;
      }
      const turning = onHandle(p);
      const hit = pickSite(variantOf(session), p.p, reachOf(p));
      const building = turning ? chosen()?.id : hit?.kind === "building" ? hit.building : undefined;
      pressed = {
        p: p.p,
        turning,
        ...(hit?.kind === "feature" && !turning
          ? {
              features: selection.has(hit)
                ? selection.items().flatMap((s) => (s.kind === "feature" ? [s.id] : []))
                : [hit.id],
            }
          : {}),
        ...(building ? { building, base: variantOf(session).buildings[building] as Building } : {}),
      };
    },
    onDrag(p) {
      if (pressed?.corner) {
        const { id, index, points } = pressed.corner;
        if (!store.inPreview()) store.beginPreview();
        setDragging(true);
        const before = points[index ? index - 1 : points.length - 1] as Spot;
        const s = p.shift
          ? freePoint(p.p)
          : siteSnap(variantOf(session), p.p, {
              tolerance: reachOf(p),
              step: stepFor(store.current().settings.adjustSnap, p.fine),
              from: [before.x, before.y],
              except: id,
            });
        const to = { x: s.point[0], y: s.point[1] };
        const change = { points: points.map((c, i) => (i === index ? to : c)) };
        store.preview(updateFeature, { id, change, label: "Move corner" });
        return;
      }
      if (pressed?.features) {
        if (!store.inPreview()) {
          store.beginPreview();
          setDragging(true);
          const ids = pressed.features;
          if (!ids.every((id) => selection.has({ kind: "feature", id })))
            selection.set(ids.map((id) => ({ kind: "feature", id })));
        }
        const step = p.shift ? 0 : stepFor(store.current().settings.drawSnap, p.fine);
        const by = [0, 1].map((k) =>
          roundTo((p.p[k] as number) - ((pressed as { p: P2 }).p[k] as number), step),
        ) as [number, number];
        store.preview(moveFeatures, { ids: pressed.features, by });
        return;
      }
      if (!pressed?.building || !pressed.base) return;
      const { building: id, base, turning, p: from } = pressed;
      if (!store.inPreview()) {
        store.beginPreview();
        setMoving(id);
        selection.set([{ kind: "building", building: id }]);
      }
      if (turning) {
        const [x, y] = toSite(base.place, middleOf(base));
        const way = (q: P2) => (Math.atan2(q[1] - y, q[0] - x) * 180) / Math.PI;
        const raw = base.place.angle + way(p.p) - way(from);
        const angle = p.shift ? Math.round(raw) : roundTo(raw, TURN);
        const label = `Turn ${base.name}`;
        store.preview(placeBuilding, { id, place: turnedPlace(base, angle), label });
        return;
      }
      const by = snappedBy(id, base, [p.p[0] - from[0], p.p[1] - from[1]], p);
      const { x, y } = base.place;
      const label = `Move ${base.name}`;
      store.preview(placeBuilding, { id, place: { x: x + by[0], y: y + by[1] }, label });
    },
    onUp(p, click) {
      if (store.inPreview()) {
        store.commit();
        return finish();
      }
      if (click && !pressed?.turning) {
        const item: SelItem | undefined = pickSite(variantOf(session), p.p, reachOf(p));
        const one = selection.one();
        if (p.shift || p.ctrl) {
          if (item) selection.toggle(item);
        } else if (
          item?.kind === "building" &&
          one?.kind === "building" &&
          one.building === item.building
        ) {
          selection.clear();
          session.ui.choose(item.building);
        } else selection.set(item ? [item] : []);
      }
      finish();
    },
    onKey(e) {
      if (e.key === "Escape" && store.inPreview()) {
        store.cancel();
        finish();
        return true;
      }
      if (!moving() && e.key.toLowerCase() === "r") return turn(e.key === "R" ? -90 : 90);
      return false;
    },
    onCancel() {
      if (moving() || dragging()) store.cancel();
      finish();
    },
    entry: () => (chosen() && !moving() ? [{ label: "Turned by", unit: "degrees" }] : undefined),
    onEntry([angle]) {
      const c = chosen();
      if (c && angle !== undefined)
        run(session, placeBuilding, {
          id: c.id,
          place: turnedPlace(c.b, angle),
          label: `Turn ${c.b.name}`,
        });
    },
    shapes() {
      const l = line();
      if (l) return l.points.map((c): Shape => ({ kind: "mark", at: [c.x, c.y], snap: "node" }));
      const c = chosen();
      const h = handle();
      if (!c || !h) return [];
      const gaps = gapsFrom(variantOf(session), c.id)
        .slice(0, 2)
        .flatMap(({ gap: [a, b] }): Shape[] =>
          Math.hypot(a[0] - b[0], a[1] - b[1]) < 1
            ? []
            : [{ kind: "path", d: segment(a, b), style: "measure" }, lengthLabel(a, b)],
        );
      return [...gaps, ...guides(), ...(moving() ? [] : [h])];
    },
  };
}
