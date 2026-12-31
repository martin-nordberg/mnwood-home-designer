/** How high the ceiling is over a place [FIX-13]: for cabinets that go up to a slope. */

import type { Building, LevelId } from "../model/types.ts";
import { besideLevel } from "./beside.ts";
import { isRun, onRun, placedUnits, roomUnder } from "./cabinetRuns.ts";
import { ceilingHeight } from "./ceilings.ts";
import { roomAreas } from "./levelGraph.ts";
import { roofHeight } from "./roofLines.ts";
import type { P2 } from "./wallGraph.ts";

export function ceilingAt(b: Building, id: LevelId, p: P2): number | undefined {
  const level = b.levels[id];
  const named = level && roomUnder(level, p);
  const area = named && roomAreas(level).get(named.id);
  if (!level || !area) return undefined;
  const beside = besideLevel(b, id);
  const { covers = [], roofs = [] } = beside;
  const flat = ceilingHeight(level, named.room, area, beside);
  const slopes = level.attic || named.room.ceilingShape === "vaulted";
  if (!slopes) return flat;
  const below = level.attic ? beside.below : undefined;
  const foot = below ? below.ceiling + level.floorThickness : 0;
  const heights = [...(level.attic ? covers : roofs)].flatMap((r) => {
    const h = roofHeight(r, p);
    return h === undefined ? [] : [h - r.floor - foot - (r.body?.thickness ?? 0)];
  });
  if (!heights.length) return flat;
  const under = Math.max(...heights);
  return level.attic ? Math.min(flat, under) : under;
}

const TIDY = 0.25;

/** The highest top that one cabinet of a run can have there: a flat one, or a slope. */
export function topUnder(b: Building, id: LevelId, item: string, unit: string) {
  const r = b.levels[id]?.items[item];
  const place = isRun(r) ? placedUnits(r).find((u) => u.unit.id === unit) : undefined;
  if (!isRun(r) || !place) return undefined;
  const w = place.unit.width;
  const d = place.unit.shape?.depth ?? r.depth;
  // Not quite at the edges, where a wall may be.
  const at = (fx: number, fy: number) =>
    ceilingAt(b, id, onRun(r, place.x + w * fx, r.depth - d + d * fy));
  const foot = r.z + (roomUnder(b.levels[id] as never, [r.x, r.y])?.room.floorOffset ?? 0);
  const e = 0.02;
  const [fl, fr, bl] = [at(e, e), at(1 - e, e), at(e, 1 - e)];
  if (fl === undefined || fr === undefined || bl === undefined) return undefined;
  const k = 1 / (1 - 2 * e);
  const [gx, gy] = [(fr - fl) * k, (bl - fl) * k];
  const base = fl - gx * e - gy * e;
  // Under ridges and valleys it goes down until all of it fits.
  let over = 0;
  for (const x of [e, 0.25, 0.5, 0.75, 1 - e])
    for (const y of [e, 0.5, 1 - e]) {
      const c = at(x, y);
      if (c !== undefined) over = Math.max(over, base + gx * x + gy * y - c);
    }
  const down = (v: number) => Math.floor((v - over - foot) / TIDY + 1e-6) * TIDY;
  const top = { left: down(base), right: down(base + gx), back: down(base + gy) };
  const height = Math.max(top.left, top.right, top.back, top.back + top.right - top.left);
  const level = Math.abs(gx) < TIDY && Math.abs(gy) < TIDY;
  return level ? { height } : { height, top };
}
