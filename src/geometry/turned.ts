/** Round shapes: an outline turned about an upright axis, for columns and trees [SITE-05, SITE-07]. */

import type { Vec2, Vec3 } from "./kernel/interface.ts";
import type { SolidMesh } from "./solids.ts";

export interface Turned {
  /** Out from the axis, and up: from the bottom to the top. */
  profile: Vec2[];
  segments: number;
  slot: number;
  /** With flat sides along the axes: the outline is half its width. */
  square?: true;
  at?: Vec3;
}

/** Parts of the outline that turn more than about 30° have a line between them. */
const SHARP = Math.cos((30 * Math.PI) / 180);

export function turnedMesh({
  profile: outline,
  segments,
  slot,
  square,
  at = [0, 0, 0],
}: Turned): SolidMesh {
  const wide = square ? 1 / Math.cos(Math.PI / segments) : 1;
  const profile = outline.map(([r, z]): Vec2 => [r * wide, z]);
  const positions: number[] = [];
  const normals: number[] = [];
  const edges: number[] = [];
  const round = Array.from({ length: segments + 1 }, (_, i): Vec2 => {
    const t = (2 * Math.PI * ((i % segments) + (square ? 0.5 : 0))) / segments;
    return [Math.cos(t), Math.sin(t)];
  });
  const point = ([r, z]: Vec2, [c, s]: Vec2): Vec3 => [at[0] + r * c, at[1] + r * s, at[2] + z];
  /** Which way each part looks: out, and up. */
  const faces = profile.slice(1).map((b, i): Vec2 => {
    const a = profile[i] as Vec2;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -((b[0] - a[0]) / wide) / l];
  });
  const corner = (i: number, own: Vec2): Vec2 => {
    const [p, q] = [faces[i - 1], faces[i]];
    if (!p || !q || p[0] * q[0] + p[1] * q[1] < SHARP) return own;
    const l = Math.hypot(p[0] + q[0], p[1] + q[1]);
    return [(p[0] + q[0]) / l, (p[1] + q[1]) / l];
  };
  for (const [i, own] of faces.entries()) {
    const [a, b] = [profile[i] as Vec2, profile[i + 1] as Vec2];
    const [na, nb] = [corner(i, own), corner(i + 1, own)];
    for (let k = 0; k < segments; k++) {
      const [u, v] = [round[k] as Vec2, round[k + 1] as Vec2];
      const l = Math.hypot(u[0] + v[0], u[1] + v[1]);
      const flat: Vec2 = [(u[0] + v[0]) / l, (u[1] + v[1]) / l];
      const put = (p: Vec2, n: Vec2, w: Vec2) => {
        positions.push(...point(p, w));
        const d = square ? flat : w;
        normals.push(n[0] * d[0], n[0] * d[1], n[1]);
      };
      if (a[0] > 1e-6) {
        put(a, na, u);
        put(a, na, v);
        put(b, nb, v);
      }
      if (b[0] > 1e-6) {
        put(a, na, u);
        put(b, nb, v);
        put(b, nb, u);
      }
    }
  }
  for (const [i, p] of profile.entries()) {
    const [f, g] = [faces[i - 1], faces[i]];
    if (p[0] < 1e-6 || (f && g && f[0] * g[0] + f[1] * g[1] > SHARP)) continue;
    for (let k = 0; k < segments; k++)
      edges.push(...point(p, round[k] as Vec2), ...point(p, round[k + 1] as Vec2));
  }
  if (square)
    for (const [i, b] of profile.slice(1).entries())
      for (let k = 0; k < segments; k++)
        edges.push(...point(profile[i] as Vec2, round[k] as Vec2), ...point(b, round[k] as Vec2));
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    slots: new Uint8Array(positions.length / 3).fill(slot),
    edges: new Float32Array(edges),
  };
}
