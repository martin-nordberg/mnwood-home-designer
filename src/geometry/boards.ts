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
  /** Only what's behind these planes is left, in the axes that `at` is in. */
  cuts?: readonly Cut[];
}

/** A plane: its way out, and how far it is from the origin that way. */
export type Cut = readonly [nx: number, ny: number, nz: number, d: number];

export function boardsMesh(all: readonly Board[]): SolidMesh {
  const list = all.filter((b) => !b.cuts?.length);
  const whole = blocksMesh(list);
  const cut = all.filter((b) => b.cuts?.length).map(cutMesh);
  if (!cut.length) return whole;
  const parts = [whole, ...cut];
  const join = (key: "positions" | "normals" | "edges") => {
    const out = new Float32Array(parts.reduce((n, p) => n + p[key].length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p[key], at);
      at += p[key].length;
    }
    return out;
  };
  const slots = new Uint8Array(parts.reduce((n, p) => n + p.slots.length, 0));
  let at = 0;
  for (const p of parts) {
    slots.set(p.slots, at);
    at += p.slots.length;
  }
  return { positions: join("positions"), normals: join("normals"), slots, edges: join("edges") };
}

/** A block cut by planes. It stays convex, so every side is cut by itself. */
function cutMesh({ at: [ox, oy], u, x, y, z, slot, front, plain, cuts = [] }: Board): SolidMesh {
  const p = (i: 0 | 1, j: 0 | 1, k: 0 | 1): Vec3 => [
    ox + u[0] * x[i] - u[1] * y[j],
    oy + u[1] * x[i] + u[0] * y[j],
    z[k],
  ];
  const [ux, uy] = u;
  let sides: { ring: Vec3[]; n: Vec3; slot: number }[] = [
    { ring: [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], n: [uy, -ux, 0], slot },
    {
      ring: [p(1, 1, 0), p(0, 1, 0), p(0, 1, 1), p(1, 1, 1)],
      n: [-uy, ux, 0],
      slot: front ?? slot,
    },
    { ring: [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], n: [ux, uy, 0], slot },
    { ring: [p(0, 1, 0), p(0, 0, 0), p(0, 0, 1), p(0, 1, 1)], n: [-ux, -uy, 0], slot },
    { ring: [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], n: [0, 0, 1], slot },
    { ring: [p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), p(0, 0, 0)], n: [0, 0, -1], slot },
  ];
  for (const [nx, ny, nz, d] of cuts) {
    const l = Math.hypot(nx, ny, nz);
    const n: Vec3 = [nx / l, ny / l, nz / l];
    const over = (v: Vec3) => v[0] * n[0] + v[1] * n[1] + v[2] * n[2] - d / l;
    const cap: Vec3[] = [];
    let touched = false;
    sides = sides.flatMap((side) => {
      const ring: Vec3[] = [];
      side.ring.forEach((a, i) => {
        const b = side.ring[(i + 1) % side.ring.length] as Vec3;
        const [da, db] = [over(a), over(b)];
        if (da <= 1e-6) ring.push(a);
        else touched = true;
        if ((da < -1e-6 && db > 1e-6) || (da > 1e-6 && db < -1e-6)) {
          const t = da / (da - db);
          const q: Vec3 = [0, 1, 2].map(
            (k) => (a[k] as number) + ((b[k] as number) - (a[k] as number)) * t,
          ) as unknown as Vec3;
          ring.push(q);
          cap.push(q);
        } else if (Math.abs(da) <= 1e-6) cap.push(a);
      });
      return ring.length > 2 ? [{ ...side, ring }] : [];
    });
    if (!touched || !sides.length) continue;
    const ring = around(cap, n);
    if (ring.length > 2) sides.push({ ring, n, slot });
  }
  const positions: number[] = [];
  const normals: number[] = [];
  const slots: number[] = [];
  const edges: number[] = [];
  const drawn = new Set<string>();
  const name = (v: Vec3) => v.map((c) => Math.round(c * 100)).join();
  for (const { ring, n, slot: s } of sides) {
    for (let i = 1; i < ring.length - 1; i++)
      for (const v of [ring[0], ring[i], ring[i + 1]] as Vec3[]) {
        positions.push(...v);
        normals.push(...n);
        slots.push(s);
      }
    if (plain) continue;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length] as Vec3;
      const [ka, kb] = [name(a), name(b)];
      const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      if (ka === kb || drawn.has(key)) return;
      drawn.add(key);
      edges.push(...a, ...b);
    });
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    slots: new Uint8Array(slots),
    edges: new Float32Array(edges),
  };
}

/** Points of a convex outline in order, counter-clockwise about their normal. */
function around(points: readonly Vec3[], n: Vec3): Vec3[] {
  const list = points.filter(
    (p, i) =>
      !points.slice(0, i).some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-5),
  );
  if (list.length < 3) return [];
  const mid = [0, 1, 2].map((k) => list.reduce((s, p) => s + (p[k] as number), 0) / list.length);
  const from = list[0] as Vec3;
  const a = [0, 1, 2].map((k) => (from[k] as number) - (mid[k] as number)) as unknown as Vec3;
  const b: Vec3 = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
  const angle = (p: Vec3) => {
    const d = [0, 1, 2].map((k) => (p[k] as number) - (mid[k] as number));
    const dot = (q: Vec3) => (d[0] ?? 0) * q[0] + (d[1] ?? 0) * q[1] + (d[2] ?? 0) * q[2];
    return Math.atan2(dot(b), dot(a));
  };
  return list
    .map((p) => ({ p, a: angle(p) }))
    .sort((p, q) => p.a - q.a)
    .map(({ p }) => p);
}

function blocksMesh(list: readonly Board[]): SolidMesh {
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

/** A board as it's seen from the front of its piece: its outline in X and Z, and its nearest Y. */
export function silhouette(b: Board): { points: Vec2[]; y: number } {
  if (!b.cuts?.length && !b.u[1]) {
    const [x0, x1] = [b.at[0] + b.x[0], b.at[0] + b.x[1]];
    const [z0, z1] = b.z;
    return {
      points: [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ],
      y: b.at[1] + b.y[0],
    };
  }
  const { positions } = boardsMesh([b]);
  const all: Vec2[] = [];
  let y = Number.POSITIVE_INFINITY;
  for (let i = 0; i < positions.length; i += 3) {
    all.push([positions[i] as number, positions[i + 2] as number]);
    y = Math.min(y, positions[i + 1] as number);
  }
  all.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = (list: Vec2[]) => {
    const out: Vec2[] = [];
    for (const p of list) {
      for (;;) {
        const [a, c] = [out.at(-2), out.at(-1)];
        if (!a || !c) break;
        if ((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]) > 1e-6) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return { points: [...half(all), ...half(all.toReversed())], y };
}
