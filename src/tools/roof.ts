/**
 * The roof tool [ROOF-01, ROOF-02, ROOF-03]. Click a part of the level that has nothing above it
 * and it gets a roof; click an edge of a roof to change it. A drag draws a roof of its own, as for
 * a porch.
 */

import { createSignal } from "solid-js";
import type { SelItem } from "../app/selection.ts";
import type { Session } from "../app/session.ts";
import { addChimney, addDormer } from "../commands/roofParts.ts";
import { addRoof } from "../commands/roofs.ts";
import {
  PORCH_DROP,
  PORCH_PITCH,
  ROOF_OVERHANG,
  ROOF_PITCH,
  ROOF_STYLES,
  ROOF_THICKNESS,
} from "../data/roofs.ts";
import { STYLES } from "../data/styles.ts";
import { chimneyOutline } from "../derive/chimneys.ts";
import { inside, type Region, type RegionEdge } from "../derive/regions.ts";
import {
  drawnEdges,
  fitOutline,
  overRoom,
  regionPolygon,
  regionsOf,
  roofBase,
  roofPlans,
  styled,
} from "../derive/roofs.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import { newId } from "../model/ids.ts";
import type { Roof } from "../model/types.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { chimneyAt, dormerAt } from "./roofParts.ts";
import { here, lengthLabel, roofsHere, run, snapped } from "./shared.ts";
import { buildingHere } from "./stairs.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

