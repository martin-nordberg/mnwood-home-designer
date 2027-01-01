/**
 * The buildings in 3-D (design §10.3) [VIEW-04]: one mesh and one set of edge lines per piece. An
 * edit changes only the pieces that look different. Each keeps its old shape, in its old place,
 * until the new one arrives.
 */

import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  type Intersection,
  type IUniform,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Plane,
  type ShaderMaterial,
  Sphere,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from "three";
import type { SelItem } from "../app/selection.ts";
import { besideLevel } from "../derive/beside.ts";
import { posed } from "../derive/doorMoves.ts";
import { type Look, lookOf, type Skin, type Surface, skinOf } from "../derive/finishes.ts";
import { landPieces, outdoorPieces } from "../derive/land.ts";
import { levelPieces, type Piece } from "../derive/pieces.ts";
import { looking } from "../derive/section.ts";
import { sliceSolid } from "../geometry/slice.ts";
import { floorHeights } from "../model/levels.ts";
import {
  type ColorId,
  type PaintColor,
  type SectionLine,
  type Variant,
  VIEW_LOOKS,
  type ViewLook,
} from "../model/types.ts";
import type { LinePart } from "../outputs/hiddenLines.ts";
import { CASTS, Daylight } from "./daylight.ts";
import type { SolidMaker } from "./solidSource.ts";
import { SolidSource } from "./solidSource.ts";
import { type StrokeUniforms, strokeMaterial, strokesOf } from "./strokes.ts";
import { type Mark, SlotTable, surfaceMaterial, useSlots } from "./surfaces.ts";

export type HouseItem = Extract<
  SelItem,
  {
    kind:
      | "wall"
      | "opening"
      | "room"
      | "stair"
      | "roof"
      | "dormer"
      | "chimney"
      | "item"
      | "feature"
      | "platform";
  }
>;

interface Shown {
  mesh: Mesh;
  lines: LineSegments;
  /** The same in the sketch look, once it was used. */
  strokes?: Mesh;
  slots: number;
  /** Its shape has come. */
  ready: boolean;
  /** What it is now, and what it's turning into. */
  piece: Piece;
  next?: Piece;
  /** The colors it's drawn in. */
  painted?: string;
  /** Where the section cuts it. */
  cap?: { key: string; mesh: Mesh; empty: boolean };
}

interface LevelScene {
  group: Group;
  /** Inside it, to lift off by itself. */
  roofs: Group;
  /** What of it depends on the ground. */
  outdoors?: readonly Piece[];
  pieces?: readonly Piece[];
  shown: Map<string, Shown>;
}

/** What one view leaves out [VIEW-02, VIEW-05]. */
export interface Cutaway {
  /** Only this building. */
  only?: string;
  /** Only this level of it, and no roofs. */
  level?: string;
  /** Nothing over the floor of this level, in its building. */
  under?: { building: string; levels: ReadonlySet<string>; top: string };
  /** The outer walls that face this way, in the world. */
  facing?: readonly [number, number];
  /** Nothing: a walk goes through all of it. */
  whole?: boolean;
  /** All on the far side of a cut [VIEW-09]. */
  section?: SectionLine;
  /** Clean if left out [VIEW-08]. */
  look?: ViewLook;
  /** How large the view is, in dots, and how many are in a pixel. */
  dots?: { width: number; height: number; fine: number };
}

const planeOf = (s: SectionLine) => {
  const [x, y] = looking(s);
  return { x, y, w: -(x * s.a[0] + y * s.a[1]) };
};
/** A section, as a piece's own coordinates have it. */
function planeIn(mesh: Mesh, s: SectionLine | { x: number; y: number; w: number }) {
  const { x, y, w } = "a" in s ? planeOf(s) : s;
  const m = mesh.matrixWorld.elements;
  const [cos, sin] = [m[0] as number, m[1] as number];
  return {
    normal: [x * cos + y * sin, y * cos - x * sin] as const,
    w: w + x * (m[12] as number) + y * (m[13] as number),
  };
}
/** Triangles that can be seen from in front and from behind. */
function bothSides(faces: Float32Array): Float32Array {
  const out = new Float32Array(faces.length * 2);
  out.set(faces);
  for (let i = 0; i < faces.length; i += 9)
    for (const [k, from] of [0, 6, 3].entries())
      out.set(faces.subarray(i + from, i + from + 3), faces.length + i + 3 * k);
  return out;
}

