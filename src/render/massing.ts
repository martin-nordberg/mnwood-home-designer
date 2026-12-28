/**
 * The buildings as plain solids: every wall as a block of its full height. It gives the views
 * something to show, pick and orbit until Phase 1 derives real walls with their openings.
 */

import {
  Box3,
  type BufferGeometry,
  Color,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Shape,
} from "three";
import type { SelItem } from "../app/selection.ts";
import { levelGraph } from "../derive/levelGraph.ts";
import { WALL_DEFAULTS } from "../model/factory.ts";
import { floorHeights } from "../model/levels.ts";
import type { Building, BuildingId, Level, LevelId, Variant, Wall } from "../model/types.ts";

type WallItem = Extract<SelItem, { kind: "wall" }>;

const WALL_COLOR = { exterior: "#cfc8bb", other: "#dcd9d2" };

export class Massing {
  readonly group = new Group();
  private readonly buildings = new Map<string, { source: Building; group: Group }>();
  private readonly edges = new LineBasicMaterial({ color: "#39424e" });
  private state: { selected: (i: WallItem) => boolean; hovered: (i: WallItem) => boolean } = {
    selected: () => false,
    hovered: () => false,
  };

  constructor(private accent = "#6fa8dc") {}

  /** Rebuilds only the buildings that changed. */
  sync(variant: Variant): void {
    for (const [id, old] of this.buildings)
      if (variant.buildings[id] !== old.source) {
        this.group.remove(old.group);
        disposeAll(old.group);
        this.buildings.delete(id);
      }
    for (const [id, source] of Object.entries(variant.buildings)) {
      if (this.buildings.has(id)) continue;
      const group = this.build(id, source);
      this.buildings.set(id, { source, group });
      this.group.add(group);
    }
    this.group.updateMatrixWorld(true);
    this.paint();
  }

  /** A plan shows one level; other views show everything. */
  showOnly(building: BuildingId | undefined, level: LevelId | undefined): void {
    for (const [id, { group }] of this.buildings)
      for (const g of group.children)
        g.visible = level === undefined || (id === building && g.userData.level === level);
  }

  highlight(state: Massing["state"], accent: string): void {
    this.state = state;
    this.accent = accent;
    this.paint();
  }

  bounds(of?: (o: Object3D) => boolean): Box3 {
    const box = new Box3();
    this.group.traverse((o) => {
      if (o instanceof Mesh && (!of || of(o))) box.expandByObject(o);
    });
    return box;
  }

  dispose(): void {
    disposeAll(this.group);
    this.edges.dispose();
  }

  private build(id: string, b: Building): Group {
    const out = new Group();
    out.position.set(b.place.x, b.place.y, b.place.floorZ);
    out.rotation.z = (b.place.angle * Math.PI) / 180;
    const floors = floorHeights(b);
    for (const [levelId, level] of Object.entries(b.levels)) {
      const g = new Group();
      g.userData.level = levelId;
      g.position.z = floors.get(levelId) ?? 0;
      for (const mesh of this.walls(level, { kind: "wall", building: id, level: levelId }))
        g.add(mesh);
      out.add(g);
    }
    return out;
  }

  private *walls(level: Level, at: Omit<WallItem, "id">): Generator<Mesh> {
    for (const s of levelGraph(level).segments) {
      const wall = level.walls[s.wall] as Wall;
      if (wall.kind === "divider" || s.polygon.length < 3) continue;
      const height = wall.height ?? WALL_DEFAULTS[wall.kind].height ?? level.ceiling;
      const shape = new Shape();
      for (const [i, [x, y]] of s.polygon.entries()) i ? shape.lineTo(x, y) : shape.moveTo(x, y);
      const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
      const mesh = new Mesh(
        geometry,
        new MeshStandardMaterial({
          roughness: 0.9,
          polygonOffset: true, // behind its edge lines
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }),
      );
      mesh.userData.item = { ...at, id: s.wall } satisfies WallItem;
      mesh.userData.color = wall.kind === "exterior" ? WALL_COLOR.exterior : WALL_COLOR.other;
      const lines = new LineSegments(new EdgesGeometry(geometry, 20), this.edges);
      lines.raycast = () => {};
      mesh.add(lines);
      yield mesh;
    }
  }

  private paint(): void {
    const accent = new Color(this.accent);
    this.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const m = o.material as MeshStandardMaterial;
      const item = o.userData.item as WallItem;
      m.color.set(this.state.selected(item) ? accent : o.userData.color);
      m.emissive.copy(accent).multiplyScalar(this.state.hovered(item) ? 0.25 : 0);
    });
  }
}

function disposeAll(root: Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh || o instanceof LineSegments)) return;
    (o.geometry as BufferGeometry).dispose();
    if (o instanceof Mesh) (o.material as MeshStandardMaterial).dispose();
  });
}
