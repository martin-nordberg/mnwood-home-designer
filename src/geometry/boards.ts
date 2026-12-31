/** Plain boards: blocks with square edges, made without cutting anything (design §9.4, §9.5). */

import type { Vec2, Vec3 } from "./kernel/interface.ts";
import type { SolidMesh } from "./solids.ts";

export interface Board {
  /** Where its own axes start, and which way X goes. Y is to the left of it. */
  at: Vec2;
  u: Vec2;
  x: [number, number];
  y: [number, number];
  z: [number, number];
  slot: number;
  /** The side that Y goes to, if it's another surface; and whether lines are drawn around it. */
  front?: number;
  plain?: true;
}

export function boardsMesh(list: readonly Board[]): SolidMesh {
  const positions = new Float32Array(list.length * 108);
  const normals = new Float32Array(list.length * 108);
  const slots = new Uint8Array(list.length * 36);
  const edges: number[] = [];
  let at = 0;
  for (const {
    at: [ox, oy],
    u,
    x,
    y,
    z,
    slot,
    front,
    plain,
  } of list) {
    const p = (i: number, j: number, k: number): Vec3 => {
      const [a, b] = [x[i] as number, y[j] as number];
      return [ox + u[0] * a - u[1] * b, oy + u[1] * a + u[0] * b, z[k] as number];
    };
    const face = (corners: Vec3[], normal: Vec3, s: number) => {
      const [a, b, c, d] = corners as [Vec3, Vec3, Vec3, Vec3];
      for (const v of [a, b, c, a, c, d]) {
        positions.set(v, at * 3);
        normals.set(normal, at * 3);
        slots[at++] = s;
      }
    };
    const [ux, uy] = u;
    face([p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], [uy, -ux, 0], slot);
    face([p(1, 1, 0), p(0, 1, 0), p(0, 1, 1), p(1, 1, 1)], [-uy, ux, 0], front ?? slot);
    face([p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], [ux, uy, 0], slot);
    face([p(0, 1, 0), p(0, 0, 0), p(0, 0, 1), p(0, 1, 1)], [-ux, -uy, 0], slot);
    face([p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], [0, 0, 1], slot);
    face([p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), p(0, 0, 0)], [0, 0, -1], slot);
    if (plain) continue;
    for (const k of [0, 1]) {
      const ring = [p(0, 0, k), p(1, 0, k), p(1, 1, k), p(0, 1, k)];
      ring.forEach((v, i) => {
        edges.push(...v, ...(ring[(i + 1) % 4] as Vec3));
      });
    }
    for (const i of [0, 1]) for (const j of [0, 1]) edges.push(...p(i, j, 0), ...p(i, j, 1));
  }
  return { positions, normals, slots, edges: new Float32Array(edges) };
}
