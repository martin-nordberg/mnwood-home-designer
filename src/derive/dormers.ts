/**
 * Dormers (design §8.4) [ROOF-04]: small roofs with three walls, standing on a slope of another
 * roof. What's worked out here is where they start and how far back they run into that slope.
 */

import { buildRoof, type RoofEdgeSpec, type RoofResult } from "../geometry/roofs/roof.ts";
import type { RoofBody, RoofSolid } from "../geometry/solids.ts";
import type { Dormer, DormerId, RoofId } from "../model/types.ts";
import { roofHeight } from "./roofLines.ts";
import type { RoofPlan } from "./roofs.ts";
import type { P2 } from "./wallGraph.ts";

export const DORMER_WALL = 5;
const THICKNESS = 6;
const OVERHANG = 8;

export interface DormerPlan {
  id: DormerId;
  dormer: Dormer;
  roof: RoofId;
  /** Along the edge, and in from it. */
  u: P2;
  w: P2;
  /** The middle of its front, on the outside of the wall. */
  front: P2;
  /** How far it runs back. */
  back: number;
  /** The outside of its walls: from the front, counter-clockwise. */
  outline: P2[];
  /** The roof's surface where its front stands. */
  base: number;
  result: RoofResult;
  body?: RoofBody;
  solid?: RoofSolid;
  /** The middles of its windows along its front, and their sill. */
  windows: number[];
  sill: number;
  problem?: string;
}

type Host = Pick<RoofPlan, "id" | "edges" | "result" | "bearing" | "body">;

export function dormerPlan(host: Host, id: DormerId, dormer: Dormer): DormerPlan | undefined {
  const e = host.edges.find((x) => x.keys.includes(dormer.edge));
  if (!e || !host.body) return undefined;
  const long = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1;
  const u: P2 = [(e.b[0] - e.a[0]) / long, (e.b[1] - e.a[1]) / long];
  const w: P2 = [-u[1], u[0]];
  const at = (t: number, s: number): P2 => [
    e.a[0] + u[0] * (dormer.along + t) + w[0] * (dormer.up + s),
    e.a[1] + u[1] * (dormer.along + t) + w[1] * (dormer.up + s),
  ];
  const half = dormer.width / 2;
  const front = at(0, 0);
  const base = roofHeight(host, front);
  const problems: string[] = [];
  if (e.spec.kind !== "slope") problems.push("the side of the roof it stands on isn't a slope");
  if (base === undefined) problems.push("it's off its roof");
  const foot = base ?? host.bearing;
  const bearing = foot + dormer.wallHeight + THICKNESS;
  const rise = dormer.pitch / 12;
  const ridge = bearing + half * rise;
  const over = (s: number) =>
    dormer.type === "gable"
      ? ridge
      : dormer.type === "shed"
        ? bearing + s * rise
        : Math.min(ridge, bearing + s * rise);
  // Back until the main roof is higher than its own, or no farther than the main one's ridge.
  let back = 12;
  let highest = foot;
  let meets = false;
  for (let s = 0; s < 1200; s += 3) {
    const z = roofHeight(host, at(0, s));
    if (z === undefined || z < highest - 0.01) break;
    highest = z;
    back = Math.max(12, s);
    if (z >= over(s) + 0.5) {
      meets = true;
      break;
    }
  }
  if (!meets && base !== undefined)
    problems.push(
      "it's higher than the roof behind it. Make it lower or narrower, or move it down",
    );
  const outline = [at(-half, 0), at(half, 0), at(half, back), at(-half, back)];
  if (outline.slice(0, 2).some((p) => roofHeight(host, p) === undefined))
    problems.push("it runs past the end of its slope");
  const slope: RoofEdgeSpec = { kind: "slope", pitch: dormer.pitch, overhang: OVERHANG };
  const gable: RoofEdgeSpec = { ...slope, kind: "gable" };
  const inside: RoofEdgeSpec = { ...gable, overhang: 0 };
  const edges =
    dormer.type === "gable"
      ? [gable, slope, inside, slope]
      : dormer.type === "shed"
        ? [slope, gable, inside, gable]
        : [slope, slope, inside, slope];
  const result = buildRoof({ outline, edges, bearing });
  const body: RoofBody | undefined = result.ok
    ? {
        faces: result.roof.faces.map((f) => f.loops),
        eave: result.roof.eave,
        top: result.roof.top,
        walls: outline,
        rest: host.body.rest,
        thickness: THICKNESS,
      }
    : undefined;
  if (!result.ok) problems.push("its roof can't be worked out");
  const { count, width, height } = dormer.windows;
  const room = dormer.width - 2 * DORMER_WALL;
  if (count * (width + 6) > room + 6) problems.push("its windows are wider than its front");
  if (height + 8 > dormer.wallHeight && dormer.type !== "gable")
    problems.push("its windows are higher than its front");
  return {
    id,
    dormer,
    roof: host.id,
    u,
    w,
    front,
    back,
    outline,
    base: foot,
    result,
    ...(body
      ? { body, solid: { own: body, layers: [host.body], rooms: [host.body], cuts: [] } }
      : {}),
    windows: Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * room),
    sill: foot + Math.max(4, Math.min((dormer.wallHeight - height) / 2, 30)),
    ...(problems.length ? { problem: problems[0] } : {}),
  };
}

/** What a new one is like: with full-size windows if there's room for them below the ridge. */
export function newDormer(
  type: Dormer["type"],
  pitch: number,
  /** From where its front stands to the ridge: up, and in. */
  room: { up: number; back: number },
): Pick<Dormer, "type" | "width" | "wallHeight" | "pitch" | "windows"> {
  const shed = type === "shed";
  const width = shed ? 120 : 60;
  const own = shed ? Math.max(1, Math.round(pitch / 3)) : pitch;
  const rise = ((shed ? room.back : width / 2) * own) / 12;
  const most = Math.floor(room.up - THICKNESS - rise - 3);
  const wallHeight = Math.max(18, Math.min(shed ? 48 : 54, most));
  return {
    type,
    width,
    wallHeight,
    pitch: own,
    windows: {
      type: wallHeight < 42 ? "casement" : "doubleHung",
      count: shed ? 2 : 1,
      width: 30,
      height: Math.min(36, wallHeight - 9),
    },
  };
}
