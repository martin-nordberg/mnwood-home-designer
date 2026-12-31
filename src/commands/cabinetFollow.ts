/**
 * Cabinets go along with the walls they stand against, fill their run again when its length
 * changes, and keep out of corners that another run takes (design §9.5) [FIX-01, FIX-12]. The store
 * does this at the end of every command, in the same undo step.
 */

import type { Draft } from "immer";
import { refill, totalWidth } from "../derive/cabinetFill.ts";
import { isRun, onRun, runAxes, withCorners } from "../derive/cabinetRuns.ts";
import { levelGraph } from "../derive/levelGraph.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import type { CabinetRun, Design, Level, VariantId } from "../model/types.ts";
import type { CommandError } from "./command.ts";
import { plain } from "./walls.ts";

export function followCabinets(
  draft: Draft<Design>,
  base: Design,
  variant: VariantId,
  newId: () => string,
): CommandError | undefined {
  const after = draft.variants[variant];
  const before = base.variants[variant];
  if (!after || !before) return undefined;
  for (const [id, was] of Object.entries(before.buildings)) {
    const b = after.buildings[id];
    for (const [levelId, old] of Object.entries(was.levels)) {
      const level = b?.levels[levelId];
      if (!level) continue;
      const now = plain(level) as Level;
      if (now === old) continue;
      if (now.walls !== old.walls || now.nodes !== old.nodes) follow(level as Level, now, old);
      const wrong = settleRuns(level as Level, old, newId);
      if (wrong) return wrong;
    }
  }
  return undefined;
}

/** Fills runs of another length, then sees to the corners. */
function settleRuns(level: Level, old: Level, newId: () => string): CommandError | undefined {
  if ((plain(level) as Level).items === old.items) return undefined;
  for (const [id, r] of Object.entries(level.items)) {
    if (!isRun(r)) continue;
    const now = plain(r) as CabinetRun;
    if (now === old.items[id]) continue;
    if (Math.abs(totalWidth(now.units) - now.width) > 0.005) {
      const next = refill(now.units, now.width, now.kind, newId, movedEnd(old.items[id], now));
      if (!next) return { error: "The cabinets that keep their widths need more room than that." };
      r.units = next;
    }
    for (const key of Object.keys(r.finishes ?? {}))
      if (key.startsWith("unit/") && !r.units.some((u) => key === `unit/${u.id}`))
        delete r.finishes?.[key];
  }
  for (const id of Object.keys(level.items)) {
    const next = withCorners((plain(level) as Level).items, id, newId);
    const r = level.items[id];
    if (next && isRun(r)) r.units = next;
  }
  return undefined;
}

function movedEnd(was: unknown, now: CabinetRun): "left" | "right" {
  if (!was || !isRun(was as CabinetRun)) return "right";
  const old = was as CabinetRun;
  const gap = (x0: number, x1: number) => {
    const [p, q] = [onRun(old, x0, 0), onRun(now, x1, 0)];
    return Math.hypot(p[0] - q[0], p[1] - q[1]);
  };
  return gap(old.width, now.width) < gap(0, 0) - 0.01 ? "left" : "right";
}

/** With the walls that its back and its ends touch. */
function follow(level: Level, now: Level, old: Level): void {
  for (const [id, r] of Object.entries(now.items)) {
    if (!isRun(r) || now.items[id] !== old.items[id]) continue;
    const { u, v } = runAxes(r);
    const back = shift(old, now, onRun(r, r.width / 2, r.depth), v);
    const right = shift(old, now, onRun(r, r.width, r.depth / 2), u);
    const left = shift(old, now, onRun(r, 0, r.depth / 2), [-u[0], -u[1]]);
    if (!back && !right && !left) continue;
    const width = r.width + right + left;
    const out = level.items[id];
    if (!isRun(out)) continue;
    // Too short for it: it stays as it is.
    const fits = width > 6 && refill(r.units, width, r.kind, () => "", "right");
    const along = fits ? (right - left) / 2 : 0;
    if (fits) out.width = Math.round(width * 1000) / 1000;
    out.x = r.x + v[0] * back + u[0] * along;
    out.y = r.y + v[1] * back + u[1] * along;
  }
}

/** How far the wall face at a point has moved, the way the point looks at it. */
function shift(old: Level, now: Level, p: P2, look: P2): number {
  for (const s of levelGraph(old).segments) {
    for (const [side, line] of [
      ["leftFace", s.leftFace],
      ["rightFace", s.rightFace],
    ] as const) {
      const at = gapTo(line, p, look);
      if (at === undefined || Math.abs(at) > 0.2) continue;
      const [behind, before]: P2[] = [
        [p[0] + look[0], p[1] + look[1]],
        [p[0] - look[0], p[1] - look[1]],
      ];
      if (!behind || !before || !inPolygon(behind, s.polygon) || inPolygon(before, s.polygon))
        continue;
      const gaps = levelGraph(now)
        .segments.filter((x) => x.wall === s.wall)
        .flatMap((x) => gapTo(x[side], p, look, 60) ?? []);
      const best = gaps.reduce<number | undefined>(
        (b, g) => (b === undefined || Math.abs(g) < Math.abs(b) ? g : b),
        undefined,
      );
      return best === undefined || Math.abs(best - at) < 0.001 ? 0 : best;
    }
  }
  return 0;
}

/** From a point to a line across the way it looks, if it's beside the line. */
function gapTo([a, b]: readonly [P2, P2], p: P2, look: P2, over = 0.5): number | undefined {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l < 0.5) return undefined;
  const w: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  if (Math.abs(w[0] * look[0] + w[1] * look[1]) > 0.001) return undefined;
  const t = (p[0] - a[0]) * w[0] + (p[1] - a[1]) * w[1];
  if (t < -over || t > l + over) return undefined;
  return (a[0] - p[0]) * look[0] + (a[1] - p[1]) * look[1];
}
