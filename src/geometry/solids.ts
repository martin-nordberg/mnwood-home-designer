/**
 * Makes meshes from descriptions of solids (design §7.4, §9). A description says everything, so
 * its text is the key it's cached by, and pieces that look the same share one mesh.
 */

import { type Board, boardsMesh } from "./boards.ts";
import { withArena } from "./kernel/arena.ts";
import type { Kernel, MeshData, Vec2, Vec3 } from "./kernel/interface.ts";
import { type LandSpec, landHeight } from "./land.ts";
import { belowRoof } from "./roofs/mesh.ts";
import type { P3 } from "./roofs/solve.ts";
import { type Sweep, sweepMesh } from "./sweep.ts";
import { type Turned, turnedMesh } from "./turned.ts";

/** A roof, as far as the walls and ceilings under it are concerned, and other roofs. */
export interface RoofBody {
  /** Its surface: loops of corners for each face (see `RoofFace`). */
  faces: P3[][][];
  eave: number;
  top: number;
  /** The outside of the walls under it. */
  walls: Vec2[];
  /** The foot of the room under it. */
  rest: number;
  /** Measured straight down. */
  thickness: number;
}

/** One roof, cut where it meets others (design §8.4) [ROOF-03]. */
export interface RoofSolid {
  own: RoofBody;
  /** Roofs that keep the parts both would have, and the rooms under other roofs. */
  layers: RoofBody[];
  rooms: RoofBody[];
  /** Taller parts of the building, and chimneys. */
  cuts: { outline: Vec2[]; z: [number, number] }[];
  /** Only these strips of it, seen from above: the bars of a glass roof. */
  only?: Vec2[][];
}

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
  /** Faces that look along Y, and against it, if they're other surfaces. */
  sides?: [number, number];
  /**
   * Stands on edge: the outline is along X and up, and `z` is where it is across, along Y. For
   * the sides of stairs.
   */
  upright?: true;
  /** What stands under roofs: it can rise to them, and keep its own height where there is none. */
  under?: {
    roofs: RoofBody[];
    rises: boolean;
    keeps: boolean;
    /** The roof it stands on, for the walls of a dormer. */
    over?: RoofBody;
  };
  /**
   * What stands outdoors, over a lower roof beside it, is another surface: from the middle of the
   * wall to beyond its face, along Y, and above these roofs.
   */
  outside?: { y: [number, number]; roofs: RoofBody[]; slot: number }[];
  /**
   * Taken away. What's left shows the cutter's surface. With a `rise`, the top is an arch along X
   * that starts this far below it.
   */
  cuts?: { outline: Vec2[]; z: [number, number]; slot: number; rise?: number }[];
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
  /** Vaulted, up to the underside of these. Otherwise it only ends at them, as in an attic. */
  under?: { roofs: RoofBody[]; vaulted: boolean; keeps: boolean };
}

