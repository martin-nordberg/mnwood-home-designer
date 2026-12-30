/**
 * The roofs of a building, worked out (design §8) [ROOF-01 to ROOF-03, ROOF-05]: their edges with
 * the settings of each, the solved surface, and what's needed to join them with the walls and with
 * each other. Heights are above the building's zero.
 */

import { GLASS_THICKNESS } from "../data/roofs.ts";
import {
  buildRoof,
  FLAT_PITCH,
  type RoofEdgeSpec,
  type RoofResult,
  type RoofSpec,
  type RoofStyle,
  styleEdges,
} from "../geometry/roofs/roof.ts";
import type { RoofBody, RoofSolid } from "../geometry/solids.ts";
import { floorHeights } from "../model/levels.ts";
import type { Building, Level, LevelId, Roof, RoofEdge, RoofId } from "../model/types.ts";
import { type ChimneyPlan, chimneyPlans, levelChimneys } from "./chimneys.ts";
import { type DormerPlan, dormerPlan } from "./dormers.ts";
import { inArea, roomAreas } from "./levelGraph.ts";
import { outerFaces } from "./matching.ts";
import { footprint, inside, openRegions, type Region, type RegionEdge } from "./regions.ts";
import { inPolygon, type P2, polygonArea } from "./wallGraph.ts";

export interface RoofEdgePlan extends RegionEdge {
  /** What applies to it, whether it's its own or the roof's. */
  spec: RoofEdgeSpec;
  /** Its own settings. */
  own?: RoofEdge;
}

export interface RoofPlan {
  id: RoofId;
  roof: Roof;
  level: LevelId;
  /** The floor of the level it stands on. */
  floor: number;
  /** Where the slopes cross the outside of the walls, on top. */
  bearing: number;
  edges: RoofEdgePlan[];
  result: RoofResult;
  /** For the walls and ceilings under it. None if it can't be worked out. */
  body?: RoofBody;
  /** The roof itself, cut where it meets others. */
  solid?: RoofSolid;
  dormers: DormerPlan[];
  /** Over a room, instead of a porch with nothing but posts. */
  covers: boolean;
}

/** The level on top that takes the place of a roof. An attic is inside it. */
export function levelAbove(b: Building, id: LevelId): Level | undefined {
  const next = b.levels[b.levelOrder[b.levelOrder.indexOf(id) + 1] as LevelId];
  return next?.attic ? undefined : next;
}

export const regionsOf = (b: Building, id: LevelId): Region[] => {
  const level = b.levels[id];
  return level ? openRegions(level, levelAbove(b, id)) : [];
};

export const regionPolygon = (r: { edges: readonly { a: P2 }[] }): P2[] => r.edges.map((e) => e.a);

/** The region a roof covers: the one its mark is in, or the only one there is. */
export function regionFor(regions: readonly Region[], at: { x: number; y: number }) {
  return (
    regions.find((r) => inPolygon([at.x, at.y], regionPolygon(r))) ??
    (regions.length === 1 ? regions[0] : undefined)
  );
}

function edgesOf(b: Building, roof: Roof): RegionEdge[] {
  if ("points" in roof.outline) {
    const p = roof.outline.points.map((q): P2 => [q.x, q.y]);
    const ccw = polygonArea(p) < 0 ? p.reverse() : p;
    return drawnEdges(ccw, b.levels[roof.level]);
  }
  return regionFor(regionsOf(b, roof.level), roof.outline.seed)?.edges ?? [];
}

/** The edges of an outline of its own. The house stands along some of them, as at a porch. */
export function drawnEdges(outline: readonly P2[], level: Level | undefined): RegionEdge[] {
  const faces = level ? outerFaces(level) : [];
  const parts = level ? footprint(level) : [];
  const built = (p: P2) => parts.some((o) => inPolygon(p, o));
  return outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length] as P2;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const n: P2 = [u[1], -u[0]];
    const covered = faces.reduce((sum, f) => {
      if (f.out[0] * n[0] + f.out[1] * n[1] > -0.999) return sum;
      if (Math.abs(a[0] * f.out[0] + a[1] * f.out[1] - f.off) > 0.5) return sum;
      const along = (p: P2) => p[0] * -f.out[1] + p[1] * f.out[0];
      const [p, q] = [along(a), along(b)];
      return sum + Math.max(0, Math.min(f.to, Math.max(p, q)) - Math.max(f.from, Math.min(p, q)));
    }, 0);
    const against = covered > l / 2;
    const beyond = (t: number, out: number): P2 => [
      a[0] + u[0] * t + n[0] * out,
      a[1] + u[1] * t + n[1] * out,
    ];
    // Only the narrower of two parts runs into the other one.
    const joins =
      !against &&
      l > 48 &&
      [18, l / 2, l - 18].every((t) => built(beyond(t, 12)) && built(beyond(t, -12)));
    let reach = 12;
    while (joins && reach < 1200 && built(beyond(l / 2, reach))) reach += 6;
    return { a, b, keys: [`e${i}`], against, ...(joins ? { joins: reach / 2 } : {}) };
  });
}

