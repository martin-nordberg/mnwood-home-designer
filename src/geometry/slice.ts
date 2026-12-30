/** The face that an upright cut leaves in a solid, from the solid's triangles [VIEW-09]. */

import { ShapeUtils, Vector2 } from "three";

export type V3 = readonly [number, number, number];

export interface CutPlane {
  /** Of unit length and level. */
  normal: readonly [number, number];
  /** What's kept has n·p + w ≥ 0. */
  w: number;
}

export interface CutFace {
  /** Triangles, nine numbers each. */
  faces: Float32Array<ArrayBuffer>;
  /** Its outline: lines, six numbers each. */
  edges: Float32Array<ArrayBuffer>;
}

/** Cuts often run along a wall's face, where there's nothing clear to find. */
const ASIDE = 0.0137;

export function sliceSolid(
  positions: ArrayLike<number>,
  index: ArrayLike<number> | undefined,
  { normal: [nx, ny], w }: CutPlane,
): CutFace | undefined {
  const side = (i: number) =>
    nx * (positions[3 * i] as number) + ny * (positions[3 * i + 1] as number) + w - ASIDE;
  // Along the cut and up.
  const flat = (i: number, j: number): [number, number] => {
    const [a, b] = [side(i), side(j)];
    const t = a / (a - b);
    const at = (k: number) => {
      const p = positions[3 * i + k] as number;
      return p + ((positions[3 * j + k] as number) - p) * t;
    };
    return [at(1) * nx - at(0) * ny, at(2)];
  };
  const key = ([u, v]: readonly [number, number]) =>
    `${Math.round(u * 500)},${Math.round(v * 500)}`;
  const next = new Map<string, { at: [number, number]; to: string }[]>();
  const count = index?.length ?? positions.length / 3;
  for (let i = 0; i < count; i += 3) {
    const t = [0, 1, 2].map((k) => (index ? (index[i + k] as number) : i + k)) as [
      number,
      number,
      number,
    ];
    const kept = t.map((v) => side(v) >= 0);
    let from: [number, number] | undefined;
    let to: [number, number] | undefined;
    for (let k = 0; k < 3; k++) {
      const l = (k + 1) % 3;
      if (kept[k] === kept[l]) continue;
      // Worked out the same way from both of an edge's triangles, but for its last digits.
      const p = flat(t[k] as number, t[l] as number);
      if (kept[k]) from = p;
      else to = p;
    }
    if (!from || !to || key(from) === key(to)) continue;
    const k = key(from);
    const list = next.get(k) ?? [];
    list.push({ at: from, to: key(to) });
    next.set(k, list);
  }
  const loops: Vector2[][] = [];
  for (const start of next.keys()) {
    while (next.get(start)?.length) {
      const loop: Vector2[] = [];
      let at = start;
      for (;;) {
        const step = next.get(at)?.pop();
        if (!step) break;
        loop.push(new Vector2(...step.at));
        at = step.to;
        if (at === start) break;
      }
      const clean = loop.filter((p, i) => {
        const [a, b] = [loop.at(i - 1) as Vector2, loop[(i + 1) % loop.length] as Vector2];
        const area = (p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x);
        return Math.abs(area) > 1e-3;
      });
      if (at === start && clean.length > 2) loops.push(clean);
    }
  }
  if (!loops.length) return undefined;

  // The largest loop's way round is an outside's; the others are holes.
  const areas = loops.map((l) => ShapeUtils.area(l));
  const largest = areas.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));
  const outer = loops.filter((_, i) => (areas[i] as number) * largest > 0);
  const holes = loops.filter((_, i) => (areas[i] as number) * largest < 0);
  const faces: number[] = [];
  const edges: number[] = [];
  const put = (list: number[], p: Vector2 | undefined) => {
    if (!p) return;
    list.push(-p.x * ny - (w - ASIDE) * nx, p.x * nx - (w - ASIDE) * ny, p.y);
  };
  const sized = outer
    .map((loop) => ({ loop, size: Math.abs(ShapeUtils.area(loop)), holes: [] as Vector2[][] }))
    .sort((a, b) => a.size - b.size);
  for (const h of holes) sized.find((o) => within(h[0] as Vector2, o.loop))?.holes.push(h);
  for (const o of sized) {
    const points = [o.loop, ...o.holes].flat();
    for (const t of ShapeUtils.triangulateShape(o.loop, o.holes))
      for (const i of t) put(faces, points[i]);
  }
  for (const loop of loops)
    for (const [i, p] of loop.entries()) {
      put(edges, p);
      put(edges, loop[(i + 1) % loop.length]);
    }
  return { faces: new Float32Array(faces), edges: new Float32Array(edges) };
}

function within(p: Vector2, loop: readonly Vector2[]): boolean {
  let inside = false;
  for (const [i, a] of loop.entries()) {
    const b = loop.at(i - 1) as Vector2;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}
