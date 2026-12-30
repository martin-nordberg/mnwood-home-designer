// Copied from Emmenwood Designer, src/render/viewCube.ts at 9e81b76.
/**
 * The view cube: a unit cube turned with the camera, its faces labeled by
 * standard view. Each face is the one a standard view looks at, so clicking it picks that view.
 */

import { Vector3 } from "three";
import { STANDARD_VIEWS, type StandardView, viewBasis } from "./views.ts";

type V3 = [number, number, number];

const UP = new Vector3(0, 0, 1);

export interface CubeFace {
  kind: StandardView;
  /** Corners on screen (x right, y down), for a cube of half-size 1. */
  points: [number, number][];
  center: [number, number];
  /** How squarely the face looks at the viewer: 1 head-on, 0 edge-on. */
  facing: number;
}

/** The visible faces for a camera basis, back to front. */
export function cubeFaces(b: { right: V3; up: V3; dir: V3 }, turn = 0): CubeFace[] {
  const right = new Vector3(...b.right);
  const up = new Vector3(...b.up);
  const toViewer = new Vector3(...b.dir).negate();
  const screen = (p: Vector3): [number, number] => [p.dot(right), -p.dot(up)];
  const faces: CubeFace[] = [];
  for (const kind of STANDARD_VIEWS) {
    // The face a view looks at faces against its direction.
    const n = viewBasis(kind, turn).dir.clone().negate();
    const facing = n.dot(toViewer);
    if (facing < 0.02) continue;
    // Two axes along its sides.
    const u = Math.abs(n.z) > 0.5 ? new Vector3(Math.cos(turn), Math.sin(turn), 0) : UP;
    const v = new Vector3().crossVectors(n, u);
    const corners = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ].map(([a = 0, c = 0]) => screen(n.clone().addScaledVector(u, a).addScaledVector(v, c)));
    faces.push({ kind, points: corners, center: screen(n), facing });
  }
  return faces.sort((a, c) => a.facing - c.facing);
}