/** An edge this close to the outside of a wall belongs on it: walls are drawn by their other side. */
const FIT = 9;

/** A drawn outline, with its sides moved onto the outside of the walls they're close to. */
export function fitOutline(outline: readonly P2[], level: Level): P2[] {
  const faces = outerFaces(level);
  const lines = outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length] as P2;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const n: P2 = [u[1], -u[0]];
    let off = a[0] * n[0] + a[1] * n[1];
    let least = FIT;
    for (const f of faces) {
      const k = f.out[0] * n[0] + f.out[1] * n[1];
      if (Math.abs(k) < 0.9999) continue;
      const along = (p: P2) => p[0] * -f.out[1] + p[1] * f.out[0];
      const [p, q] = [along(a), along(b)];
      if (Math.min(f.to, Math.max(p, q)) - Math.max(f.from, Math.min(p, q)) < 12) continue;
      const d = f.off * Math.sign(k) - (a[0] * n[0] + a[1] * n[1]);
      if (Math.abs(d) >= least) continue;
      least = Math.abs(d);
      off = f.off * Math.sign(k);
    }
    return { n, off };
  });
  return lines.map(({ n, off }, i): P2 => {
    const { n: m, off: other } = lines[(i + lines.length - 1) % lines.length] as (typeof lines)[0];
    const d = m[0] * n[1] - m[1] * n[0];
    if (Math.abs(d) < 1e-6) return outline[i] as P2;
    return [(other * n[1] - off * m[1]) / d, (off * m[0] - other * n[0]) / d];
  });
}

/** An edge's own settings, found by any of its walls. */
export const ownEdge = (roof: Roof, e: RegionEdge): RoofEdge | undefined =>
  e.keys.map((k) => roof.edges[k]).find((x) => x !== undefined);

export function edgeSpec(roof: Roof, e: RegionEdge): RoofEdgeSpec {
  const own = ownEdge(roof, e);
  const upper = own?.upper === "none" ? undefined : (own?.upper ?? roof.upper);
  const kind = own?.type ?? (e.against ? "none" : "slope");
  return {
    kind,
    pitch: own?.pitch ?? roof.pitch,
    overhang: own?.overhang ?? (kind === "gable" ? e.joins : undefined) ?? roof.overhang,
    ...(upper ? { upper: { ...upper } } : {}),
    ...(own?.raise ? { raise: own.raise } : {}),
  };
}

/** Which edges are gables where a roof runs into another one or leans on a wall. */
function gables(
  edges: readonly RegionEdge[],
  attached: RegionEdge | undefined,
  style: RoofStyle,
): ((e: RegionEdge) => boolean) | undefined {
  if (!attached) return undefined;
  const way = (e: RegionEdge): P2 => {
    const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1;
    return [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l];
  };
  const u = way(attached);
  const same = (e: RegionEdge) => way(e)[0] * u[0] + way(e)[1] * u[1];
  // The side across from it: water runs off that way, and a wing's gable looks that way.
  const across = edges.reduce((x, y) => (same(y) < same(x) - 0.01 ? y : x));
  if (style === "shed" || style === "flat") return (e) => e !== across;
  if (attached.joins === undefined) return undefined;
  if (style === "hip" || style === "mansard") return (e) => e.joins !== undefined;
  return (e) => e.joins !== undefined || e === across;
}