export function roofTool(session: Session): Tool {
  const [ghost, setGhost] = createSignal<P2[] | undefined>(undefined, { ownedWrite: true });
  let from: P2 | undefined;
  let box: P2[] | undefined;
  const { ui, selection } = session;
  let turned = 0;
  let last: ToolPointer | undefined;
  const part = () => ui.drawing().roofPart;

  /** A dormer or a chimney, where the pointer is. */
  const small = (p: ToolPointer) => {
    const h = here(session);
    const what = part();
    if (!h || what === "roof") return undefined;
    if (what === "chimney") {
      const chimney = chimneyAt(session, { level: h.level, id: h.at.level }, p, turned);
      return { h, chimney, outline: chimneyOutline(chimney) };
    }
    const d = dormerAt(session, roofsHere(session).roofs, p, what);
    return d && { h, ...d };
  };
  const putSmall = (p: ToolPointer) => {
    const s = small(p);
    if (!s)
      return ui.notify("A dormer stands on the slope of a roof. Choose the level under that roof.");
    const { building, level } = s.h.at;
    const id = newId();
    if ("dormer" in s) {
      if (run(session, addDormer, { building, id, dormer: s.dormer }))
        selection.set([{ kind: "dormer", building, level: base()?.level ?? level, id }]);
    } else if (run(session, addChimney, { building, id, chimney: s.chimney }))
      selection.set([{ kind: "chimney", building, level, id }]);
  };

  /** The part under the pointer that has no roof yet. */
  const bare = (p: P2): Region | undefined => {
    const h = here(session);
    const b = buildingHere(session);
    const on = base()?.level;
    if (!h || !b || !on) return undefined;
    const region = regionsOf(b, on).find((r) => inPolygon(p, regionPolygon(r)));
    const done =
      region &&
      [...roofPlans(b).values()].some(
        (r) =>
          r.level === on &&
          !("points" in r.roof.outline) &&
          r.edges.some((e) => region.edges.some((x) => x.keys[0] === e.keys[0])),
      );
    return done ? undefined : region;
  };
  /** Where the level's roofs stand: an attic's on the level below. */
  const base = () => {
    const h = here(session);
    const b = buildingHere(session);
    const level = b && h && roofBase(b, h.at.level);
    return level && b.levels[level] ? { level, model: b.levels[level] } : undefined;
  };
  const put = (outline: Roof["outline"], edges: readonly RegionEdge[]) => {
    const h = here(session);
    const b = buildingHere(session);
    const on = base();
    if (!h || !b || !on) return;
    const style = ui.drawing().roof;
    const id = newId();
    const count = Object.keys(b.roofs).length;
    // Against the house, with no room under it.
    const porch =
      "points" in outline &&
      edges.some((e) => e.against) &&
      !overRoom(on.model, regionPolygon({ edges }));
    const like = b.style && !porch ? STYLES[b.style].roof : undefined;
    const roof: Roof = {
      name: count ? `Roof ${count + 1}` : "Roof",
      level: on.level,
      outline,
      overhang: like?.overhang ?? ROOF_OVERHANG,
      levelEaves: true,
      thickness: ROOF_THICKNESS,
      raise: 0,
      kind: "solid",
      ...styled(edges, style, like?.pitch ?? ROOF_PITCH),
      ...(porch ? { pitch: PORCH_PITCH, raise: -PORCH_DROP } : {}),
    };
    if (run(session, addRoof, { building: h.at.building, id, roof }))
      selection.set([{ kind: "roof", building: h.at.building, level: on.level, id }]);
  };
  const corners = (p: ToolPointer) => {
    const h = here(session);
    if (!from || !h) return undefined;
    const q = snapped(session, h.level, p, "draw").point;
    const [x0, x1] = [Math.min(from[0], q[0]), Math.max(from[0], q[0])];
    const [y0, y1] = [Math.min(from[1], q[1]), Math.max(from[1], q[1])];
    if (x1 - x0 < 12 || y1 - y0 < 12) return undefined;
    return fitOutline(
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      base()?.model ?? h.level,
    );
  };
  return {
    id: "roof",
    prompt: () =>
      part() === "chimney"
        ? "Click where the chimney goes. R: turn. Shift: no snapping"
        : part() !== "roof"
          ? "Click a slope of a roof, where the dormer's front goes. Shift: no snapping"
          : ghost() && !from
            ? `Click to put a ${ROOF_STYLES[ui.drawing().roof].toLowerCase()} roof here`
            : "Click a part of the house without a roof, or an edge to change it. Drag: one of its own, as for a porch",
    highlights: true,
    onHover(p) {
      last = p;
      if (part() !== "roof") {
        setGhost(() => small(p)?.outline);
        return;
      }
      const hit = p.hit();
      const region = hit?.kind === "roofEdge" ? undefined : bare(p.p);
      setGhost(() => region && regionPolygon(region));
    },
    onDown(p) {
      if (part() !== "roof") return;
      const h = here(session);
      from = h && snapped(session, h.level, p, "draw").point;
      box = undefined;
    },
    onDrag(p) {
      if (part() !== "roof") {
        setGhost(() => small(p)?.outline);
        return;
      }
      box = corners(p);
      setGhost(() => box);
    },
    onUp(p, click) {
      if (part() !== "roof") {
        putSmall(p);
        setGhost(() => undefined);
        return;
      }
      const h = here(session);
      const start = from;
      from = undefined;
      setGhost(() => undefined);
      if (!h || !start) return;
      if (!click) {
        if (box) put({ points: box.map(([x, y]) => ({ x, y })) }, drawnEdges(box, base()?.model));
        return;
      }
      const hit = p.hit();
      const region = hit?.kind === "roofEdge" ? undefined : bare(p.p);
      if (region) {
        const [x, y] = inside(regionPolygon(region));
        return put({ seed: { x, y } }, region.edges);
      }
      if (hit?.kind.startsWith("roof") || hit?.kind === "dormer" || hit?.kind === "chimney")
        return selection.set([{ ...hit, building: h.at.building } as SelItem]);
      const b = buildingHere(session);
      if (b && !regionsOf(b, base()?.level ?? h.at.level).length)
        ui.notify("There's a level above all of this one. Roofs go on the top level.");
      selection.clear();
    },
    onKey(e) {
      if (part() !== "chimney" || e.key.toLowerCase() !== "r") return false;
      turned += e.key === "R" ? -90 : 90;
      if (last) {
        const p = last;
        setGhost(() => small(p)?.outline);
      }
      return true;
    },
    onCancel() {
      from = undefined;
      setGhost(() => undefined);
    },
    shapes(): Shape[] {
      const g = ghost();
      if (!g) return [];
      const [a, b, c] = g as [P2, P2, P2];
      return [
        { kind: "path", d: pathData(polygonOps(g)), style: "ghost" },
        ...(from ? [lengthLabel(a, b), lengthLabel(b, c)] : []),
      ];
    },
  };
}
