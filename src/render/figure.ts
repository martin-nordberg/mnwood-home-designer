/** A person 5′ 8″ tall, for scale [FIX-08]: a flat shape that turns to face each view. */

import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Shape,
  ShapeUtils,
  Vector2,
} from "three";
import type { LinePart } from "../outputs/hiddenLines.ts";

export const TALL = 68;

/** The right half from the feet up: across and up, in inches. The points are joined by curves. */
const HALF: [number, number][] = [
  [0.6, 31],
  [1.4, 16],
  [1.6, 3],
  [1.3, 0.6],
  [6.6, 0],
  [6.4, 1.6],
  [4.8, 4],
  [5.4, 17],
  [6.9, 33],
  [6.7, 40],
  [6, 45],
  [7.4, 39],
  [8.1, 32],
  [8.4, 29.4],
  [9.6, 28.6],
  [10.1, 31.5],
  [9.7, 40],
  [9.6, 48],
  [8.9, 53.6],
  [6.6, 55.8],
  [2.9, 57],
  [2.3, 58.6],
  [3.6, 60.6],
  [4.1, 63.4],
  [3.3, 66.6],
  [0, TALL],
];

/** Counter-clockwise, all round. */
export function figureOutline(): [number, number][] {
  const half = new Shape();
  half.moveTo(HALF[0]?.[0] ?? 0, HALF[0]?.[1] ?? 0);
  half.splineThru(HALF.slice(1).map(([x, z]) => new Vector2(x, z)));
  const right = half
    .getPoints(3)
    .map((p): [number, number] => [Math.max(0.3, p.x), Math.max(0, p.y)]);
  right[right.length - 1] = [0, TALL];
  const left = right
    .slice(0, -1)
    .reverse()
    .map(([x, z]): [number, number] => [-x, z]);
  return [...right, ...left];
}

export class Figure {
  readonly group = new Group();
  readonly mesh: Mesh;
  private readonly faces: Float32Array<ArrayBuffer>;
  private readonly edges: Float32Array<ArrayBuffer>;
  private readonly fill = new MeshBasicMaterial({ color: "#5f7f9e", side: DoubleSide });
  private readonly ink = new LineBasicMaterial({ color: "#26394d" });

  constructor() {
    const ring = figureOutline();
    const points = ring.map(([x, z]) => new Vector2(x, z));
    const at = (i: number) => [ring[i]?.[0] ?? 0, 0, ring[i]?.[1] ?? 0];
    this.faces = new Float32Array(ShapeUtils.triangulateShape(points, []).flat().flatMap(at));
    this.edges = new Float32Array(ring.flatMap((_, i) => [...at(i), ...at((i + 1) % ring.length)]));
    const make = (v: Float32Array<ArrayBuffer>) =>
      new BufferGeometry().setAttribute("position", new BufferAttribute(v, 3));
    this.mesh = new Mesh(make(this.faces), this.fill);
    const lines = new LineSegments(make(this.edges), this.ink);
    lines.raycast = () => {};
    this.group.add(this.mesh, lines);
    this.group.visible = false;
  }

  put(at: { x: number; y: number; z: number } | undefined): void {
    this.group.visible = !!at;
    if (at) this.group.position.set(at.x, at.y, at.z);
    this.group.updateMatrixWorld(true);
  }

  /** Turns to someone who looks this way. From straight above there's nothing to see. */
  face(dir: { x: number; y: number }): void {
    if (Math.hypot(dir.x, dir.y) < 1e-3) return;
    this.group.rotation.z = Math.atan2(-dir.x, dir.y);
    this.group.updateMatrixWorld(true);
  }

  /** For an elevation on paper [OUT-01]. */
  part(): LinePart | undefined {
    if (!this.group.visible) return undefined;
    return {
      positions: this.faces,
      edges: this.edges,
      matrix: this.group.matrixWorld.toArray(),
    };
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.group.children[1] as LineSegments).geometry.dispose();
    this.fill.dispose();
    this.ink.dispose();
  }
}
