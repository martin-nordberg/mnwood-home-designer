/** Wall layouts for the tests. */

import {
  type GraphInput,
  type GraphWall,
  type P2,
  polygonArea,
} from "../../src/derive/wallGraph.ts";

export type Line = [P2, P2, Partial<GraphWall>?];

/** Walls from pairs of points; bodies centered unless given. */
export function layout(lines: Line[], thickness = 5): GraphInput {
  const nodes: GraphInput["nodes"] = {};
  const walls: Record<string, GraphWall> = {};
  const all = nodes as Record<string, { x: number; y: number }>;
  lines.forEach(([p, q, extra], i) => {
    all[`a${i}`] = { x: p[0], y: p[1] };
    all[`b${i}`] = { x: q[0], y: q[1] };
    walls[`w${i}`] = {
      a: `a${i}`,
      b: `b${i}`,
      left: thickness / 2,
      right: thickness / 2,
      ...extra,
    };
  });
  return { nodes, walls };
}
export const ring = (pts: P2[], extra?: Partial<GraphWall>) =>
  pts.map((p, i): Line => [p, pts[(i + 1) % pts.length] as P2, extra]);
export const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
export const outside = { left: 6, right: 0 };

/** Split a convex shape again and again with walls at any angle. */
export function randomHouse(rand: () => number, square: boolean) {
  const [w, d] = [360 + rand() * 360, 300 + rand() * 300];
  const shapes: P2[][] = [rect(0, 0, w, d)];
  const lines = ring(rect(0, 0, w, d), outside);
  const cuts = 2 + Math.floor(rand() * 9);
  for (let i = 0; i < cuts; i++) {
    shapes.sort((a, b) => polygonArea(b) - polygonArea(a));
    const s = shapes[0] as P2[];
    const c = s.reduce((m, p): P2 => [m[0] + p[0] / s.length, m[1] + p[1] / s.length], [
      0, 0,
    ] as P2);
    const [xs, ys] = [s.map((p) => p[0]), s.map((p) => p[1])];
    const tall = Math.max(...ys) - Math.min(...ys) > Math.max(...xs) - Math.min(...xs);
    const turn = square ? 0 : (rand() - 0.5) * 0.9;
    const angle = (tall ? 0 : Math.PI / 2) + turn;
    const u: P2 = [Math.cos(angle), Math.sin(angle)];
    const side = (p: P2) => u[0] * (p[1] - c[1]) - u[1] * (p[0] - c[0]);
    const hits: P2[] = [];
    const halves: [P2[], P2[]] = [[], []];
    s.forEach((p, j) => {
      const q = s[(j + 1) % s.length] as P2;
      const [a, b] = [side(p), side(q)];
      halves[a >= 0 ? 0 : 1].push(p);
      if (a >= 0 !== b >= 0) {
        const t = a / (a - b);
        const h: P2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        hits.push(h);
        halves[0].push(h);
        halves[1].push(h);
      }
    });
    if (hits.length !== 2) continue;
    const kind = rand();
    const extra =
      kind < 0.2 ? { left: 0, right: 0 } : kind < 0.4 ? { left: 3, right: 3 } : undefined;
    lines.push(
      rand() < 0.5 ? [hits[0] as P2, hits[1] as P2, extra] : [hits[1] as P2, hits[0] as P2, extra],
    );
    shapes.splice(0, 1, ...halves);
  }
  return { lines, rooms: shapes.length };
}
