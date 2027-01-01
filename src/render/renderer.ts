// Copied from Emmenwood Designer, src/render/renderer.ts at 9e81b76, and changed.
/**
 * The viewport renderer: one WebGL
 * canvas drawing several scissored viewports, rendered on demand. Standard views are always
 * orthographic and share one drafting frame, so panning or zooming one keeps the others aligned
 * on their shared axes; iso and orbited ("free") views keep their own frame, follow zoom-to-fit
 * only, and can be drawn in perspective from a chosen viewing distance (views.ts).
 *
 * Scene content is added by others: `world` holds the buildings and `overlay`
 * holds handles and previews.
 */

import {
  AmbientLight,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  type Intersection,
  LineBasicMaterial,
  LineSegments,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  type Quaternion,
  Raycaster,
  Scene,
  Sphere,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { SavedView, ViewLook } from "../model/types.ts";
import { groundLines } from "./groundGrid.ts";
import { LAYOUT_VIEWS, type Layout, layoutRects, type Rect } from "./layout.ts";
import { PAPER } from "./strokes.ts";
import {
  type Basis,
  basisToQuaternion,
  clampDistance,
  DEFAULT_DISTANCE,
  DISTANCE_STEP,
  eyeDistance,
  type FixedView,
  type Frame,
  fieldOfView,
  fitAround,
  fitFrame,
  isElevation,
  isStandard,
  levelBasis,
  orbit,
  pan,
  perspectiveFitScale,
  quaternionToBasis,
  type ViewKind,
  viewBasis,
  worldAt,
  zoomAt,
} from "./views.ts";

export type { Layout, Rect };

export interface Viewport {
  id: number;
  kind: ViewKind;
  rect: Rect;
  /** Own frame, used by iso and free views, and those of walls. */
  own: Frame;
  q: Quaternion;
  /** Drawn in perspective; standard views ignore it and stay orthographic. */
  perspective: boolean;
  /** Perspective viewing distance, in model diameters (views.ts). */
  distance: number;
  /** The camera in use: `ortho`, or `persp` in a perspective view. */
  camera: OrthographicCamera | PerspectiveCamera;
  /** Seen from here while walking, instead of by its frame [VIEW-06]. `q` is the way one looks. */
  eye?: Vector3 | undefined;
  ortho: OrthographicCamera;
  persp: PerspectiveCamera;
}

/** Whether a viewport is drawn in perspective: only iso and free views can be. */
export function inPerspective(vp: Pick<Viewport, "kind" | "perspective">): boolean {
  return vp.perspective && !isStandard(vp.kind) && vp.kind !== "wall";
}

export interface FrameStats {
  fps: number;
  avgRenderMs: number;
  drawCalls: number;
  triangles: number;
}

/** Colors that follow the theme. */
export interface SceneColors {
  background: string;
  /** Between viewports. */
  gap: string;
  grid: string;
}

/** Room for a house, before anything is drawn. */
export const EMPTY_BOUNDS = new Box3(new Vector3(0, 0, 0), new Vector3(480, 360, 108));
const VIEW_ANIMATION_MS = 200;
const SKY = new Color("#bcd6ec");
const SHEET = new Color(PAPER);
/** Up and down, in degrees, while walking. */
const EYE_FOV = 62;
export const MIN_UNITS_PER_PX = 0.005;
export const MAX_UNITS_PER_PX = 50;

export class Renderer {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  /** The buildings. */
  readonly world = new Group();
  /** Handles, previews and guides. */
  readonly overlay = new Group();
  protected readonly raycaster = new Raycaster();
  protected viewports: Viewport[] = [];
  protected shared: Frame = { center: new Vector3(), unitsPerPx: 1 };
  /** The plan's own frame, in the coordinates of the building being edited. */
  protected plan: Frame = { center: new Vector3(240, 180, 0), unitsPerPx: 1 };
  protected layout: Layout = "single";
  private readonly background = new Color("#0f1a2b");
  private readonly gap = new Color("#24385a");
  protected width = 1;
  protected height = 1;
  private readonly grid = new LineSegments(new BufferGeometry(), new LineBasicMaterial());
  private gridShown = true;
  /** It would stick out of ground that slopes. */
  gridOn = true;
  /** Only the clean look has a grid. A sketch is on paper [VIEW-08]. */
  look: ViewLook = "clean";
  private gridHoles = "";
  private pending = false;
  /** The viewports the next frame draws; all of them when the scene or the layout changed. */
  private dirty = new Set<Viewport>();
  private allDirty = true;
  private readonly resizeObserver: ResizeObserver;
  private frames = 0;
  private renderMs = 0;
  private statsStart = performance.now();
  private continuousUntil = 0;
  private readonly viewListeners = new Set<(vps: readonly Viewport[]) => void>();
  private readonly cameraListeners = new Set<() => void>();
  private readonly beforeRender = new Set<() => void>();
  private readonly viewportListeners = new Set<(vp: Viewport) => void>();
  /** Model bounds for zoom to fit and the iso pivot. */
  bounds: () => Box3 = () => EMPTY_BOUNDS.clone();
  /** What a plan fits: the level being edited, in its building's coordinates. */
  planBounds: () => Box3 = () => EMPTY_BOUNDS.clone();
  /** What the elevations fit. */
  sideBounds: () => Box3 = () => this.bounds();
  /** The wall that's seen from inside. */
  wallBounds: () => Box3 = () => this.bounds();
  /** How the building is turned that the elevations are square to, in radians. */
  private turn = 0;
  onStats?: (s: FrameStats) => void;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly container: HTMLElement,
    options: { layout?: Layout; kinds?: ViewKind[] } = {},
  ) {
    // The canvas keeps its pixels between frames, so a frame draws only the viewports that
    // changed: orbiting the 3-D view leaves the other three as they are.
    this.renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); //
    this.renderer.setScissorTest(true);
    this.renderer.localClippingEnabled = true; // the edge lines at a section
    this.renderer.info.autoReset = false;

    this.scene.add(new AmbientLight(0xffffff, 1.1));
    const key = new DirectionalLight(0xffffff, 1.6);
    key.position.set(1, -2, 3);
    const fill = new DirectionalLight(0xffffff, 0.6);
    fill.position.set(-2, 1, 1);
    this.setGround(0);
    this.scene.add(key, fill, this.grid, this.world, this.overlay);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.setLayout(options.layout ?? "single", options.kinds);
    this.resize();
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.grid.geometry.dispose();
    this.grid.material.dispose();
    this.renderer.dispose();
  }

  setColors(colors: SceneColors): void {
    this.background.set(colors.background);
    this.gap.set(colors.gap);
    this.grid.material.color.set(colors.grid);
    this.requestRender();
  }

  // ---- Listeners --------------------------------------------------------------------------

  /** Layout, view kinds or viewport rectangles changed. */
  onViewsChange(fn: (vps: readonly Viewport[]) => void): () => void {
    this.viewListeners.add(fn);
    return () => this.viewListeners.delete(fn);
  }
  /** Any camera moved (for screen-space overlays). */
  onCameraChange(fn: () => void): () => void {
    this.cameraListeners.add(fn);
    return () => this.cameraListeners.delete(fn);
  }
  /** Called once per frame before drawing. */
  onBeforeRender(fn: () => void): () => void {
    this.beforeRender.add(fn);
    return () => this.beforeRender.delete(fn);
  }
  /** Called before each viewport is drawn, to set up what differs per view. */
  onViewport(fn: (vp: Viewport) => void): () => void {
    this.viewportListeners.add(fn);
    return () => this.viewportListeners.delete(fn);
  }
  private enterViewport(vp: Viewport): void {
    this.grid.visible = !vp.eye && this.gridShown && this.gridOn && this.look === "clean";
    for (const fn of this.viewportListeners) fn(vp);
  }
  protected viewsChanged(): void {
    for (const fn of this.viewListeners) fn(this.viewports);
    this.cameraChanged();
  }
  /** Cameras moved: those of `vps`, or any of them. */
  protected cameraChanged(vps?: readonly Viewport[]): void {
    for (const fn of this.cameraListeners) fn();
    this.requestRender(vps);
  }

  // ---- Layout and views -------------------------------------------------------------------

  /** Change the layout; `kinds` overrides the default view of each viewport. */
  setLayout(layout: Layout, kinds?: ViewKind[]): void {
    this.layout = layout;
    const defaults = LAYOUT_VIEWS[layout];
    const before = this.viewports;
    this.viewports = defaults.map((d, id) => {
      const kind = kinds?.[id] ?? d;
      const ortho = new OrthographicCamera();
      return {
        id,
        kind,
        rect: { x: 0, y: 0, width: 1, height: 1 },
        own: { center: this.shared.center.clone(), unitsPerPx: this.shared.unitsPerPx },
        q: basisToQuaternion(
          viewBasis(kind === "free" || kind === "wall" ? "iso" : kind, this.turn),
        ),
        // A viewport keeps its projection through layout changes.
        perspective: before[id]?.perspective ?? false,
        distance: before[id]?.distance ?? DEFAULT_DISTANCE,
        camera: ortho,
        ortho,
        persp: new PerspectiveCamera(),
      };
    });
    this.layoutRects();
    this.zoomToFit();
  }

  getLayout(): Layout {
    return this.layout;
  }

  getViewports(): readonly Viewport[] {
    return this.viewports;
  }

  /** Turns the elevations square to a building [VIEW-02]. */
  setTurn(turn: number): void {
    if (turn === this.turn) return;
    this.turn = turn;
    for (const vp of this.viewports)
      if (isElevation(vp.kind)) vp.q.copy(basisToQuaternion(viewBasis(vp.kind as "front", turn)));
    this.cameraChanged();
  }

  /** Switch a viewport to a standard view or iso, animated. */
  /** Looks square at a wall from inside its room [VIEW-03]. */
  setWall(vp: Viewport, dir: Vector3, fit = true): void {
    const q = basisToQuaternion(levelBasis(dir));
    if (vp.kind === "wall" && !fit && vp.q.angleTo(q) < 1e-6) return;
    vp.kind = "wall";
    vp.q.copy(q);
    if (fit) this.fitWall(vp);
    this.viewsChanged();
  }
  private fitWall(vp: Viewport): void {
    const { width, height } = vp.rect;
    const f = fitFrame(this.wallBounds(), this.basisOf(vp), width * 0.9, height * 0.8, 1);
    vp.own = f;
  }

  setView(vp: Viewport, kind: FixedView, animate = true): void {
    const from = vp.q.clone();
    const to = basisToQuaternion(viewBasis(kind, this.turn));
    const wasStandard = isStandard(vp.kind);
    if (kind === "iso") {
      const fit = fitFrame(this.bounds(), viewBasis("iso"), vp.rect.width, vp.rect.height);
      vp.own = wasStandard || vp.kind !== "iso" ? fit : vp.own;
    }
    const drafted = (v: Viewport) => isStandard(v.kind) && v.kind !== "plan";
    const alone = !this.viewports.some(drafted);
    vp.kind = kind;
    // Nothing on screen has the elevations' frame, so it may be from before the house was drawn.
    if (drafted(vp) && alone) {
      const { width, height } = vp.rect;
      const box = isElevation(kind) ? this.sideBounds() : this.bounds();
      const f = fitFrame(box, viewBasis(kind, this.turn), width, height);
      this.shared = { center: f.center, unitsPerPx: f.unitsPerPx };
    }
    if (!animate || from.angleTo(to) < 1e-6) {
      vp.q.copy(to);
      this.viewsChanged();
      return;
    }
    const start = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / VIEW_ANIMATION_MS);
      const e = t * t * (3 - 2 * t);
      vp.q.slerpQuaternions(from, to, e);
      this.cameraChanged();
      if (t < 1) requestAnimationFrame(step);
      else this.viewsChanged();
    };
    step();
  }

  /** Looks from someone's eyes; undefined goes back to the viewport's own frame. */
  setEye(vp: Viewport, eye: { at: Vector3; yaw: number; pitch: number } | undefined): void {
    const began = !vp.eye !== !eye;
    vp.eye = eye?.at;
    if (eye) {
      const c = Math.cos(eye.pitch);
      const dir = new Vector3(c * Math.cos(eye.yaw), c * Math.sin(eye.yaw), Math.sin(eye.pitch));
      const right = new Vector3(Math.sin(eye.yaw), -Math.cos(eye.yaw), 0);
      vp.kind = "free";
      vp.q.copy(basisToQuaternion({ dir, right, up: right.clone().cross(dir) }));
    }
    if (began) this.viewsChanged();
    else this.requestRender([vp]);
  }

  frameOf(vp: Viewport): Frame {
    if (vp.kind === "plan") return this.plan;
    return isStandard(vp.kind) ? this.shared : vp.own;
  }

  basisOf(vp: Viewport): Basis {
    return quaternionToBasis(vp.q);
  }

  protected setFrame(vp: Viewport, frame: Frame): void {
    if (vp.kind === "plan") {
      this.plan = frame;
      this.cameraChanged(this.viewports.filter((v) => v.kind === "plan"));
    } else if (isStandard(vp.kind)) {
      // The standard views share one frame.
      this.shared = frame;
      this.cameraChanged(this.viewports.filter((v) => isStandard(v.kind) && v.kind !== "plan"));
    } else {
      vp.own = frame;
      this.cameraChanged([vp]);
    }
  }

  pan(vp: Viewport, dx: number, dy: number): void {
    this.setFrame(vp, pan(this.frameOf(vp), this.basisOf(vp), dx, dy));
  }

  /** Zoom by `factor` (> 1 zooms out) about a point in CSS px from the viewport center. */
  zoom(vp: Viewport, factor: number, anchor: { x: number; y: number }): void {
    const f = this.frameOf(vp);
    const next = Math.min(MAX_UNITS_PER_PX, Math.max(MIN_UNITS_PER_PX, f.unitsPerPx * factor));
    this.setFrame(vp, zoomAt(f, this.basisOf(vp), next / f.unitsPerPx, anchor));
  }

  /**
   * Orbit; a standard or iso view becomes a free view first. A standard view takes
   * the shared frame as its own; iso already has one.
   */
  orbit(
    vp: Viewport,
    yaw: number,
    pitch: number,
    pivot: Vector3 = this.bounds().getCenter(new Vector3()),
  ): void {
    if (vp.kind !== "free") {
      if (vp.kind === "plan")
        vp.own = fitFrame(this.bounds(), this.basisOf(vp), vp.rect.width, vp.rect.height);
      else if (isStandard(vp.kind))
        vp.own = { center: this.shared.center.clone(), unitsPerPx: this.shared.unitsPerPx };
      vp.kind = "free";
      this.viewsChanged();
    }
    const r = orbit(vp.own, vp.q, pivot, yaw, pitch);
    vp.own = r.frame;
    vp.q.copy(r.q);
    this.cameraChanged([vp]);
  }

  /**
   * Draw a viewport in perspective or orthographic. Perspective in a standard view
   * switches it to iso first, since standard views are always orthographic.
   */
  setPerspective(vp: Viewport, on: boolean): void {
    if (on && (isStandard(vp.kind) || vp.kind === "wall")) this.setView(vp, "iso");
    vp.perspective = on;
    this.viewsChanged();
  }

  /**
   * Set the perspective viewing distance (model diameters). The plane through the view center
   * keeps its size on screen, so only the amount of perspective changes.
   */
  setDistance(vp: Viewport, distance: number): void {
    const next = clampDistance(distance);
    if (next === vp.distance) return;
    vp.distance = next;
    this.viewsChanged();
  }

  /** One step closer (−1) or farther (+1). */
  stepDistance(vp: Viewport, step: -1 | 1): void {
    this.setDistance(vp, vp.distance * DISTANCE_STEP ** step);
  }

  /** The eye's distance from the view center, in world units, in a perspective view. */
  protected eyeOf(vp: Viewport): number {
    return eyeDistance(vp.distance, this.boundingRadius());
  }

  /**
   * Screen room (px, each side) a viewport's fit leaves round the model for what's drawn
   * outside it: the dimensions, in a standard view. Set by the UI.
   */
  fitPad: (vp: Viewport) => number = () => 0;

  /** Fit `box` in every viewport: one shared frame for the standard views. */
  fitBox(box: Box3, planBox: Box3 = this.planBounds(), sideBox: Box3 = box): void {
    if (box.isEmpty()) return;
    let upp = 0;
    let center = box.getCenter(new Vector3());
    for (const vp of this.viewports) {
      if (vp.kind === "plan") {
        this.fitPlan(vp, planBox);
        continue;
      }
      if (vp.kind === "wall") {
        this.fitWall(vp);
        continue;
      }
      const pad = isStandard(vp.kind) ? this.fitPad(vp) : 0;
      // The pad goes on every side (the standard views share one center, so the model can't
      // shift up and left in all of them), but the model keeps most of the viewport.
      const w = Math.max(vp.rect.width * 0.65, vp.rect.width - 2 * pad);
      const h = Math.max(vp.rect.height * 0.65, vp.rect.height - 2 * pad);
      const b = this.basisOf(vp);
      const around = isElevation(vp.kind) ? sideBox : box;
      const f = fitFrame(around, b, w, h);
      if (isElevation(vp.kind)) center = f.center;
      // In perspective the near side looks bigger than the center plane the frame measures.
      if (inPerspective(vp)) f.unitsPerPx *= perspectiveFitScale(box, b, f.center, this.eyeOf(vp));
      if (isStandard(vp.kind)) upp = Math.max(upp, f.unitsPerPx);
      else vp.own = f;
    }
    if (upp > 0) this.shared = { center, unitsPerPx: upp };
    this.cameraChanged();
  }

  private fitPlan(vp: Viewport, box: Box3): void {
    const pad = 2 * this.fitPad(vp);
    const { width, height } = vp.rect;
    const w = Math.max(width * 0.6, width - pad);
    const h = Math.max(height * 0.6, height - pad);
    this.plan = fitFrame(box, viewBasis("plan"), w, h);
  }

  /** Fit only the plans, after another building was chosen. */
  fitPlans(): void {
    for (const vp of this.viewports) if (vp.kind === "plan") this.fitPlan(vp, this.planBounds());
    this.cameraChanged();
  }

  zoomToFit(): void {
    this.fitBox(this.bounds(), this.planBounds(), this.sideBounds());
  }

  viewportAt(x: number, y: number): Viewport | undefined {
    return this.viewports.find(
      (v) =>
        x >= v.rect.x &&
        x < v.rect.x + v.rect.width &&
        y >= v.rect.y &&
        y < v.rect.y + v.rect.height,
    );
  }

  /** CSS-pixel offset of a canvas point from its viewport's center. */
  anchorIn(vp: Viewport, x: number, y: number): { x: number; y: number } {
    return { x: x - vp.rect.x - vp.rect.width / 2, y: y - vp.rect.y - vp.rect.height / 2 };
  }

  /** The world point under a canvas pixel, on the plane through the frame center. */
  worldAt(vp: Viewport, x: number, y: number): Vector3 {
    if (vp.eye) return vp.eye.clone().addScaledVector(this.rayDir(vp, x, y), 12);
    return worldAt(this.frameOf(vp), this.basisOf(vp), this.anchorIn(vp, x, y));
  }

  /**
   * The direction of the view ray through a canvas pixel: the view direction, or in perspective
   * from the eye through the point `worldAt` gives.
   */
  rayDir(vp: Viewport, x: number, y: number): Vector3 {
    const b = this.basisOf(vp);
    if (vp.eye) {
      const a = this.anchorIn(vp, x, y);
      const k = (2 * Math.tan((EYE_FOV * Math.PI) / 360)) / vp.rect.height;
      return b.dir
        .clone()
        .addScaledVector(b.right, a.x * k)
        .addScaledVector(b.up, -a.y * k)
        .normalize();
    }
    if (!inPerspective(vp)) return b.dir.clone();
    const f = this.frameOf(vp);
    const eye = f.center.clone().addScaledVector(b.dir, -this.eyeOf(vp));
    return this.worldAt(vp, x, y).sub(eye).normalize();
  }

  /** Project a world point to canvas CSS pixels in a viewport. */
  toScreen(vp: Viewport, p: Vector3): { x: number; y: number } {
    this.updateCamera(vp);
    const v = p.clone().project(vp.camera);
    return {
      x: vp.rect.x + ((v.x + 1) / 2) * vp.rect.width,
      y: vp.rect.y + ((1 - v.y) / 2) * vp.rect.height,
    };
  }

  private behind(vp: Viewport, usual: Color): Color {
    if (vp.kind === "plan") return usual;
    return this.look === "sketch" ? SHEET : vp.eye ? SKY : usual;
  }

  /** One view as a picture on white, without the grid, `width` pixels wide [OUT-02]. */
  picture(vp: Viewport, width: number): HTMLCanvasElement {
    const out = document.createElement("canvas");
    out.width = Math.round(width);
    out.height = Math.round((width * vp.rect.height) / vp.rect.width);
    const { renderer, overlay } = this;
    const ratio = renderer.getPixelRatio();
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(out.width, out.height, false);
      renderer.setViewport(0, 0, out.width, out.height);
      renderer.setScissor(0, 0, out.width, out.height);
      this.gridShown = overlay.visible = false;
      this.drawing = out.width;
      this.updateCamera(vp);
      renderer.setClearColor(this.behind(vp, new Color(0xffffff)));
      renderer.clear();
      this.enterViewport(vp);
      renderer.render(this.scene, vp.camera);
      out.getContext("2d")?.drawImage(renderer.domElement, 0, 0);
    } finally {
      this.gridShown = overlay.visible = true;
      this.drawing = 0;
      renderer.setPixelRatio(ratio);
      renderer.setSize(this.width, this.height, false);
      this.requestRender();
    }
    return out;
  }

  /** How large a view is drawn now: on screen, or as a picture. */
  dots(vp: Viewport): { width: number; height: number; fine: number } {
    const { width, height } = vp.rect;
    const fine = this.drawing ? this.drawing / width : this.renderer.getPixelRatio();
    return { width: width * fine, height: height * fine, fine };
  }
  /** The width of the picture that's being made. */
  private drawing = 0;

  /** The height the grid lies at, and the parts of the buildings that go down through it. */
  setGround(z: number, holes: readonly (readonly (readonly [number, number])[])[] = []): void {
    this.grid.position.z = z;
    const key = JSON.stringify(holes);
    if (key === this.gridHoles) return;
    this.gridHoles = key;
    this.grid.geometry.setAttribute("position", new BufferAttribute(groundLines(holes), 3));
  }

  /** Ray-cast into `objects` at a canvas pixel. */
  raycast(
    x: number,
    y: number,
    objects: Object3D[],
  ): { vp: Viewport; hits: Intersection[] } | undefined {
    const vp = this.viewportAt(x, y);
    if (!vp) return undefined;
    this.updateCamera(vp);
    const ndc = new Vector2(
      ((x - vp.rect.x) / vp.rect.width) * 2 - 1,
      -((y - vp.rect.y) / vp.rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, vp.camera);
    return { vp, hits: this.raycaster.intersectObjects(objects, true) };
  }

  /**
   * A picture from outdoors [VIEW-07]: from the street at eye level, or from the air. It looks at
   * the front of the building, from a little to the right.
   */
  outside(vp: Viewport, from: "eye" | "bird", box: Box3, groundAt: (p: Vector3) => number): void {
    vp.kind = "free";
    vp.perspective = true;
    const radius = this.boundingRadius();
    const own = box.getBoundingSphere(new Sphere()).radius;
    const away = from === "eye" ? Math.max(1.9 * own, 560) : 2.6 * own;
    vp.distance = clampDistance(away / (2 * radius));
    const reach = this.eyeOf(vp);
    const a = this.turn + (from === "eye" ? 28 : 34) * (Math.PI / 180);
    const dir = new Vector3(-Math.sin(a), Math.cos(a), 0);
    const center = box.getCenter(new Vector3());
    if (from === "eye") {
      const eye = center.clone().addScaledVector(dir, -reach);
      center.z = box.min.z + 0.42 * (box.max.z - box.min.z);
      dir.z = (center.z - (groundAt(eye) + 66)) / reach;
    } else dir.z = -0.55;
    const b = levelBasis(dir);
    vp.q.copy(basisToQuaternion(b));
    const { width, height } = vp.rect;
    const f = fitAround(box, b, center, reach, width, height, from === "bird");
    vp.own = f;
    this.viewsChanged();
  }

  /** A viewport's camera, to keep with a saved view [VIEW-09]. */
  cameraOf(vp: Viewport): SavedView["camera"] {
    const { unitsPerPx, center: middle } = this.frameOf(vp);
    const center = vp.eye ?? middle;
    return {
      kind: vp.eye ? "walk" : vp.kind,
      center: [center.x, center.y, center.z],
      unitsPerPx,
      q: [vp.q.x, vp.q.y, vp.q.z, vp.q.w],
      perspective: inPerspective(vp),
      distance: vp.distance,
    };
  }

  setCamera(vp: Viewport, c: SavedView["camera"]): void {
    if (c.kind === "walk") return; // the walk itself goes there
    vp.eye = undefined;
    vp.kind = c.kind;
    // The elevations turn with the building, so theirs may have changed.
    if (c.kind === "free" || c.kind === "wall") vp.q.set(...c.q).normalize();
    else vp.q.copy(basisToQuaternion(viewBasis(c.kind, this.turn)));
    vp.perspective = c.perspective;
    vp.distance = clampDistance(c.distance);
    this.setFrame(vp, { center: new Vector3(...c.center), unitsPerPx: c.unitsPerPx });
    this.viewsChanged();
  }

  /** The current view state, for tests. */
  viewState(): {
    shared: { center: number[]; unitsPerPx: number };
    plan: { center: number[]; unitsPerPx: number };
    views: {
      kind: ViewKind;
      rect: Rect;
      q: number[];
      unitsPerPx: number;
      perspective: boolean;
      distance: number;
    }[];
  } {
    return {
      shared: { center: this.shared.center.toArray(), unitsPerPx: this.shared.unitsPerPx },
      plan: { center: this.plan.center.toArray(), unitsPerPx: this.plan.unitsPerPx },
      views: this.viewports.map((v) => ({
        kind: v.kind,
        rect: { ...v.rect },
        q: v.q.toArray(),
        unitsPerPx: this.frameOf(v).unitsPerPx,
        perspective: inPerspective(v),
        distance: v.distance,
      })),
    };
  }

  private resize(): void {
    const r = this.container.getBoundingClientRect();
    this.width = Math.max(1, Math.floor(r.width));
    this.height = Math.max(1, Math.floor(r.height));
    this.renderer.setSize(this.width, this.height, false);
    this.layoutRects();
  }

  protected layoutRects(): void {
    const rects = layoutRects(this.layout, this.width, this.height);
    for (const [i, vp] of this.viewports.entries()) vp.rect = rects[i] ?? vp.rect;
    this.viewsChanged();
  }

  // ---- Rendering --------------------------------------------------------------------------

  /** Schedule one frame (render on demand) drawing `vps`, or every viewport. */
  requestRender(vps?: readonly Viewport[]): void {
    if (vps) for (const vp of vps) this.dirty.add(vp);
    else this.allDirty = true;
    this.scheduleFrame();
  }

  private scheduleFrame(): void {
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => this.renderNow());
  }

  /** Keep rendering every frame for `ms` (while navigating): each draws what changed. */
  renderContinuously(ms: number): void {
    this.continuousUntil = Math.max(this.continuousUntil, performance.now() + ms);
    this.scheduleFrame();
  }

  protected boundingRadius(): number {
    return this.bounds().getBoundingSphere(new Sphere()).radius;
  }

  updateCamera(vp: Viewport): void {
    const f = this.frameOf(vp);
    const b = this.basisOf(vp);
    if (vp.eye) {
      const cam = vp.persp;
      vp.camera = cam;
      cam.fov = EYE_FOV;
      cam.aspect = vp.rect.width / Math.max(1, vp.rect.height);
      cam.near = 2;
      cam.far = 12000;
      cam.position.copy(vp.eye);
      cam.quaternion.copy(vp.q);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      return;
    }
    if (inPerspective(vp)) {
      // The eye stays put as the view zooms: zoom narrows the field of view instead.
      const cam = vp.persp;
      vp.camera = cam;
      const eye = this.eyeOf(vp);
      const radius = this.boundingRadius();
      const reach = f.center.distanceTo(this.bounds().getCenter(new Vector3())) + radius;
      cam.fov = fieldOfView((vp.rect.height / 2) * f.unitsPerPx, eye);
      cam.aspect = vp.rect.width / Math.max(1, vp.rect.height);
      cam.near = eye / 200;
      cam.far = eye + 2 * reach + 10;
      cam.position.copy(f.center).addScaledVector(b.dir, -eye);
      cam.quaternion.copy(vp.q);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      return;
    }
    const cam = vp.ortho;
    vp.camera = cam;
    const halfW = (vp.rect.width / 2) * f.unitsPerPx;
    const halfH = (vp.rect.height / 2) * f.unitsPerPx;
    const distance = Math.max(1000, this.boundingRadius() * 10);
    cam.left = -halfW;
    cam.right = halfW;
    cam.top = halfH;
    cam.bottom = -halfH;
    cam.near = 0.01;
    cam.far = distance * 2;
    cam.position.copy(f.center).addScaledVector(b.dir, -distance);
    cam.quaternion.copy(vp.q);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }

  private renderNow(): void {
    this.pending = false;
    const t0 = performance.now();
    for (const fn of this.beforeRender) fn();
    const draw = this.allDirty ? this.viewports : this.viewports.filter((v) => this.dirty.has(v));
    if (this.allDirty) {
      // Also what lies between the viewports, which none of them clears.
      this.renderer.setScissor(0, 0, this.width, this.height);
      this.renderer.setClearColor(this.gap);
      this.renderer.clear();
    }
    this.allDirty = false;
    this.dirty.clear();
    if (!draw.length) {
      if (performance.now() < this.continuousUntil) this.scheduleFrame();
      return;
    }
    this.renderer.info.reset();
    for (const vp of draw) {
      this.updateCamera(vp);
      const { x, y, width, height } = vp.rect;
      const yGl = this.height - y - height; // WebGL origin is bottom-left
      this.renderer.setViewport(x, yGl, width, height);
      this.renderer.setScissor(x, yGl, width, height);
      this.renderer.setClearColor(this.behind(vp, this.background));
      this.renderer.clear();
      if (vp.kind === "plan") continue; // drawn as SVG over it
      this.enterViewport(vp);
      this.renderer.render(this.scene, vp.camera);
    }
    this.renderMs += performance.now() - t0;
    this.frames++;
    const now = performance.now();
    if (now - this.statsStart >= 1000) {
      this.onStats?.({
        fps: (this.frames * 1000) / (now - this.statsStart),
        avgRenderMs: this.renderMs / this.frames,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
      });
      this.frames = 0;
      this.renderMs = 0;
      this.statsStart = now;
    }
    if (now < this.continuousUntil) this.scheduleFrame();
  }
}
