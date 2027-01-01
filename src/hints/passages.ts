/** Halls and aisles that are too narrow [HINT-01]. */

import { isRun, onRun, placedUnits, runAxes } from "../derive/cabinetRuns.ts";
import { runAreas } from "../derive/cabinetShape.ts";
import { longWay } from "../derive/ceilings.ts";
import { samples } from "../derive/openBelow.ts";
import { acrossRoom } from "../derive/roomSides.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { formatAbout } from "../model/format.ts";
import type { CabinetKind } from "../model/types.ts";
import { boxAround, type Hint, type LevelRule, near } from "./hint.ts";

const LEAST = 36;
/** Nearer than this it's a corner or a filler, and not a way. */
const TOUCHING = 6;
const EVERY = 6;
/** How long a tight stretch has to be to count. */
const LONG = 18;
/** One works in front of these. */
const KINDS: readonly CabinetKind[] = ["base", "tall", "island"];

export const passageHints: LevelRule = ({ level, areas, graph, item }) => {
  const out: Hint[] = [];
  for (const [r, room] of Object.entries(level.rooms)) {
    const area = room.use === "hall" ? areas.get(r) : undefined;
    if (!area) continue;
    const { u } = longWay(area);
    const v: P2 = [-u[1], u[0]];
    const across = (p: P2, [x, y]: P2) => {
      const [a, b] = [acrossRoom(area, p, [x, y]), acrossRoom(area, p, [-x, -y])];
      return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Number.POSITIVE_INFINITY;
    };
    // In the middle of the list, so that niches and corners don't count.
    const widths = [...samples(area, 12)]
      .map((p) => Math.min(across(p, u), across(p, v)))
      .sort((a, b) => a - b);
    const width = widths[widths.length >> 1];
    if (width !== undefined && width < LEAST - 0.1)
      out.push({
        kind: "passage",
        message: `${room.name}: only ${formatAbout(width)} wide`,
        items: [item("room", r)],
      });
  }
  const walls = graph.segments.flatMap((s) =>
    s.polygon.length > 2 ? [{ polygon: s.polygon, box: boxAround(s.polygon) }] : [],
  );
  const things = Object.entries(level.items).flatMap(([id, i]) =>
    i.type === "size" || i.z > LEAST
      ? []
      : runAreas(i).map((polygon) => ({ id, polygon, box: boxAround(polygon) })),
  );
  const said = new Set<string>();
  for (const [id, run] of Object.entries(level.items)) {
    if (!isRun(run) || !KINDS.includes(run.kind) || run.z > LEAST) continue;
    const { v } = runAxes(run);
    const ahead: P2 = [-v[0], -v[1]];
    const own = boxAround([onRun(run, 0, 0), onRun(run, run.width, 0)]);
    const wallsHere = walls.filter((w) => near(own, w.box, LEAST));
    const thingsHere = things.filter((t) => t.id !== id && near(own, t.box, LEAST));
    const count = new Map<string, { n: number; least: number }>();
    // What goes around a corner has the other wall's cabinets beside it, not in front.
    const around = placedUnits(run).filter(({ unit }) => unit.shape?.corner);
    for (let x = EVERY / 2; x < run.width; x += EVERY) {
      if (around.some((u) => x > u.x && x < u.x + u.unit.width)) continue;
      const p = onRun(run, x, 0);
      const far = (polygon: P2[]) => {
        const q = acrossRoom({ polygon, holes: [] }, p, ahead);
        return q ? Math.hypot(q[0] - p[0], q[1] - p[1]) : Number.POSITIVE_INFINITY;
      };
      let [least, what] = [Math.min(...wallsHere.map((w) => far(w.polygon))), ""];
      for (const t of thingsHere) {
        const d = far(t.polygon);
        if (d < least) [least, what] = [d, t.id];
      }
      if (least < TOUCHING || least > LEAST - 0.1) continue;
      const c = count.get(what) ?? { n: 0, least };
      count.set(what, { n: c.n + 1, least: Math.min(c.least, least) });
    }
    for (const [other, { n, least }] of count) {
      const pair = [id, other].sort().join();
      if (n * EVERY < LONG || said.has(pair)) continue;
      said.add(pair);
      out.push({
        kind: "passage",
        message: `Cabinets: only ${formatAbout(least)} of space in front of them`,
        items: [id, other].flatMap((i) => (i ? [item("item", i)] : [])),
      });
    }
  }
  return out;
};
