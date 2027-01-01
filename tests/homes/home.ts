/** What the reference homes' tests share: naming rooms, and looking at a whole house. */

import { planProblems } from "../../src/app/planProblems.ts";
import { type RoomChange, updateRoom } from "../../src/commands/roomEdits.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import type { Choice } from "../../src/derive/cabinetPlaces.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { roofPlans } from "../../src/derive/roofs.ts";
import { walkGrid } from "../../src/flow/grid.ts";
import { findRoute, type Spot, spotNear } from "../../src/flow/route.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import { wrapFile } from "../../src/model/factory.ts";
import { floorHeights } from "../../src/model/levels.ts";
import type { Building, FixtureKind, Level, Variant } from "../../src/model/types.ts";
import { decodeFile, encodeFile } from "../../src/persistence/codec.ts";
import type { drive } from "../tools/drive.ts";

export type XY = [number, number];
type Drive = ReturnType<typeof drive>;

const k = await createManifoldKernel();

export function home(d: Drive) {
  const roof = () => {
    const [r] = [...roofPlans(b()).values()];
    if (!r) throw new Error("no roof");
    return r;
  };
  const { store, place, ui, selection } = d.session;
  const building = place().buildingId as string;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const b = () => variant().buildings[building] as Building;
  return {
    d,
    store,
    building,
    variant,
    b,
    level: (id: string) => b().levels[id] as Level,
    go: (level: string) => ui.choose(building, level),
    clicks(tool: "door" | "window" | "opening", at: XY[]) {
      d.use(tool);
      for (const p of at) d.click(p);
    },
    /** A cabinet or what goes in one, by a click, or a run of them by a drag. */
    cabinet(what: Choice, a: XY, b?: XY) {
      ui.setDrawing({ cabinet: what });
      d.use("cabinet");
      d.hover(a);
      if (b) d.drag(a, b);
      else d.click(a);
    },
    fixture(kind: FixtureKind, p: XY) {
      ui.setDrawing({ fixture: kind });
      d.use("fixture");
      d.hover(p);
      d.click(p);
    },
    /** Chooses the room at a point and changes it. */
    room([x, y]: XY, change: RoomChange) {
      d.use("select");
      d.click([x, y]);
      const item = selection.items()[0];
      if (item?.kind !== "room") throw new Error(`no room at ${x}, ${y}`);
      const level = place().levelId as string;
      store.dispatch(updateRoom, { building, level, id: item.id, ...change });
    },
    roof,
    /** The roof's edge farthest to the right. */
    rightEdge: () => [...roof().edges].sort((p, q) => q.a[0] + q.b[0] - p.a[0] - p.b[0])[0],
    problems: () => planProblems(variant()).map((p) => p.message),
    /** Builds everything, and gives how far it reaches: least and most along x, y and z. */
    extent() {
      const lo = [Infinity, Infinity, Infinity];
      const hi = [-Infinity, -Infinity, -Infinity];
      const floors = floorHeights(b());
      for (const id of b().levelOrder)
        for (const p of levelPieces(b().levels[id] as Level, besideLevel(b(), id))) {
          const { positions } = buildSolid(k, p.spec);
          if (!positions.length) throw new Error(`nothing in ${p.id}`);
          if (!positions.every(Number.isFinite)) throw new Error(`broken: ${p.id}`);
          for (let i = 0; i < positions.length; i++) {
            const at = (positions[i] as number) + (i % 3 === 2 ? (floors.get(id) ?? 0) : 0);
            lo[i % 3] = Math.min(lo[i % 3] as number, at);
            hi[i % 3] = Math.max(hi[i % 3] as number, at);
          }
        }
      return { lo, hi };
    },
    /** Feet walked from outside the front to a point, if one can get there. */
    walkTo(to: XY, z = 0, from: XY = [10, -8]) {
      const g = walkGrid(variant());
      const spot = ([x, y]: XY, at: number) => spotNear(g, [x * 12, y * 12], at) as Spot;
      const start = spot(from, -12);
      if (g.sheets[start.sheet]?.kind !== "outside") throw new Error("not outside");
      const r = findRoute(g, start, spot(to, z));
      return r && r.length / 12;
    },
    async saved() {
      const r = await decodeFile(await encodeFile(wrapFile(store.current())));
      return r.ok ? r.file.design.variants : undefined;
    },
  };
}
