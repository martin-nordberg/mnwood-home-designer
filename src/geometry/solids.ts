/**
 * Makes meshes from descriptions of solids (design §7.4, §9). A description says everything, so
 * its text is the key it's cached by, and pieces that look the same share one mesh.
 */

import { withArena } from "./kernel/arena.ts";
import type { Kernel, MeshData, Vec2, Vec3 } from "./kernel/interface.ts";

/** An upright block with a flat top and bottom. */
export interface Prism {
  /** The outline, counter-clockwise, and any holes in it, clockwise. */
  outline: Vec2[][];
  z: [number, number];
  /** Which of the piece's surfaces it is, from 0. */
  slot: number;
  /** Upright faces that are another surface: those along these lines. */
  faces?: { line: [Vec2, Vec2]; slot: number }[];
  /** The top, if it's another surface. */
  top?: number;
  /**
   * Stands on edge: the outline is along X and up, and `z` is where it is across, along Y. For
   * the sides of stairs.
   */
  upright?: true;
  /** Taken away. What's left shows the cutter's surface. */
  cuts?: { outline: Vec2[]; z: [number, number]; slot: number }[];
}

/** A ceiling: only its surface, seen from below. From above one looks into the room. */
export interface CeilingSpec {
  /** The room, as for a prism. */
  outline: Vec2[][];
  /** Its height, at the top of an arch. */
  z: number;
  /** A barrel vault along X, between these, whose sides are lower by the rise. */
  arch?: { y: [number, number]; rise: number };
  /** What's open to the level above. */
  less?: Vec2[][][];
}

export interface SolidSpec {
  prisms: Prism[];
  ceiling?: CeilingSpec;
  /** The lines to draw, instead of one at every edge: closed loops of points. */
  loops?: Vec3[][];
  /** Places along X where it goes on into the next piece: no edge and no end is drawn there. */
  seams?: number[];
}

export interface SolidMesh {
  /** Three vertices for each triangle, with flat normals. */
  positions: Float32Array;
  normals: Float32Array;
  slots: Uint8Array;
  /** Two points for each line. */
  edges: Float32Array;
}

const NEAR = 0.01;
/** Faces that meet at less than about 20° have no line between them. */
const FLAT = Math.cos((20 * Math.PI) / 180);

export function buildSolid(k: Kernel, spec: SolidSpec): SolidMesh {
  const parts = spec.prisms.flatMap((p) => {
    const height = p.z[1] - p.z[0];
    if (height < NEAR || (p.outline[0]?.length ?? 0) < 3) return [];
    return [part(prismMesh(k, p, height), p, spec.seams ?? [])];
  });
  if (spec.ceiling) parts.push(ceiling(k, spec.ceiling));
  const joined = <A extends Float32Array | Uint8Array>(
    make: new (n: number) => A,
    get: (p: SolidMesh) => A,
  ): A => {
    const out = new make(parts.reduce((n, p) => n + get(p).length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(get(p), at);
      at += get(p).length;
    }
    return out;
  };
  return {
    positions: joined(Float32Array, (p) => p.positions),
    normals: joined(Float32Array, (p) => p.normals),
    slots: joined(Uint8Array, (p) => p.slots),
    edges: spec.loops
      ? new Float32Array(
          spec.loops.flatMap((loop) =>
            loop.flatMap((p, i) => [...p, ...(loop[(i + 1) % loop.length] as Vec3)]),
          ),
        )
      : joined(Float32Array, (p) => p.edges),
  };
}

/** Tags are slots plus one: 0 means "none". */
const prismMesh = (k: Kernel, p: Prism, height: number): MeshData =>
  withArena(k, (a) => {
    const block = (outline: readonly (readonly Vec2[])[], z: number, h: number, slot: number) =>
      a.own(k.tag(a.own(k.translate(a.own(k.extrude(outline, h)), [0, 0, z])), slot + 1));
    const flat = block(p.outline, p.upright ? 0 : p.z[0], height, p.slot);
    const body = p.upright
      ? a.own(k.transform(flat, [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, p.z[1], 0, 1]))
      : flat;
    if (!p.cuts?.length) return k.toMesh(body);
    const tools = p.cuts.map((c) => block([c.outline], c.z[0], c.z[1] - c.z[0], c.slot));
    return k.toMesh(a.own(k.subtract(body, tools)));
  });

const ARCH_STEPS = 24;

function ceiling(k: Kernel, c: CeilingSpec): SolidMesh {
  const mesh = withArena(k, (a) => {
    // The room's air, up to the ceiling. Its top is what's wanted.
    let air = a.own(k.extrude(c.outline, c.z));
    if (c.arch) {
      const { y, rise } = c.arch;
      const half = (y[1] - y[0]) / 2;
      const r = (half * half + rise * rise) / (2 * rise);
      const most = Math.asin(Math.min(1, half / r));
      const bow = Array.from({ length: ARCH_STEPS + 1 }, (_, i): Vec2 => {
        const t = most * (1 - (2 * i) / ARCH_STEPS);
        return [y[0] + half + r * Math.sin(t), c.z - r + r * Math.cos(t)];
      });
      const xs = c.outline.flat().map((p) => p[0]);
      const [x0, x1] = [Math.min(...xs) - 1, Math.max(...xs) + 1];
      const profile: Vec2[] = [[y[0], -1], [y[1], -1], ...bow];
      const along = a.own(k.extrude([profile], x1 - x0));
      const vault = a.own(k.transform(along, [0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x0, 0, 0, 1]));
      air = a.own(k.intersect(air, vault));
    }
    if (c.less?.length) {
      const holes = c.less.map((o) => a.own(k.translate(a.own(k.extrude(o, c.z + 2)), [0, 0, -1])));
      air = a.own(k.subtract(air, holes));
    }
    return k.toMesh(air);
  });
  return facingDown(mesh);
}

/** The tops of a solid, turned over. */
function facingDown({ positions: xyz, indices }: MeshData): SolidMesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const get = (i: number, axis: number) => xyz[i * 3 + axis] as number;
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => indices[t + j] as number) as [number, number, number];
    const [e, f] = [b, c].map((i) => [0, 1, 2].map((x) => get(i, x) - get(a, x))) as [
      number[],
      number[],
    ];
    const n = [1, 2, 0].map((x, i) => {
      const y = [2, 0, 1][i] as number;
      return (e[x] as number) * (f[y] as number) - (e[y] as number) * (f[x] as number);
    }) as [number, number, number];
    const l = Math.hypot(...n) || 1;
    if (n[2] / l < 0.02) continue;
    for (const i of [a, c, b]) {
      positions.push(get(i, 0), get(i, 1), get(i, 2));
      normals.push(-n[0] / l, -n[1] / l, -n[2] / l);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    slots: new Uint8Array(positions.length / 3),
    edges: new Float32Array(),
  };
}