export interface SolidSpec {
  prisms: Prism[];
  ceiling?: CeilingSpec;
  /** Trim along the edges of a room. */
  sweeps?: Sweep[];
  boards?: Board[];
  turns?: Turned[];
  /** Part of the ground: only its surface. */
  land?: LandSpec;
  roof?: RoofSolid;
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
  if (spec.roof) parts.push(roof(k, spec.roof));
  if (spec.ceiling) parts.push(ceiling(k, spec.ceiling));
  if (spec.land) parts.push(ground(k, spec.land));
  if (spec.turns) parts.push(...spec.turns.map(turnedMesh));
  if (spec.boards) parts.push(boardsMesh(spec.boards));
  if (spec.sweeps) parts.push(...spec.sweeps.map(sweepMesh));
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
    let body = p.upright
      ? a.own(k.transform(flat, [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, p.z[1], 0, 1]))
      : flat;
    if (p.under) {
      const { roofs, rises, keeps } = p.under;
      const top = Math.max(p.z[1], ...roofs.map((r) => r.top + 1));
      const tall = rises ? block(p.outline, p.z[0], top - p.z[0], p.slot) : body;
      const covered = roofs.map((r) => {
        const space = a.own(k.tag(a.own(roomUnder(k, r, r.thickness - EMBED)), p.slot + 1));
        return a.own(k.intersect(tall, space));
      });
      body = a.own(k.union(keeps ? [body, ...covered] : covered));
      const { over } = p.under;
      if (over) body = a.own(k.subtract(body, [a.own(below(k, over, over.thickness - EMBED))]));
    }
    for (const { y, roofs, slot } of p.outside ?? []) {
      const xs = p.outline.flat().map((q) => q[0]);
      const [x0, x1] = [Math.min(...xs) - 1, Math.max(...xs) + 1];
      const [y0, y1] = [Math.min(...y), Math.max(...y)];
      const low = Math.min(...roofs.map((r) => r.eave));
      const high = Math.max(p.z[1], ...(p.under?.roofs ?? []).map((r) => r.top + 1));
      if (high - low < NEAR) continue;
      const ring: Vec2[] = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ];
      const air = a.own(
        k.subtract(
          block([ring], low, high - low, slot),
          roofs.map((r) => a.own(below(k, r, 0))),
        ),
      );
      const skin = a.own(k.tag(a.own(k.intersect(body, air)), slot + 1));
      const by = y[1] > y[0] ? SKIN : -SKIN;
      body = a.own(k.union([body, a.own(k.translate(skin, [0, by, 0]))]));
    }
    if (!p.cuts?.length) return k.toMesh(body);
    const tools = p.cuts.map((c) => {
      const box = block([c.outline], c.z[0], c.z[1] - c.z[0], c.slot);
      if (!c.rise) return box;
      const [xs, ys] = [c.outline.map((q) => q[0]), c.outline.map((q) => q[1])];
      const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
      const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
      const half = (x1 - x0) / 2;
      const r = (half * half + c.rise * c.rise) / (2 * c.rise);
      const middle = (x0 + x1) / 2;
      const ring: Vec2[] = [
        [x0, c.z[0]],
        [x1, c.z[0]],
      ];
      const n = Math.max(8, Math.ceil((x1 - x0) / 2.5));
      for (let i = n; i >= 0; i--) {
        const x = x0 + ((x1 - x0) * i) / n;
        ring.push([x, c.z[1] - r + Math.sqrt(Math.max(0, r * r - (x - middle) ** 2))]);
      }
      const flat = block([ring], 0, y1 - y0, c.slot);
      return a.own(k.transform(flat, [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, y1, 0, 1]));
    });
    return k.toMesh(a.own(k.subtract(body, tools)));
  });

/** Walls reach this far into the roof, so that no light shows between them. */
const EMBED = 0.25;
/** Siding over a lower roof stands out this far, so that it isn't lost in the wall. */
const SKIN = 0.03;
/** Ceilings hang this far under it. */
const LINING = 0.5;
const FAR = 1000;

/** Everything below a roof's surface, moved down. */
const below = (k: Kernel, r: RoofBody, down: number, deep = FAR) =>
  withArena(k, (a) => {
    const faces = r.faces.map((loops) => ({ edge: 0, speed: 1, loops }));
    return k.translate(a.own(belowRoof(k, faces, r.eave - deep + down)), [0, 0, -down]);
  });

/** The same, inside its walls and down to their foot. */
const roomUnder = (k: Kernel, r: RoofBody, down: number) =>
  withArena(k, (a) => {
    const walls = a.own(k.extrude([r.walls], r.top + 1 - r.rest));
    return k.intersect(a.own(below(k, r, down)), a.own(k.translate(walls, [0, 0, r.rest])));
  });

