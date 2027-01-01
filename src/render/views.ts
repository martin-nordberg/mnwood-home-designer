// Copied from Emmenwood Designer, src/render/views.ts at 9e81b76, and changed.
/**
 * View math for orthographic and perspective viewports. Pure functions over
 * Three.js vectors, so they can be unit-tested without a GPU.
 *
 * World is right-handed, Z up. The model's front faces −Y (the viewer stands at −Y looking +Y).
 */

import { type Box3, Matrix4, Quaternion, Vector3 } from "three";

export type StandardView = "front" | "back" | "left" | "right" | "top" | "bottom";
/** A plan is looked at from above, but is a drawing of one level, not a view of the roof. */
/** A wall is seen from inside its room, square to it [VIEW-03]. */
export type ViewKind = StandardView | "plan" | "iso" | "free" | "wall";
/** Those that always look the same way. */
export type FixedView = Exclude<ViewKind, "free" | "wall">;

export const VIEW_LABELS: Record<ViewKind, string> = {
  plan: "Plan",
  front: "Front",
  back: "Back",
  left: "Left",
  right: "Right",
  iso: "Iso",
  top: "From above",
  bottom: "Underside",
  free: "3-D",
  wall: "Interior",
};

export const STANDARD_VIEWS: readonly StandardView[] = [
  "front",
  "back",
  "left",
  "right",
  "top",
  "bottom",
];

/** Drawn square to the axes, and sharing one frame. */
export function isStandard(kind: ViewKind): kind is StandardView | "plan" {
  return kind === "plan" || (STANDARD_VIEWS as readonly string[]).includes(kind);
}

/** A camera orientation: looking along `dir`, with `up` and `right` spanning the screen. */
export interface Basis {
  dir: Vector3;
  up: Vector3;
  right: Vector3;
}

/** Where a view is looking and how zoomed: the drafting frame. */
export interface Frame {
  center: Vector3;
  /** World units per CSS pixel. */
  unitsPerPx: number;
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

function basis(dir: Vector3, up: Vector3): Basis {
  const d = dir.clone().normalize();
  const right = new Vector3().crossVectors(d, up).normalize();
  const u = new Vector3().crossVectors(right, d).normalize();
  return { dir: d, up: u, right };
}

/** Third-angle iso from the front-right-top corner. */
const ISO_DIR = new Vector3(-1, 1, -1);

/** The elevations of a building that's turned by an angle stand square to it [VIEW-02]. */
/** Looks along the level this way. */
export const levelBasis = (dir: Vector3): Basis => basis(dir, Z);

export function viewBasis(kind: FixedView, turn = 0): Basis {
  const b = straight(kind);
  if (!turn || !isElevation(kind)) return b;
  const by = (v: Vector3) => v.applyAxisAngle(Z, turn);
  return { dir: by(b.dir), up: b.up, right: by(b.right) };
}

export const isElevation = (kind: ViewKind) => isStandard(kind) && !FLAT.includes(kind);
const FLAT: readonly ViewKind[] = ["plan", "top", "bottom"];

function straight(kind: FixedView): Basis {
  switch (kind) {
    case "front":
      return basis(Y.clone(), Z);
    case "back":
      return basis(Y.clone().negate(), Z);
    case "right":
      return basis(X.clone().negate(), Z);
    case "left":
      return basis(X.clone(), Z);
    case "plan":
    case "top":
      return basis(Z.clone().negate(), Y);
    case "bottom":
      return basis(Z.clone(), Y);
    case "iso":
      return basis(ISO_DIR.clone(), Z);
  }
}

/** Camera quaternion for a basis (a Three.js camera looks down its local −Z). */
export function basisToQuaternion(b: Basis): Quaternion {
  const m = new Matrix4().makeBasis(b.right, b.up, b.dir.clone().negate());
  return new Quaternion().setFromRotationMatrix(m);
}

export function quaternionToBasis(q: Quaternion): Basis {
  const right = new Vector3(1, 0, 0).applyQuaternion(q);
  const up = new Vector3(0, 1, 0).applyQuaternion(q);
  const dir = new Vector3(0, 0, -1).applyQuaternion(q);
  return { dir, up, right };
}

/**
 * Pan by a pointer movement in CSS pixels (x right, y down). The content follows the pointer.
 * Only the frame's components along the view's right and up axes change, so standard views
 * sharing a frame stay aligned on their shared axes.
 */
export function pan(frame: Frame, b: Basis, dxPx: number, dyPx: number): Frame {
  const c = frame.center
    .clone()
    .addScaledVector(b.right, -dxPx * frame.unitsPerPx)
    .addScaledVector(b.up, dyPx * frame.unitsPerPx);
  return { center: c, unitsPerPx: frame.unitsPerPx };
}

/**
 * Zoom by `factor` (> 1 zooms out) keeping the world point under `anchor` fixed on screen.
 * `anchor` is in CSS pixels from the viewport center (x right, y down).
 */
export function zoomAt(
  frame: Frame,
  b: Basis,
  factor: number,
  anchor: { x: number; y: number },
): Frame {
  const upp = frame.unitsPerPx;
  const next = upp * factor;
  const p = frame.center
    .clone()
    .addScaledVector(b.right, anchor.x * upp)
    .addScaledVector(b.up, -anchor.y * upp);
  const center = p
    .addScaledVector(b.right, -anchor.x * next)
    .addScaledVector(b.up, anchor.y * next);
  return { center, unitsPerPx: next };
}

/** World point under a pixel offset from the viewport center, on the plane through the center. */
export function worldAt(frame: Frame, b: Basis, anchor: { x: number; y: number }): Vector3 {
  return frame.center
    .clone()
    .addScaledVector(b.right, anchor.x * frame.unitsPerPx)
    .addScaledVector(b.up, -anchor.y * frame.unitsPerPx);
}

/**
 * Orbit around `pivot`: yaw about world Z, then pitch about the view's right axis.
 * Returns the new frame center and orientation; pitch stops short of looking straight down/up.
 */
export function orbit(
  frame: Frame,
  q: Quaternion,
  pivot: Vector3,
  yaw: number,
  pitch: number,
): { frame: Frame; q: Quaternion } {
  const b = quaternionToBasis(q);
  // Clamp pitch so the view direction never passes through vertical.
  const elevation = Math.asin(Math.max(-1, Math.min(1, -b.dir.z)));
  const limit = Math.PI / 2 - 0.01;
  const clampedPitch = Math.max(-limit - elevation, Math.min(limit - elevation, pitch));
  const r = new Quaternion()
    .setFromAxisAngle(Z, yaw)
    .multiply(new Quaternion().setFromAxisAngle(b.right, -clampedPitch));
  const center = frame.center.clone().sub(pivot).applyQuaternion(r).add(pivot);
  return { frame: { center, unitsPerPx: frame.unitsPerPx }, q: r.multiply(q).normalize() };
}

/** Frame that fits `box` in a viewport of `width` × `height` CSS pixels, with a margin. */
export function fitFrame(box: Box3, b: Basis, width: number, height: number, margin = 1.15): Frame {
  const corners: Vector3[] = [];
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) corners.push(new Vector3(x, y, z));
  let minR = Infinity;
  let maxR = -Infinity;
  let minU = Infinity;
  let maxU = -Infinity;
  for (const c of corners) {
    const r = c.dot(b.right);
    const u = c.dot(b.up);
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
  }
  const unitsPerPx =
    Math.max((maxR - minR) / Math.max(1, width), (maxU - minU) / Math.max(1, height), 1e-6) *
    margin;
  return { center: box.getCenter(new Vector3()), unitsPerPx };
}

