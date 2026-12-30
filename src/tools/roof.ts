/**
 * The roof tool [ROOF-01, ROOF-02, ROOF-03]. Click a part of the level that has nothing above it
 * and it gets a roof; click an edge of a roof to change it. A drag draws a roof of its own, as for
 * a porch.
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { addRoof } from "../commands/roofs.ts";
import {
  PORCH_DROP,
  PORCH_PITCH,
  ROOF_OVERHANG,
  ROOF_PITCH,
  ROOF_STYLES,
  ROOF_THICKNESS,
} from "../data/roofs.ts";
import { inside, type Region, type RegionEdge } from "../derive/regions.ts";
import {
  drawnEdges,
  fitOutline,
  overRoom,
  regionPolygon,
  regionsOf,
  roofPlans,
  styled,
} from "../derive/roofs.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import { newId } from "../model/ids.ts";
import type { Roof } from "../model/types.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { here, lengthLabel, run, snapped } from "./shared.ts";
import { buildingHere } from "./stairs.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

export function roofTool(session: Session): Tool {
  const [ghost, setGhost] = createSignal<P2[] | undefined>(undefined, { ownedWrite: true });
  let from: P2 | undefined;
  let box: P2[] | undefined;
  const { ui, selection } = session;

  /** The part under the pointer that has no roof yet. */
  const bare = (p: P2): Region | undefined => {
    const h = here(session);
    const b = buildingHere(session);
    if (!h || !b) return undefined;
    const region = regionsOf(b, h.at.level).find((r) => inPolygon(p, regionPolygon(r)));
    const done =
      region &&
      [...roofPlans(b).values()].some(
        (r) =>
          r.level === h.at.level &&
          !("points" in r.roof.outline) &&
          r.edges.some((e) => region.edges.some((x) => x.keys[0] === e.keys[0])),
      );
    return done ? undefined : region;
  };
  const put = (outline: Roof["outline"], edges: readonly RegionEdge[]) => {
    const h = here(session);
    const b = buildingHere(session);
    if (!h || !b) return;
    const style = ui.drawing().roof;
    const id = newId();
    const count = Object.keys(b.roofs).length;
    // Against the house, with no room under it.
    const porch =
      "points" in outline &&
      edges.some((e) => e.against) &&
      !overRoom(h.level, regionPolygon({ edges }));
    const roof: Roof = {
      name: count ? `Roof ${count + 1}` : "Roof",
      level: h.at.level,
      outline,
      overhang: ROOF_OVERHANG,
      levelEaves: true,
      thickness: ROOF_THICKNESS,
      raise: 0,
      kind: "solid",
      ...styled(edges, style, ROOF_PITCH),
      ...(porch ? { pitch: PORCH_PITCH, raise: -PORCH_DROP } : {}),
    };
    if (run(session, addRoof, { building: h.at.building, id, roof }))
      selection.set([{ kind: "roof", ...h.at, id }]);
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
      h.level,
    );
  };
  return {
    id: "roof",
    prompt: () =>
      ghost() && !from
        ? `Click to put a ${ROOF_STYLES[ui.drawing().roof].toLowerCase()} roof here`
        : "Click a part of the house without a roof, or an edge to change it. Drag: one of its own, as for a porch",
    highlights: true,
    onHover(p) {
      const hit = p.hit();
      const region = hit?.kind === "roofEdge" ? undefined : bare(p.p);
      setGhost(() => region && regionPolygon(region));
    },
    onDown(p) {
      const h = here(session);
      from = h && snapped(session, h.level, p, "draw").point;
      box = undefined;
    },
    onDrag(p) {
      box = corners(p);
      setGhost(() => box);
    },
    onUp(p, click) {
      const h = here(session);
      const start = from;
      from = undefined;
      setGhost(() => undefined);
      if (!h || !start) return;
      if (!click) {
        if (box) put({ points: box.map(([x, y]) => ({ x, y })) }, drawnEdges(box, h.level));
        return;
      }
      const hit = p.hit();
      const region = hit?.kind === "roofEdge" ? undefined : bare(p.p);
      if (region) {
        const [x, y] = inside(regionPolygon(region));
        return put({ seed: { x, y } }, region.edges);
      }
      if (hit?.kind === "roof" || hit?.kind === "roofEdge")
        return selection.set([{ ...hit, building: h.at.building }]);
      const b = buildingHere(session);
      const last = b?.levelOrder.at(-1) === h.at.level;
      if (!last && b && !regionsOf(b, h.at.level).length)
        ui.notify("There's a level above all of this one. Roofs go on the top level.");
      selection.clear();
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
