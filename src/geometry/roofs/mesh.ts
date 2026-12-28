/** Triangle meshes and solids from solved roofs (design §8.4). */

import type { Kernel, MeshData, Solid, Vec2 } from "../kernel/interface.ts";
import type { P3, RoofFace } from "./solve.ts";

/** A face's loops, flattened along the axis it faces most, counter-clockwise from outside. */
function flatten(face: RoofFace): Vec2[][] {
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (const l of face.loops)
    for (let i = 0; i < l.length; i++) {
      const p = l[i] as P3;
      const q = l[(i + 1) % l.length] as P3;
      nx += (p[1] - q[1]) * (p[2] + q[2]);
      ny += (p[2] - q[2]) * (p[0] + q[0]);
      nz += (p[0] - q[0]) * (p[1] + q[1]);
    }
  const big = Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz));
  return face.loops.map((l) =>
    l.map((p): Vec2 => {
      if (big === Math.abs(nz)) return nz > 0 ? [p[0], p[1]] : [p[1], p[0]];
      if (big === Math.abs(nx)) return nx > 0 ? [p[1], p[2]] : [p[2], p[1]];
      return ny > 0 ? [p[2], p[0]] : [p[0], p[2]];
    }),
  );
}

/** Triangles for each face, with the face's number as tag. Corners aren't shared between faces. */
export function facesToMesh(k: Kernel, faces: readonly RoofFace[]): MeshData {
  const positions: number[] = [];
  const indices: number[] = [];
  const tags: number[] = [];
  faces.forEach((f, n) => {
    const start = positions.length / 3;
    for (const p of f.loops.flat()) positions.push(p[0], p[1], p[2]);
    const tri = k.triangulate(flatten(f));
    for (const i of tri) indices.push(start + i);
    for (let i = 0; i < tri.length; i += 3) tags.push(n);
  });
  return {
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices),
    tags: new Uint16Array(tags),
  };
}

/** Everything below a roof's surface, down to `bottom`, as one solid. */
export function belowRoof(k: Kernel, faces: readonly RoofFace[], bottom: number): Solid {
  const positions: number[] = [];
  const indices: number[] = [];
  const ids = new Map<string, number>();
  const vertex = (p: P3) => {
    const key = p.join();
    let i = ids.get(key);
    if (i === undefined) {
      i = positions.length / 3;
      ids.set(key, i);
      positions.push(p[0], p[1], p[2]);
    }
    return i;
  };
  // Sides used once are the bottom of the outline; the skirt hangs from them.
  const once = new Map<string, [P3, P3]>();
  for (const f of faces) {
    const flat = f.loops.flat();
    for (const i of k.triangulate(flatten(f))) indices.push(vertex(flat[i] as P3));
    for (const l of f.loops)
      for (let i = 0; i < l.length; i++) {
        const a = l[i] as P3;
        const b = l[(i + 1) % l.length] as P3;
        const back = `${vertex(b)},${vertex(a)}`;
        if (once.has(back)) once.delete(back);
        else once.set(`${vertex(a)},${vertex(b)}`, [a, b]);
      }
  }
  const down = (p: P3): P3 => [p[0], p[1], bottom];
  const next = new Map<number, P3>();
  const from = new Map<number, P3>();
  for (const [a, b] of once.values()) {
    const [ia, ib, ic, id] = [vertex(a), vertex(b), vertex(down(b)), vertex(down(a))];
    indices.push(id, ic, ib, id, ib, ia);
    next.set(ia, b);
    from.set(ia, a);
  }
  // The floor, as loops walked backward so that it faces down.
  const loops: P3[][] = [];
  while (next.size) {
    const first = next.keys().next().value as number;
    const loop: P3[] = [];
    let at: number | undefined = first;
    while (at !== undefined && next.has(at)) {
      loop.push(down(from.get(at) as P3));
      const b: P3 = next.get(at) as P3;
      next.delete(at);
      at = vertex(b);
    }
    loops.push(loop);
  }
  const points = loops.flat();
  const tri = k.triangulate(loops.map((l) => l.map((p) => [p[0], p[1]] as const)));
  for (let i = 0; i < tri.length; i += 3)
    for (const j of [2, 1, 0]) indices.push(vertex(points[tri[i + j] as number] as P3));
  return k.fromMesh({
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices),
  });
}
