/** Random outlines and edges for the roof solver's property tests and its fuzzer. */

import type { P2, P3, SolverEdge } from "../../src/geometry/roofs/solve.ts";

export type OutlineKind = "star" | "steps" | "grid" | "nudged";
export type EdgeMix = "same" | "pitches" | "gables" | "all";

export const slope = (pitch: number, z = 0): SolverEdge => ({
  steps: [{ z, speed: 12 / pitch }],
});
export const GABLE: SolverEdge = { steps: [] };

/** Mulberry32. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Joined faces must close up: every side is shared, except along the bottom of the outline. */
export function openSides(r: { faces: { loops: P3[][] }[] }, base: number): number {
  const key = (p: P3) => p.map((x) => x.toFixed(6)).join();
  const sides = new Map<string, number>();
  for (const f of r.faces)
    for (const l of f.loops)
      for (let i = 0; i < l.length; i++) {
        const a = l[i] as P3;
        const b = l[(i + 1) % l.length] as P3;
        if (Math.abs(a[2] - base) < 1e-6 && Math.abs(b[2] - base) < 1e-6) continue;
        const [x, y] = [key(a), key(b)];
        const back = `${y}|${x}`;
        if ((sides.get(back) ?? 0) > 0) sides.set(back, (sides.get(back) ?? 0) - 1);
        else sides.set(`${x}|${y}`, (sides.get(`${x}|${y}`) ?? 0) + 1);
      }
  return [...sides.values()].reduce((a, b) => a + b, 0);
}

/** A random simple outline: star-shaped, or right-angled steps. */
export function randomOutline(rand: () => number, kind: OutlineKind): P2[] {
  if (kind === "nudged") {
    // Almost right angles and almost ties, as hand-drawn or dragged walls make them.
    const by = 10 ** -(1 + Math.floor(rand() * 5));
    return randomOutline(rand, "grid").map(
      ([x, y]) => [x + (rand() - 0.5) * by, y + (rand() - 0.5) * by] as const,
    );
  }
  if (kind === "star") {
    const n = 3 + Math.floor(rand() * 10);
    const angles = Array.from(
      { length: n },
      (_, i) => ((i + 0.15 + 0.7 * rand()) / n) * 2 * Math.PI,
    );
    return angles.map((a) => {
      const r = 120 + rand() * 360;
      return [Math.cos(a) * r, Math.sin(a) * r] as const;
    });
  }
  // A skyline above and below a middle line; "grid" makes exact ties very likely.
  const unit = () => (kind === "grid" ? 48 * (1 + Math.floor(rand() * 4)) : 40 + rand() * 200);
  const n = 1 + Math.floor(rand() * 4);
  const cols = Array.from({ length: n }, () => ({ w: unit(), up: unit(), down: unit() }));
  const pts: P2[] = [];
  let x = 0;
  for (const c of cols) {
    pts.push([x, -c.down], [x + c.w, -c.down]);
    x += c.w;
  }
  for (const c of [...cols].reverse()) {
    pts.push([x, c.up], [x - c.w, c.up]);
    x -= c.w;
  }
  return pts.filter((p, i) => {
    const q = pts[(i + pts.length - 1) % pts.length] as P2;
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9;
  });
}

const PITCHES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 18, 24];
export function randomEdges(rand: () => number, n: number, mix: EdgeMix) {
  const p0 = PITCHES[Math.floor(rand() * PITCHES.length)] as number;
  return Array.from({ length: n }, (): SolverEdge => {
    if (mix === "same") return slope(p0);
    if ((mix === "gables" || mix === "all") && rand() < 0.3) return GABLE;
    if (mix === "gables") return slope(p0);
    const p = PITCHES[Math.floor(rand() * PITCHES.length)] as number;
    if (mix === "all" && rand() < 0.15)
      return {
        steps: [
          { z: 0, speed: 0.5 },
          { z: 60, speed: 12 / p },
        ],
      };
    return slope(p, mix === "all" && rand() < 0.2 ? 24 : 0);
  });
}