// ---- Perspective ---------------------------------------------------------------------

/**
 * Perspective viewing distance: the eye's distance from the view center, in model diameters
 * (the visible model's bounding sphere). Closer means stronger perspective. The frame's
 * `unitsPerPx` holds on the plane through the center, so changing the distance keeps that plane
 * the same size on screen (a dolly zoom) and zooming keeps the eye where it is.
 */
export const VIEW_DISTANCES: readonly { label: string; value: number }[] = [
  { label: "From the yard", value: 1 },
  { label: "From the street", value: 2.5 },
  { label: "From far off", value: 5 },
];
export const DEFAULT_DISTANCE = 2.5;
export const MIN_DISTANCE = 0.75;
export const MAX_DISTANCE = 10;
/** One `[` or `]` press: a factor of √2. */
export const DISTANCE_STEP = Math.SQRT2;

export function clampDistance(d: number): number {
  return Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, d));
}

/** The eye's distance from the view center in world units, for a model of `radius`. */
export function eyeDistance(distance: number, radius: number): number {
  return clampDistance(distance) * 2 * Math.max(radius, 1e-3);
}

/** Vertical field of view (degrees) that shows `halfHeight` units at `eye` units away. */
export function fieldOfView(halfHeight: number, eye: number): number {
  return (2 * Math.atan(halfHeight / Math.max(eye, 1e-9)) * 180) / Math.PI;
}

/**
 * How much bigger than its center-plane size the box can look from `eye` units away: its
 * nearest corner's depth toward the eye sets it. A perspective fit scales its frame by this.
 */
export function perspectiveFitScale(box: Box3, b: Basis, center: Vector3, eye: number): number {
  let near = 0;
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z])
        near = Math.max(near, -new Vector3(x, y, z).sub(center).dot(b.dir));
  return eye / Math.max(eye - near, eye * 0.25);
}

/**
 * The frame that fits a box seen in perspective from `reach` away, as it really looks from there.
 * The eye moves sideways to have it in the middle, and up or down only if it may.
 */
export function fitAround(
  box: Box3,
  b: Basis,
  from: Vector3,
  reach: number,
  width: number,
  height: number,
  lift: boolean,
  margin = 1.14,
): Frame {
  const center = from.clone();
  let unitsPerPx = 1;
  for (let round = 0; round < 4; round++) {
    const [r, u] = [
      [Infinity, -Infinity],
      [Infinity, -Infinity],
    ] as [[number, number], [number, number]];
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          const p = new Vector3(x, y, z).sub(center);
          const k = reach / Math.max(reach * 0.1, reach + p.dot(b.dir));
          const [px, pu] = [p.dot(b.right) * k, p.dot(b.up) * k];
          r[0] = Math.min(r[0], px);
          r[1] = Math.max(r[1], px);
          u[0] = Math.min(u[0], pu);
          u[1] = Math.max(u[1], pu);
        }
    const high = lift ? u[1] - u[0] : 2 * Math.max(Math.abs(u[0]), Math.abs(u[1]));
    unitsPerPx = Math.max((r[1] - r[0]) / width, high / height, 1e-6) * margin;
    center.addScaledVector(b.right, (r[0] + r[1]) / 2);
    if (lift) center.addScaledVector(b.up, (u[0] + u[1]) / 2);
  }
  return { center, unitsPerPx };
}
