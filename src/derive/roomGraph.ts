/** Which rooms one can walk between, and through what (design §11) [FLOW-05, SUITE-04]. */

import { isWindow } from "../data/openings.ts";
import type { Building, BuildingId, LevelId, RoomId, Variant } from "../model/types.ts";
import { inArea, levelGraph, roomAreas } from "./levelGraph.ts";
import { levelStairs } from "./stairs.ts";
import type { P2, WallGraph } from "./wallGraph.ts";

export const OUTSIDE = "outside";

/** A room; one that has no record of its own is known by its number. */
export type RoomKey = string;
export const roomKey = (b: BuildingId, l: LevelId, r: RoomId): RoomKey => `${b}/${l}/${r}`;

export interface Way {
  a: RoomKey;
  b: RoomKey;
  through: "door" | "garage" | "open" | "stairs";
  /** The opening or the stair. */
  id?: string;
}
export interface RoomGraph {
  ways: Way[];
  /** By room, and also the outdoors. */
  from: ReadonlyMap<RoomKey, Way[]>;
}

const graphs = new WeakMap<Variant["buildings"], RoomGraph>();

export function roomGraph({ buildings }: Pick<Variant, "buildings">): RoomGraph {
  const hit = graphs.get(buildings);
  if (hit) return hit;
  const ways = Object.entries(buildings).flatMap(([id, b]) => waysIn(id, b));
  const from = new Map<RoomKey, Way[]>();
  for (const w of ways)
    for (const k of [w.a, w.b]) {
      const list = from.get(k);
      if (list) list.push(w);
      else from.set(k, [w]);
    }
  const made = { ways, from };
  graphs.set(buildings, made);
  return made;
}

function waysIn(id: BuildingId, b: Building): Way[] {
  const out: Way[] = [];
  const first = b.levelOrder.indexOf(b.firstFloor);
  /** The room at a place. */
  const at = new Map<LevelId, (p: P2) => RoomKey | undefined>();
  b.levelOrder.forEach((l, n) => {
    const level = b.levels[l];
    if (!level) return;
    const graph = levelGraph(level);
    const names = new Map([...roomAreas(level)].map(([room, a]) => [a, room]));
    const key = (i: number): RoomKey | undefined => {
      const a = graph.rooms[i];
      // Doors upstairs lead to balconies at most. Those of a basement can lead into the yard.
      return a ? roomKey(id, l, names.get(a) ?? `#${i}`) : n <= first ? OUTSIDE : undefined;
    };
    at.set(l, (p) => key(roomAt(graph, p)));
    const join = (s: { leftRoom: number; rightRoom: number }, way: Pick<Way, "through" | "id">) => {
      const [a, c] = [key(s.leftRoom), key(s.rightRoom)];
      if (a && c && a !== c) out.push({ a, b: c, ...way });
    };
    for (const s of graph.segments)
      if (level.walls[s.wall]?.kind === "divider") join(s, { through: "open" });
    for (const [o, { type, at: along, host, sill }] of Object.entries(level.openings)) {
      if (isWindow(type) || sill > 20) continue;
      const s = graph.segments.find(
        (x) => x.wall === host.wall && x.start <= along && x.end >= along,
      );
      if (s) join(s, { through: type === "garage" ? "garage" : "door", id: o });
    }
  });
  for (const l of b.levelOrder)
    for (const s of levelStairs(b, l).stairs) {
      const [p, q] = [s.path[0], s.path[1]];
      const [y, z] = [s.path.at(-2), s.path.at(-1)];
      if (!p || !q || !y || !z) continue;
      const foot = s.stair.drop === undefined ? at.get(s.from)?.(beyond(q, p)) : OUTSIDE;
      const to = s.stair.drop === undefined ? s.to : s.from;
      const top = to && at.get(to)?.(beyond(y, z));
      if (foot && top && foot !== top) out.push({ a: foot, b: top, through: "stairs", id: s.id });
    }
  return out;
}

/** A step farther on from the end of a line. */
function beyond(a: P2, b: P2): P2 {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [b[0] + ((b[0] - a[0]) / l) * 12, b[1] + ((b[1] - a[1]) / l) * 12];
}
const roomAt = (g: WallGraph, p: P2) => g.rooms.findIndex((a) => inArea(p, a));

/** All one can get to, passing only through some of the rooms. */
export function reachable(
  { from }: RoomGraph,
  starts: Iterable<RoomKey>,
  through: (k: RoomKey) => boolean,
): Set<RoomKey> {
  const seen = new Set<RoomKey>(starts);
  const next = [...seen];
  for (let k = next.pop(); k !== undefined; k = next.pop()) {
    for (const w of from.get(k) ?? []) {
      const to = w.a === k ? w.b : w.a;
      if (seen.has(to)) continue;
      seen.add(to);
      if (through(to)) next.push(to);
    }
  }
  return seen;
}