/** Flat triangles, each with its surface, and the lines where they meet at an angle. */
function part(mesh: MeshData, p: Prism, seams: readonly number[]): SolidMesh {
  const { positions: xyz } = mesh;
  // An end that's in the next piece can't be seen, but would show through at its rim.
  const at = (i: number) => xyz[i * 3] as number;
  const hidden = (t: number) =>
    seams.some((x) =>
      [0, 1, 2].every((j) => Math.abs(at(mesh.indices[t * 3 + j] as number) - x) < NEAR),
    );
  const kept = Array.from(mesh.tags.keys()).filter((t) => !seams.length || !hidden(t));
  const indices = kept.flatMap((t) => [...mesh.indices.subarray(t * 3, t * 3 + 3)]);
  const tags = kept.map((t) => mesh.tags[t] as number);
  const count = indices.length / 3;
  const positions = new Float32Array(count * 9);
  const normals = new Float32Array(count * 9);
  const slots = new Uint8Array(count * 3);
  const get = (i: number, axis: number) => xyz[i * 3 + axis] as number;
  const facing: [number, number, number][] = [];
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [0, 1, 2].map((i) => indices[t * 3 + i] as number) as [
      number,
      number,
      number,
    ];
    const e = [0, 1, 2].map((x) => get(b, x) - get(a, x)) as [number, number, number];
    const f = [0, 1, 2].map((x) => get(c, x) - get(a, x)) as [number, number, number];
    const n: [number, number, number] = [
      e[1] * f[2] - e[2] * f[1],
      e[2] * f[0] - e[0] * f[2],
      e[0] * f[1] - e[1] * f[0],
    ];
    const l = Math.hypot(...n) || 1;
    for (let x = 0; x < 3; x++) n[x] = (n[x] as number) / l;
    facing.push(n);
    let slot = (tags[t] as number) - 1;
    if (slot === p.slot) {
      if (p.top !== undefined && n[2] > 0.99) slot = p.top;
      else if (Math.abs(n[2]) < 0.01)
        slot =
          p.faces?.find(({ line }) =>
            [a, b, c].every((i) => offLine(line, get(i, 0), get(i, 1)) < NEAR),
          )?.slot ?? slot;
    }
    [a, b, c].forEach((i, j) => {
      const at = t * 9 + j * 3;
      for (let x = 0; x < 3; x++) {
        positions[at + x] = get(i, x);
        normals[at + x] = n[x] as number;
      }
      slots[t * 3 + j] = Math.max(0, slot);
    });
  }
  const edges: number[] = [];
  const open = new Map<number, number>();
  const vertices = xyz.length / 3;
  for (let t = 0; t < count; t++)
    for (let j = 0; j < 3; j++) {
      const a = indices[t * 3 + j] as number;
      const b = indices[t * 3 + ((j + 1) % 3)] as number;
      const back = open.get(b * vertices + a);
      if (back === undefined) {
        open.set(a * vertices + b, t);
        continue;
      }
      const [m, n] = [facing[t], facing[back]] as [number[], number[]];
      if (
        (m[0] as number) * (n[0] as number) +
          (m[1] as number) * (n[1] as number) +
          (m[2] as number) * (n[2] as number) >
        FLAT
      )
        continue;
      if (seams.some((x) => Math.abs(get(a, 0) - x) < NEAR && Math.abs(get(b, 0) - x) < NEAR))
        continue;
      for (const i of [a, b]) edges.push(get(i, 0), get(i, 1), get(i, 2));
    }
  return { positions, normals, slots, edges: new Float32Array(edges) };
}

function offLine([a, b]: [Vec2, Vec2], x: number, y: number): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  return Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / (Math.hypot(dx, dy) || 1);
}