/** Paint being tried out: where, and its color. */
export interface Trial {
  covers(s: Surface, at: { building: string; level: string }): boolean;
  skin(s: Surface): Skin;
}

/** What a ray has hit: the surface, and the level it's on. */
export function surfaceAt(hit: Intersection) {
  const { piece, at } = hit.object.userData as {
    piece?: Piece;
    at?: { building: string; level: string };
  };
  const slots = (hit.object as Mesh).geometry.getAttribute("slot");
  const surface = hit.face && slots && piece?.surfaces[slots.getX(hit.face.a)];
  return surface && at ? { surface, ...at } : undefined;
}

/** What a section cuts through. */
const CUT_COLOR = "#59636f";

export class House {
  readonly group = new Group();
  private readonly levels = new Map<string, LevelScene>();
  /** The ground, and what's on it. It isn't part of any building. */
  private readonly land: LevelScene = { group: new Group(), roofs: new Group(), shown: new Map() };
  private readonly source: SolidSource;
  private readonly slots = new SlotTable();
  private readonly table: IUniform = { value: this.slots.texture };
  private readonly accent: IUniform<Color> = { value: new Color("#6fa8dc") };
  private readonly section: IUniform<Vector4> = { value: new Vector4(0, 0, 0, 1) };
  private readonly around: IUniform<Vector4> = { value: new Vector4(0, 0, 500, 900) };
  /** For each look, as usual and as cut by a section. */
  private readonly solid: ShaderMaterial[];
  private readonly glass: ShaderMaterial[];
  readonly daylight = new Daylight();
  /** What casts shadows in the view that was last set up, and a number for its state. */
  private casting = { sum: 0, version: 0, land: false };
  private readonly pencil = strokeMaterial(this.section as IUniform<Vector4>);
  private readonly plane = new Plane();
  private readonly cutFace = new MeshBasicMaterial({
    color: CUT_COLOR,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  private readonly cutEdge = new LineBasicMaterial({ color: "#1c232c" });
  private readonly edges = new LineBasicMaterial({ color: "#39424e" });
  private variant?: Variant;
  private colors: Record<ColorId, PaintColor> = {};
  private look: Look = { finishes: {}, colors: {} };
  private trial?: Trial;
  private roofsShown = true;
  private landShown = true;
  private doors: ReadonlyMap<string, number> = new Map();
  private levelShown: (building: string, level: string) => boolean = () => true;
  private state: Record<"selected" | "hovered", (i: HouseItem) => boolean> = {
    selected: () => false,
    hovered: () => false,
  };

  constructor(maker: SolidMaker, onChange: () => void) {
    this.source = new SolidSource(maker, () => {
      this.settle();
      onChange();
    });
    this.group.add(this.land.group);
    const shared = {
      table: this.table,
      accent: this.accent,
      section: this.section,
      around: this.around,
      ...this.daylight.uniforms,
    };
    const each = (glass: boolean) =>
      VIEW_LOOKS.flatMap((look) =>
        [false, true].map((section) => surfaceMaterial(shared, { glass, section, look })),
      );
    this.solid = each(false);
    this.glass = each(true);
  }

  sync(variant: Variant, colors = this.colors): void {
    if (variant === this.variant && colors === this.colors) return;
    const repaint = variant.schemes !== this.variant?.schemes || colors !== this.colors;
    this.variant = variant;
    this.colors = colors;
    if (repaint) this.setLook(lookOf(variant, colors));
    const now = new Set<string>();
    for (const [building, b] of Object.entries(variant.buildings)) {
      const floors = floorHeights(b);
      for (const [level, source] of Object.entries(b.levels)) {
        const key = `${building}/${level}`;
        now.add(key);
        let scene = this.levels.get(key);
        if (!scene) {
          scene = { group: new Group(), roofs: new Group(), shown: new Map() };
          scene.roofs.visible = this.roofsShown;
          scene.group.add(scene.roofs);
          this.levels.set(key, scene);
          this.group.add(scene.group);
        }
        const { group } = scene;
        group.visible = this.levelShown(building, level);
        const z = b.place.floorZ + (floors.get(level) ?? 0);
        group.position.set(b.place.x, b.place.y, z);
        group.rotation.z = (b.place.angle * Math.PI) / 180;
        const pieces = levelPieces(source, besideLevel(b, level));
        const outdoors = outdoorPieces(variant, b, level);
        const same =
          scene.outdoors?.length === outdoors.length &&
          outdoors.every((p, i) => p === scene?.outdoors?.[i]);
        if (scene.pieces === pieces && same) continue;
        scene.pieces = pieces;
        scene.outdoors = outdoors;
        this.syncLevel(scene, [...pieces, ...outdoors], { building, level });
      }
    }
    const land = landPieces(variant);
    if (this.land.pieces !== land) {
      this.land.pieces = land;
      this.syncLevel(this.land, land, { building: "", level: "" });
    }
    for (const [key, scene] of this.levels)
      if (!now.has(key)) {
        for (const s of scene.shown.values()) this.drop(s);
        this.group.remove(scene.group);
        this.levels.delete(key);
      }
    this.settle();
    this.source.flush();
  }

  /** Lifts off the levels that aren't shown [LEVEL-04]. */
  showLevels(shown: (building: string, level: string) => boolean): void {
    this.levelShown = shown;
    for (const [key, { group }] of this.levels)
      group.visible = shown(...(key.split("/") as [string, string]));
  }

  showRoofs(shown: boolean): void {
    this.roofsShown = shown;
    for (const l of this.levels.values()) l.roofs.visible = shown;
  }

  /** The ground in views where one doesn't walk. */
  showLand(shown: boolean): void {
    this.landShown = shown;
  }

  /** Sets up the next view to be drawn or picked in. */
  cut(c: Cutaway): void {
    if (c.section) {
      const { x, y, w } = planeOf(c.section);
      this.section.value.set(x, y, 0, w);
      this.plane.set(new Vector3(x, y, 0), w);
    }
    const as = (c.section ? 1 : 0) + 2 * VIEW_LOOKS.indexOf(c.look ?? "clean");
    const shaded = c.look === "shaded";
    const sketch = c.look === "sketch";
    if (sketch && c.dots) {
      const u = this.pencil.uniforms as unknown as StrokeUniforms;
      u.size.value.set(c.dots.width, c.dots.height);
      u.fine.value = c.dots.fine;
      u.cut.value = !!c.section;
      const box = this.castBox();
      if (!box.isEmpty()) {
        const ball = box.getBoundingSphere(new Sphere());
        const { x, y } = ball.center;
        this.around.value.set(x, y, ball.radius * 1.05, ball.radius * 1.05 + 330);
      }
    }
    let sum = 0;
    const casts = (s: Shown) => {
      s.lines.visible = !s.piece.glass && !shaded && !sketch;
      if (sketch && !s.piece.glass) this.draw(s);
      if (s.strokes) s.strokes.visible = sketch;
      if (shaded && s.mesh.visible && !s.piece.glass && !s.piece.spec.land)
        sum = (Math.imul(sum, 31) + s.mesh.id * 7 + s.mesh.geometry.id) | 0;
    };
    this.edges.clippingPlanes = c.section ? [this.plane] : null;
    this.land.group.visible =
      c.whole || (this.landShown && c.only === undefined && c.level === undefined);
    for (const s of this.land.shown.values()) {
      s.mesh.material = this.solid[as] as ShaderMaterial;
      s.mesh.visible =
        s.ready &&
        (!!c.whole || shaded || sketch || s.piece.id !== "far") &&
        !(c.section && s.piece.id === "far");
      if (this.land.group.visible) casts(s);
      this.open(s, c.section && s.mesh.visible && s.piece.spec.land?.down !== undefined);
    }
    for (const [key, l] of this.levels) {
      const [building, level] = key.split("/") as [string, string];
      const doll = c.under?.building === building ? c.under : undefined;
      l.group.visible =
        (c.whole || c.level !== undefined || this.levelShown(building, level)) &&
        (c.only === undefined || c.only === building) &&
        (!doll || doll.levels.has(level)) &&
        (c.level === undefined || c.level === level);
      l.roofs.visible = (c.whole || this.roofsShown) && !doll && c.level === undefined;
      if (!l.group.visible) continue;
      const a = l.group.rotation.z;
      const [x, y] = c.facing ?? [0, 0];
      const f = [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)] as const;
      for (const { mesh, ready, piece } of l.shown.values()) {
        mesh.material = (piece.glass ? this.glass : this.solid)[as] as ShaderMaterial;
        mesh.visible =
          ready &&
          !(doll?.top === level && (piece.id.startsWith("ceiling:") || isRoof(piece))) &&
          !(c.facing && piece.out && piece.out[0] * f[0] + piece.out[1] * f[1] > 0.05);
      }
      for (const s of l.shown.values()) {
        this.open(s, c.section && s.mesh.visible);
        if (!isRoof(s.piece) || l.roofs.visible) casts(s);
      }
    }
    this.casting = { ...this.casting, sum, land: this.land.group.visible };
  }

  /** Its edges in pencil, from when they're first wanted. */
  private draw(s: Shown): void {
    if (!s.ready) return;
    const g = strokesOf(s.lines.geometry);
    if (!s.strokes) {
      s.strokes = new Mesh(g, this.pencil);
      s.strokes.raycast = () => {};
      s.mesh.add(s.strokes);
      s.strokes.updateMatrixWorld(true);
    }
    s.strokes.geometry = g;
  }

  /** Draws the shadows of what the last `cut` shows, if they changed. */
  shade(renderer: WebGLRenderer): void {
    const { sum, version } = this.casting;
    this.daylight.shade(renderer, this.group, this.castBox(), `${sum}/${version}`);
  }
  private castFor = -1;
  private castIn = new Box3();
  /** Around all that could cast a shadow. */
  private castBox(): Box3 {
    if (this.castFor === this.casting.version) return this.castIn;
    this.castFor = this.casting.version;
    const box = new Box3();
    for (const { shown } of this.scenes())
      for (const { mesh, ready, piece } of shown.values()) {
        if (!ready || piece.glass || piece.spec.land) continue;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        box.union((mesh.geometry.boundingBox as Box3).clone().applyMatrix4(mesh.matrixWorld));
      }
    this.castIn = box;
    return box;
  }

  /** Closes a solid where the section opens it. */
  private open(s: Shown, on: boolean | undefined): void {
    if (!on || s.piece.glass) {
      if (s.cap) s.cap.mesh.visible = false;
      return;
    }
    const { mesh } = s;
    const plane = planeIn(mesh, this.section.value);
    const key = [...plane.normal, plane.w, mesh.geometry.id].join();
    if (s.cap?.key !== key) {
      this.dropCap(s);
      const g = mesh.geometry;
      const face = sliceSolid(g.getAttribute("position").array, g.getIndex()?.array, plane);
      const cap = new Mesh(new BufferGeometry(), this.cutFace);
      const lines = new LineSegments(new BufferGeometry(), this.cutEdge);
      const put = (o: Mesh | LineSegments, v = new Float32Array()) =>
        o.geometry.setAttribute("position", new BufferAttribute(v, 3));
      put(cap, face?.faces);
      put(lines, face?.edges);
      lines.raycast = () => {};
      cap.add(lines);
      cap.raycast = (ray, hits) => {
        if (cap.visible) Mesh.prototype.raycast.call(cap, ray, hits);
      };
      cap.userData = mesh.userData;
      mesh.add(cap);
      cap.updateMatrixWorld(true);
      s.cap = { key, mesh: cap, empty: !face };
    }
    s.cap.mesh.visible = !s.cap.empty;
  }

  private dropCap(s: Shown): void {
    if (!s.cap) return;
    s.cap.mesh.removeFromParent();
    s.cap.mesh.geometry.dispose();
    (s.cap.mesh.children[0] as LineSegments).geometry.dispose();
    s.cap = undefined;
  }

  private scenes(): LevelScene[] {
    return [...this.levels.values(), this.land];
  }

  /** Every mesh that can be clicked. */
  meshes(): Mesh[] {
    return this.scenes().flatMap((l) =>
      (l.group.visible ? [...l.shown.values()] : []).flatMap((s) =>
        s.mesh.visible && s.mesh.parent?.visible ? [s.mesh] : [],
      ),
    );
  }

  /** From the descriptions, so it's right before the meshes arrive. */
  bounds(of?: (item: HouseItem) => boolean): Box3 {
    this.cut({});
    const box = new Box3();
    const p = new Vector3();
    this.group.updateMatrixWorld(true);
    for (const { group, shown } of this.levels.values())
      for (const s of group.visible ? shown.values() : []) {
        const piece = s.next ?? s.piece;
        const item = s.mesh.userData.item as HouseItem | undefined;
        if (piece.glass || (of && !(item && of(item)))) continue;
        if (!s.mesh.parent?.visible) continue;
        const points = corners(piece);
        for (let i = 0; i < points.length; i += 3)
          box.expandByPoint(p.fromArray(points, i).applyMatrix4(group.matrixWorld));
      }
    return box;
  }

  /** Everything of one building, for its elevations: also what's hidden on screen [OUT-01]. */
  async parts(
    building: string,
    wall?: { level: string; section: SectionLine },
  ): Promise<LinePart[]> {
    while (!this.settled) await new Promise((done) => setTimeout(done, 30));
    this.group.updateMatrixWorld(true);
    const { doors } = this;
    this.openDoors(new Map());
    const out: LinePart[] = [];
    for (const [key, { shown }] of this.levels) {
      if (wall ? key !== `${building}/${wall.level}` : !key.startsWith(`${building}/`)) continue;
      for (const { mesh, lines, ready, piece } of shown.values()) {
        // Ceilings are thin, and indoors.
        if (!ready || (!wall && piece.id.startsWith("ceiling:"))) continue;
        if (wall && isRoof(piece)) continue;
        const positions = mesh.geometry.getAttribute("position").array as Float32Array;
        const edges = lines.geometry.getAttribute("position").array as Float32Array;
        out.push({
          positions,
          ...(piece.glass ? {} : { edges }),
          matrix: mesh.matrixWorld.toArray(),
        });
        const cap =
          wall &&
          !piece.glass &&
          sliceSolid(positions, mesh.geometry.getIndex()?.array, planeIn(mesh, wall.section));
        if (cap)
          out.push({
            positions: bothSides(cap.faces),
            edges: cap.edges,
            matrix: mesh.matrixWorld.toArray(),
          });
      }
    }
    this.openDoors(doors);
    return out;
  }

  /** How far each door is open, from 0 to 1, by `building/level/opening` [VIEW-12]. */
  openDoors(doors: ReadonlyMap<string, number>): void {
    const old = this.doors;
    this.doors = doors;
    for (const { shown } of this.levels.values())
      for (const s of shown.values()) {
        if (!s.piece.move) continue;
        const k = doorOf(s);
        if ((old.get(k) ?? 0) !== (doors.get(k) ?? 0)) this.pose(s);
      }
  }

  private pose(s: Shown): void {
    const { at, angle, move } = s.piece;
    const { mesh } = s;
    const p = posed(move, move ? (this.doors.get(doorOf(s)) ?? 0) : 0);
    const [c, n] = [Math.cos(angle), Math.sin(angle)];
    mesh.position.set(at[0] + p.x * c - p.y * n, at[1] + p.x * n + p.y * c, at[2] + p.z);
    mesh.rotation.z = angle + p.turn;
    mesh.scale.z = p.high;
    mesh.updateMatrixWorld(true);
    this.casting.version++;
  }

  highlight(state: House["state"], accent: string): void {
    this.state = state;
    this.accent.value.set(accent);
    for (const l of this.scenes()) for (const s of l.shown.values()) this.mark(s);
  }

  /** Other colors for everything, as when a scheme is switched or tried out [COLOR-09]. */
  setLook(look: Look): void {
    this.look = look;
    this.repaint();
  }

  /** Shows what a click would paint; nothing puts it back [COLOR-08]. */
  tryOut(trial: Trial | undefined): void {
    if (!trial && !this.trial) return;
    this.trial = trial;
    this.repaint();
  }

  private repaint(): void {
    for (const l of this.scenes()) for (const s of l.shown.values()) this.paint(s);
  }

  /** Only what it is now: a new shape brings its own colors. */
  private paint(s: Shown): void {
    const at = s.mesh.userData.at as { building: string; level: string };
    const skins = s.piece.surfaces.map((x) =>
      this.trial?.covers(x, at) ? this.trial.skin(x) : skinOf(x, this.look),
    );
    const key = skins.map((x) => `${x.color}${x.pattern ?? ""}${x.second ?? ""}`).join();
    if (key === s.painted) return;
    s.painted = key;
    this.slots.paint(s.slots, skins);
  }

  /** Everything on screen is up to date. */
  get settled(): boolean {
    return this.source.settled;
  }

  dispose(): void {
    this.source.dispose();
    this.slots.dispose();
    for (const m of [...this.solid, ...this.glass]) m.dispose();
    this.daylight.dispose();
    this.pencil.dispose();
    this.edges.dispose();
    this.cutFace.dispose();
    this.cutEdge.dispose();
  }

  private syncLevel(
    scene: LevelScene,
    pieces: readonly Piece[],
    at: { building: string; level: string },
  ): void {
    const now = new Set<string>();
    for (const p of pieces) {
      now.add(p.id);
      const old = scene.shown.get(p.id);
      if (!old) {
        scene.shown.set(p.id, this.add(isRoof(p) ? scene.roofs : scene.group, p, at));
        continue;
      }
      // Take the new one first: they may well share a mesh.
      this.source.hold(p.key, p.spec);
      if (old.next) this.source.release(old.next.key);
      old.next = p;
    }
    for (const [id, s] of scene.shown)
      if (!now.has(id)) {
        this.drop(s);
        scene.shown.delete(id);
      }
  }

  private add(group: Group, piece: Piece, at: { building: string; level: string }): Shown {
    this.source.hold(piece.key, piece.spec);
    const mesh = new Mesh(undefined, (piece.glass ? this.glass : this.solid)[0]);
    const lines = new LineSegments(undefined, this.edges);
    lines.raycast = () => {};
    lines.visible = !piece.glass;
    if (!piece.glass && !piece.spec.land) mesh.layers.enable(CASTS);
    mesh.add(lines);
    mesh.visible = false;
    if (piece.item)
      mesh.userData.item = (
        piece.item.kind === "feature" ? piece.item : { ...at, ...piece.item }
      ) as HouseItem;
    const slots = this.slots.take();
    this.table.value = this.slots.texture;
    mesh.userData.at = at;
    useSlots(mesh, slots);
    group.add(mesh);
    const shown: Shown = { mesh, lines, slots, piece, ready: false };
    // Nothing is shown yet, so what it is now is also what it's turning into.
    shown.next = piece;
    this.paint(shown);
    this.source.hold(piece.key, piece.spec);
    this.mark(shown);
    return shown;
  }

  private drop(s: Shown): void {
    this.dropCap(s);
    s.mesh.removeFromParent();
    this.source.release(s.piece.key);
    if (s.next) this.source.release(s.next.key);
    this.slots.mark(s.slots, "none");
    this.slots.give(s.slots);
  }

  /** Shows the pieces whose meshes have come. */
  private settle(): void {
    for (const { shown } of this.scenes())
      for (const s of shown.values()) {
        const made = s.next && this.source.get(s.next.key);
        if (!s.next || !made) continue;
        const { piece, next } = s;
        s.mesh.geometry = made.faces;
        s.lines.geometry = made.edges;
        s.mesh.visible = s.ready = true;
        s.piece = next;
        s.mesh.userData.piece = next;
        this.paint(s);
        s.next = undefined;
        this.pose(s);
        this.source.release(piece.key);
      }
    this.group.updateMatrixWorld(true);
    this.casting.version++;
  }

  private mark({ mesh, slots }: Shown): void {
    const item = mesh.userData.item as HouseItem | undefined;
    const mark: Mark = !item
      ? "none"
      : this.state.selected(item)
        ? "selected"
        : this.state.hovered(item)
          ? "hovered"
          : "none";
    this.slots.mark(slots, mark);
  }
}

const doorOf = ({ mesh }: Shown) => {
  const i = mesh.userData.item as Extract<HouseItem, { level: string }>;
  return `${i.building}/${i.level}/${i.id}`;
};

const isRoof = (p: Piece) => p.item?.kind === "roof" || p.item?.kind === "dormer";

const reaches = new WeakMap<Piece, readonly number[]>();

/** Points in its level that show how far a piece reaches. */
function corners(piece: Piece): readonly number[] {
  const known = reaches.get(piece);
  if (known) return known;
  const { spec, at, angle } = piece;
  const out: number[] = [];
  // A roof's faces are in the level's own coordinates already.
  for (const [x, y, z] of (spec.roof?.own.faces ?? []).flat(2)) out.push(x, y, z);
  // The box around all its blocks: it's turned like the piece, so it's no larger than that.
  const box = new Box3();
  const p = new Vector3();
  for (const { outline, z: span, upright } of spec.prisms)
    for (const [x, v] of outline[0] ?? [])
      for (const w of span) box.expandByPoint(upright ? p.set(x, w, v) : p.set(x, v, w));
  if (!box.isEmpty()) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z])
          out.push(at[0] + x * c - y * s, at[1] + x * s + y * c, at[2] + z);
  }
  reaches.set(piece, out);
  return out;
}
