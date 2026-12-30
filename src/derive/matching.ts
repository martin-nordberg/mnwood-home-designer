/** Outer walls of different levels that stand in one plane (design §7.3) [LEVEL-09]. */

import type { Building, Level, LevelId, WallId } from "../model/types.ts";
import { levelGraph } from "./levelGraph.ts";
import type { P2 } from "./wallGraph.ts";

/** An outside face: which way it looks, how far out it lies, and from where to where it goes. */
export interface OuterFace {
  wall: WallId;
  out: P2;
  off: number;
  from: number;
  to: number;
}

/** Faces this far apart are still in one plane, and must share at least this length (inches). */
const FLUSH = 0.1;
const SHARED = 1;

const known = new WeakMap<Level, OuterFace[]>();

/** The faces that walls turn to the outdoors. Railings and dividers have none. */
export function outerFaces(level: Level): OuterFace[] {
  const hit = known.get(level);
  if (hit) return hit;
  const out: OuterFace[] = [];
  known.set(level, out);
  for (const s of levelGraph(level).segments) {
    const kind = level.walls[s.wall]?.kind;
    if (kind === "divider" || kind === "railing" || s.leftRoom < 0 === s.rightRoom < 0) continue;
    const l = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
    const k = s.leftRoom < 0 ? 1 : -1;
    const n: P2 = [(-(s.to[1] - s.from[1]) / l) * k, ((s.to[0] - s.from[0]) / l) * k];
    const [a, b] = s.leftRoom < 0 ? s.leftFace : s.rightFace;
    const along = (p: P2) => p[0] * -n[1] + p[1] * n[0];
    const [t, u] = [along(a), along(b)];
    out.push({
      wall: s.wall,
      out: n,
      off: a[0] * n[0] + a[1] * n[1],
      from: Math.min(t, u),
      to: Math.max(t, u),
    });
  }
  return out;
}

export const flush = (a: OuterFace, b: OuterFace) =>
  a.out[0] * b.out[0] + a.out[1] * b.out[1] > 1 - 1e-6 &&
  Math.abs(a.off - b.off) < FLUSH &&
  Math.min(a.to, b.to) - Math.max(a.from, b.from) > SHARED;

/**
 * The walls on all levels that go along when these ones of one level move. `widen` adds what
 * moves with walls on their own level.
 */
export function matchingWalls(
  b: Building,
  start: LevelId,
  walls: ReadonlySet<WallId>,
  widen: (level: Level, walls: ReadonlySet<WallId>) => Set<WallId>,
): Map<LevelId, Set<WallId>> {
  const out = new Map([[start, new Set(walls)]]);
  for (let grew = true; grew; ) {
    grew = false;
    const faces = [...out].flatMap(([id, set]) =>
      outerFaces(b.levels[id] as Level).filter((f) => set.has(f.wall)),
    );
    for (const id of b.levelOrder) {
      const level = b.levels[id] as Level;
      const have = out.get(id) ?? new Set<WallId>();
      const more = outerFaces(level).filter(
        (f) => !have.has(f.wall) && faces.some((g) => flush(f, g)),
      );
      if (!more.length) continue;
      out.set(id, widen(level, new Set([...have, ...more.map((f) => f.wall)])));
      grew = true;
    }
  }
  return out;
}