/** One of the usual styles, as settings: only what differs from the roof's own is kept. */
export function styled(
  edges: readonly RegionEdge[],
  style: RoofStyle,
  pitch: number,
): Pick<Roof, "pitch" | "upper" | "edges"> {
  const specs = styleEdges(regionPolygon({ edges }), style, { pitch });
  const out: Roof["edges"] = {};
  const attached = edges.find((e) => e.joins !== undefined) ?? edges.find((e) => e.against);
  const gable = gables(edges, attached, style);
  edges.forEach((e, i) => {
    const key = e.keys[0] as string;
    if (e.against) return;
    if (gable ? gable(e) : specs[i]?.kind === "gable") out[key] = { type: "gable" };
  });
  // A roof that only slopes toward a taller wall would have nowhere to go.
  const slopes = edges.filter((e) => !e.against && !out[e.keys[0] as string]);
  const free = edges.filter((e) => !e.against);
  if (!slopes.length && free.length) {
    const length = (e: RegionEdge) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    const longest = free.reduce((x, y) => (length(y) > length(x) + 0.01 ? y : x));
    delete out[longest.keys[0] as string];
  }
  const two = specs.find((s) => s.upper);
  return {
    pitch: style === "flat" ? FLAT_PITCH : (two?.pitch ?? pitch),
    ...(two?.upper ? { upper: { ...two.upper } } : {}),
    edges: out,
  };
}

interface Solved {
  key: string;
  serial: number;
  plan: Omit<RoofPlan, "solid" | "dormers">;
}
const solved = new WeakMap<Roof, Solved>();
const joined = new WeakMap<Roof, { key: string; plan: RoofPlan }>();
let serials = 0;

function solve(b: Building, id: RoofId, floors: Map<LevelId, number>): Solved | undefined {
  const roof = b.roofs[id];
  const level = roof && b.levels[roof.level];
  if (!roof || !level) return undefined;
  const floor = floors.get(roof.level) as number;
  const thickness = roof.kind === "glass" ? GLASS_THICKNESS : roof.thickness;
  // Its underside meets the outside of the walls at the ceiling, so that it clears the rooms.
  const bearing = floor + level.ceiling + thickness + roof.raise;
  const edges = edgesOf(b, roof);
  const own = "points" in roof.outline;
  const covers = !own || overRoom(level, regionPolygon({ edges }));
  const key = JSON.stringify([floor, bearing, thickness, covers, edges]);
  const hit = solved.get(roof);
  if (hit?.key === key) return hit;
  const plans = edges.map((e): RoofEdgePlan => {
    const mine = ownEdge(roof, e);
    return { ...e, spec: edgeSpec(roof, e), ...(mine ? { own: mine } : {}) };
  });
  const spec: RoofSpec = {
    outline: regionPolygon({ edges }),
    edges: plans.map((e) => e.spec),
    bearing,
    unevenEaves: !roof.levelEaves,
  };
  const result: RoofResult = edges.length
    ? buildRoof(spec)
    : {
        ok: false,
        message: regionsOf(b, roof.level).length
          ? "It lost the walls it stood on."
          : "Nothing under it is open to the sky anymore.",
        edges: [],
        lid: [],
      };
  const body: RoofBody | undefined = result.ok
    ? {
        faces: result.roof.faces.map((f) => f.loops),
        eave: result.roof.eave,
        top: result.roof.top,
        walls: spec.outline,
        rest: Math.min(0, floor),
        thickness,
      }
    : undefined;
  const plan = {
    id,
    roof,
    level: roof.level,
    floor,
    bearing,
    edges: plans,
    result,
    covers,
    ...(body ? { body } : {}),
  };
  const next = { key, serial: ++serials, plan };
  solved.set(roof, next);
  return next;
}

/** Does it cover a room? */
export const overRoom = (level: Level, outline: readonly P2[]) =>
  [...roomAreas(level).values()].some((a) => {
    const p = inside(a.polygon);
    return inArea(p, a) && inPolygon(p, outline);
  });

const known = new WeakMap<Building, Map<RoofId, RoofPlan>>();

