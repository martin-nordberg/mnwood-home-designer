/** Trim: an outline swept along a path, mitered where it turns (design §9.4) [TRIM-02]. */

import type { Vec2, Vec3 } from "./kernel/interface.ts";
import type { SolidMesh } from "./solids.ts";

export interface Sweep {
  /** Out from the path, to its left, and up: from the bottom to the top. Its back is flat. */
  profile: Vec2[];
  path: Vec2[];
  closed: boolean;
  slot: number;
}

/** Corners of an outline that turn less than about 25° are a curve. */
const SOFT = Math.cos((25 * Math.PI) / 180);

export function sweepMesh({ profile, path, closed, slot }: Sweep): SolidMesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const edges: number[] = [];
  const n = path.length;
  const ring: Vec2[] = [[0, (profile[0] as Vec2)[1]], ...profile, [0, (profile.at(-1) as Vec2)[1]]];
  const legs = closed ? n : n - 1;
  const dir = Array.from({ length: legs }, (_, i): Vec2 => {
    const [a, b] = [path[i] as Vec2, path[(i + 1) % n] as Vec2];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  });
  /** The way out at a corner, longer than 1 so that both sides keep their distance. */
  const out = path.map((_, i): Vec2 => {
    const before = dir[closed ? (i + legs - 1) % legs : Math.max(0, i - 1)] as Vec2;
    const after = dir[closed ? i : Math.min(legs - 1, i)] as Vec2;
    const [p, q]: [Vec2, Vec2] = [
      [-before[1], before[0]],
      [-after[1], after[0]],
    ];
    const m: Vec2 = [p[0] + q[0], p[1] + q[1]];
    const k = m[0] * p[0] + m[1] * p[1];
    // Around the end of a thin wall it would shoot far out.
    return k < 0.2 ? q : [m[0] / k, m[1] / k];
  });
  const at = (i: number, [x, z]: Vec2): Vec3 => {
    const [p, m] = [path[i % n] as Vec2, out[i % n] as Vec2];
    return [p[0] + m[0] * x, p[1] + m[1] * x, z];
  };
  const triangle = (a: Vec3, b: Vec3, c: Vec3, normal: Vec3) => {
    positions.push(...a, ...b, ...c);
    normals.push(...normal, ...normal, ...normal);
  };
  /** Seen from the side, does the outline turn sharply here? */
  const sharp = ring.map((p, j) => {
    const [a, b] = [ring[(j + ring.length - 1) % ring.length], ring[(j + 1) % ring.length]] as [
      Vec2,
      Vec2,
    ];
    const [u, v] = [
      [p[0] - a[0], p[1] - a[1]],
      [b[0] - p[0], b[1] - p[1]],
    ] as [Vec2, Vec2];
    const l = Math.hypot(...u) * Math.hypot(...v);
    return l > 1e-9 && (u[0] * v[0] + u[1] * v[1]) / l < SOFT;
  });
  for (let i = 0; i < legs; i++) {
    const u = dir[i] as Vec2;
    for (let j = 0; j < ring.length; j++) {
      const [p, q] = [ring[j], ring[(j + 1) % ring.length]] as [Vec2, Vec2];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 1e-6) continue;
      // Across the outline's side, away from the wall.
      const [nx, nz] = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
      const normal: Vec3 = [-u[1] * nx, u[0] * nx, nz];
      const [a, b, c, d] = [at(i, p), at(i + 1, p), at(i + 1, q), at(i, q)];
      triangle(a, c, b, normal);
      triangle(a, d, c, normal);
    }
    ring.forEach((p, j) => {
      // Not along the wall behind: its own line is there, or none is wanted.
      if (sharp[j] && p[0] > 0.01) edges.push(...at(i, p), ...at(i + 1, p));
    });
  }
  const cap = (i: number, k: 1 | -1) => {
    const u = dir[k < 0 ? 0 : legs - 1] as Vec2;
    const normal: Vec3 = [u[0] * k, u[1] * k, 0];
    for (let j = 1; j < ring.length - 2; j++) {
      const [p, q] = [ring[j], ring[j + 1]] as [Vec2, Vec2];
      const [a, b, c, d] = [at(i, [0, p[1]]), at(i, p), at(i, q), at(i, [0, q[1]])];
      for (const [x, y, z] of [
        [a, b, c],
        [a, c, d],
      ] as [Vec3, Vec3, Vec3][])
        k > 0 ? triangle(x, y, z, normal) : triangle(x, z, y, normal);
    }
  };
  const across = (i: number) => {
    for (let j = 1; j < ring.length - 2; j++)
      edges.push(...at(i, ring[j] as Vec2), ...at(i, ring[j + 1] as Vec2));
  };
  if (!closed) {
    cap(0, -1);
    cap(n - 1, 1);
    across(0);
    across(n - 1);
  }
  for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) across(i);
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    slots: new Uint8Array(positions.length / 3).fill(slot),
    edges: new Float32Array(edges),
  };
}
