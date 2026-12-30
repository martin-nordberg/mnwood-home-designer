/** What a level gets from the rest of its building, and results remembered by both. */

import type { Building, Level, LevelId } from "../model/types.ts";

export interface Beside {
  above?: Level;
  below?: Level;
}

export function besideLevel(b: Building, id: LevelId): Beside {
  const at = b.levelOrder.indexOf(id);
  const level = (i: number) => {
    const key = b.levelOrder[i];
    return key === undefined ? {} : { level: b.levels[key] };
  };
  return { above: level(at + 1).level, below: level(at - 1).level };
}

const alike = (a: object, b: object) => {
  const [x, y] = [a, b] as Record<string, unknown>[];
  return [...Object.keys(a), ...Object.keys(b)].every((k) => x?.[k] === y?.[k]);
};

/** Keeps the last result for each level, for as long as nothing beside it changes either. */
export function remember<B extends object, T>(work: (level: Level, beside: B) => T) {
  const known = new WeakMap<Level, { beside: B; result: T }>();
  return (level: Level, beside: B): T => {
    const hit = known.get(level);
    if (hit && alike(hit.beside, beside)) return hit.result;
    const result = work(level, beside);
    known.set(level, { beside, result });
    return result;
  };
}