/** Slots: its top, its underside with everything that was cut, and its upright edges. */
function roof(k: Kernel, spec: RoofSolid): SolidMesh {
  const mesh = withArena(k, (a) => {
    /** With its thickness. The inside goes deeper, so that it's open at the bottom. */
    const layer = (r: RoofBody) =>
      a.own(
        k.subtract(a.own(k.tag(a.own(below(k, r, 0)), 1)), [
          a.own(k.tag(a.own(below(k, r, r.thickness, 2 * FAR)), 2)),
        ]),
      );
    const tools = [
      ...spec.layers.map(layer),
      ...spec.rooms.map((r) => a.own(roomUnder(k, r, r.thickness))),
      ...spec.cuts.map(({ outline, z }) =>
        a.own(k.translate(a.own(k.extrude([outline], z[1] - z[0])), [0, 0, z[0]])),
      ),
    ];
    const cut = a.own(k.subtract(layer(spec.own), tools));
    if (!spec.only) return k.toMesh(cut);
    const deep = spec.own.eave - FAR;
    const strips = spec.only.map((s) =>
      a.own(k.translate(a.own(k.extrude([s], 2 * FAR)), [0, 0, deep])),
    );
    const bars = a.own(k.tag(a.own(k.union(strips)), 2));
    return k.toMesh(a.own(k.intersect(cut, bars)));
  });
  const out = part(mesh, { outline: [], z: [0, 0], slot: -1 }, []);
  for (let i = 0; i < out.slots.length; i++)
    if (out.slots[i] === 0 && Math.abs(out.normals[i * 3 + 2] as number) < 0.01) out.slots[i] = 2;
  return out;
}

/** The ground is seen from above, and has no lines of its own. */
function ground(k: Kernel, { land, add, less, lift, step, down }: LandSpec): SolidMesh {
  const mesh = withArena(k, (a) => {
    const block = (o: Vec2[], z: number, h: number) =>
      a.own(k.translate(a.own(k.extrude([o], h)), [0, 0, z]));
    const all = a.own(k.union(add.map((o) => block(o, 0, 1))));
    const left = a.own(
      k.subtract(
        all,
        less.map((o) => block(o, -1, 3)),
      ),
    );
    if (!land.parts.length && down === undefined)
      return k.toMesh(a.own(k.translate(left, [0, 0, land.base + lift - 1])));
    return k.toMesh(
      a.own(
        k.drape(left, land.parts.length ? step : 1e6, (x, y, z) =>
          down !== undefined && z < 0.5 ? down - z : landHeight(land, x, y) + lift - 1,
        ),
      ),
    );
  });
  const { positions: xyz, indices } = mesh;
  const positions: number[] = [];
  const normals: number[] = [];
  const slots: number[] = [];
  for (let t = 0; t < indices.length; t += 3) {
    const [p, q, r] = [0, 1, 2].map((j) => {
      const i = (indices[t + j] as number) * 3;
      return [xyz[i], xyz[i + 1], xyz[i + 2]] as unknown as Vec3;
    }) as [Vec3, Vec3, Vec3];
    const [e, f] = [q, r].map((v) => [v[0] - p[0], v[1] - p[1], v[2] - p[2]]) as [
      number[],
      number[],
    ];
    const cross = (i: number, j: number) =>
      (e[i] as number) * (f[j] as number) - (e[j] as number) * (f[i] as number);
    const n = [cross(1, 2), cross(2, 0), cross(0, 1)] as [number, number, number];
    const l = Math.hypot(...n);
    if (l < 1e-9) continue;
    const top = n[2] / l > 1e-3;
    if (!top && down === undefined) continue;
    positions.push(...p, ...q, ...r);
    for (let j = 0; j < 3; j++) {
      normals.push(n[0] / l, n[1] / l, n[2] / l);
      slots.push(top ? 0 : 1);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    slots: new Uint8Array(slots),
    edges: new Float32Array(),
  };
}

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
    if (c.under) {
      const { roofs, vaulted, keeps } = c.under;
      const top = Math.max(c.z, ...roofs.map((r) => r.top + 1));
      const tall = vaulted ? a.own(k.extrude(c.outline, top)) : air;
      const under = roofs.map((r) =>
        a.own(k.intersect(tall, a.own(roomUnder(k, r, r.thickness + LINING)))),
      );
      air = a.own(k.union(keeps ? [air, ...under] : under));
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
      else if (p.sides && Math.abs(n[1]) > 0.5) slot = p.sides[n[1] > 0 ? 0 : 1];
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
