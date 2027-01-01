/** What the reference homes' tests share: naming rooms, and looking at a whole house. */

import { flush } from "solid-js";
import { planProblems } from "../../src/app/planProblems.ts";
import { type OpeningChange, updateOpening } from "../../src/commands/openings.ts";
import { type RoomChange, updateRoom } from "../../src/commands/roomEdits.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import type { Choice } from "../../src/derive/cabinetPlaces.ts";
import { onWall, openingAxes } from "../../src/derive/openings.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { roofPlans } from "../../src/derive/roofs.ts";
import { walkGrid } from "../../src/flow/grid.ts";
import { findRoute, type Spot, spotNear } from "../../src/flow/route.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import { wrapFile } from "../../src/model/factory.ts";
import { floorHeights } from "../../src/model/levels.ts";
import type { Building, FixtureKind, Level, RoomUse, Variant } from "../../src/model/types.ts";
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
    go(level: string, inside = building) {
      ui.choose(inside, level);
      flush();
    },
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
    walls(...of: [XY, XY][]) {
      d.use("wall");
      for (const [a, b] of of) d.drag(a, b);
    },
    /** Rooms by a point in each. */
    rooms(...of: [string, RoomUse, XY, RoomChange?][]) {
      for (const [name, use, at, more] of of) this.room(at, { name, use, ...more });
    },
    /** The room with a name, on the level that's being drawn. */
    named(name: string) {
      const level = place().levelId as string;
      const id = Object.entries(d.level().rooms).find(([, r]) => r.name === name)?.[0];
      if (!id)
        throw new Error(
          `no ${name}: ${place().levelId} ${Object.values(d.level().rooms).map((r) => r.name)}`,
        );
      return { building: place().buildingId as string, level, id };
    },
    /** The same, as commands for a room's walls and ceiling want it. */
    at(name: string) {
      const { id, ...at } = this.named(name);
      return { ...at, room: id };
    },
    /** Changes the windows within a foot or so of some places. */
    openings(at: XY[], change: OpeningChange) {
      const level = place().levelId as string;
      const ids = at.map(([x, y]) => {
        const near = Object.entries(d.level().openings).map(([id, o]) => {
          const w = openingAxes(d.level(), o);
          const [px, py] = w ? onWall(w, o.at, 0) : [Infinity, Infinity];
          return { id, far: Math.hypot(px - x * 12, py - y * 12) };
        });
        const best = near.sort((p, q) => p.far - q.far)[0];
        if (!best || best.far > 18) throw new Error(`no opening at ${x}, ${y}`);
        return best.id;
      });
      store.dispatch(updateOpening, {
        building: place().buildingId as string,
        level,
        ids,
        change,
      });
    },
    /** Chooses the room at a point and changes it. */
    room([x, y]: XY, change: RoomChange) {
      d.use("select");
      d.click([x, y]);
      const item = selection.items()[0];
      if (item?.kind !== "room") throw new Error(`no room at ${x}, ${y}`);
      const level = place().levelId as string;
      const building = place().buildingId as string;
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
          // There's none left where the room above is open to this one.
          if (!positions.length && p.spec.ceiling?.less) continue;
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