/** All of them, by ID. Those that look the same as before are the same objects. */
export function roofPlans(b: Building): ReadonlyMap<RoofId, RoofPlan> {
  const hit = known.get(b);
  if (hit) return hit;
  const out = new Map<RoofId, RoofPlan>();
  known.set(b, out);
  const ids = Object.keys(b.roofs);
  if (!ids.length) return out;
  const floors = floorHeights(b);
  const all = ids.flatMap((id) => solve(b, id, floors) ?? []);
  const tall = all.length ? towers(b, floors) : [];
  const chimneys = chimneyPlans(
    b,
    all.map((s) => s.plan),
    floors,
  );
  all.forEach((s, i) => {
    const { plan } = s;
    const near = all.filter((o) => o !== s && touches(o.plan, plan));
    const cuts = tall.filter((t) => t.level !== plan.level && t.base >= plan.floor);
    const mine = Object.entries(b.dormers).filter(([, d]) => d.roof === plan.id);
    const through = chimneys.map(({ outline, bottom, top }) => ({ outline, base: bottom, top }));
    const key = JSON.stringify([s.serial, near.map((o) => o.serial), cuts, mine, through]);
    const old = joined.get(plan.roof);
    if (old?.key === key) {
      out.set(plan.id, old.plan);
      return;
    }
    const dormers = mine.flatMap(([id, d]) => dormerPlan(plan, id, d) ?? []);
    const chimney = through.map(({ outline, base, top }) => ({
      outline,
      z: [base, top] as [number, number],
    }));
    for (const d of dormers) d.solid?.cuts.push(...chimney);
    const solid: RoofSolid | undefined = plan.body && {
      own: plan.body,
      layers: near.flatMap((o) => (all.indexOf(o) < i && o.plan.body ? [o.plan.body] : [])),
      rooms: [
        ...near.flatMap((o) => (o.plan.covers && o.plan.body ? [o.plan.body] : [])),
        ...dormers.flatMap((d) => d.body ?? []),
      ],
      cuts: [
        ...cuts.map(({ outline, base, top }) => ({ outline, z: [base, top] as [number, number] })),
        ...chimney,
      ],
    };
    const next: RoofPlan = { ...plan, dormers, ...(solid ? { solid } : {}) };
    joined.set(plan.roof, { key, plan: next });
    out.set(plan.id, next);
  });
  return out;
}

const standing = new WeakMap<Building, ChimneyPlan[]>();

/** The chimneys that show on a level. */
export function chimneysOn(b: Building, id: LevelId): ChimneyPlan[] {
  if (!Object.keys(b.chimneys).length) return [];
  let all = standing.get(b);
  if (!all) {
    all = chimneyPlans(b, [...roofPlans(b).values()]);
    standing.set(b, all);
  }
  return levelChimneys(b, id, all);
}

/** The levels as blocks, from the structure under their floors up to their ceilings. */
function towers(b: Building, floors: Map<LevelId, number>) {
  return b.levelOrder.flatMap((id) => {
    const level = b.levels[id] as Level;
    if (level.attic) return [];
    const z = floors.get(id) as number;
    return footprint(level).map((outline) => ({
      level: id,
      outline,
      base: z - level.floorThickness,
      top: z + level.ceiling,
    }));
  });
}

function touches(a: Pick<RoofPlan, "result">, b: Pick<RoofPlan, "result">): boolean {
  if (!a.result.ok || !b.result.ok) return false;
  const box = (o: readonly P2[]) => {
    const [x, y] = [o.map((p) => p[0]), o.map((p) => p[1])];
    return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] as const;
  };
  const [p, q] = [box(a.result.roof.outline), box(b.result.roof.outline)];
  return p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
}

/** The roofs to show and work on in a level's plan. In an attic, those are the ones over it. */
export function roofsAt(b: Building, id: LevelId): RoofPlan[] {
  const base = roofBase(b, id);
  return [...roofPlans(b).values()].filter((r) => r.level === id || r.level === base);
}

/** The level that this one's roofs stand on: for an attic, the one below. */
export const roofBase = (b: Building, id: LevelId): LevelId =>
  (b.levels[id]?.attic && b.levelOrder[b.levelOrder.indexOf(id) - 1]) || id;

/** The roofs that stand on a level, and those that its walls and ceilings reach. */
export function levelRoofs(b: Building, id: LevelId): { roofs: RoofPlan[]; covers: RoofPlan[] } {
  if (!Object.keys(b.roofs).length) return { roofs: [], covers: [] };
  const all = [...roofPlans(b).values()];
  const at = b.levelOrder.indexOf(id);
  const under = b.levels[id]?.attic ? b.levelOrder[at - 1] : undefined;
  return {
    roofs: all.filter((r) => r.level === id),
    covers: all.filter((r) => r.covers && r.body && (r.level === id || r.level === under)),
  };
}
