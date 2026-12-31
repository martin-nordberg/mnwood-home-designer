/** Floors that span too far, and walls that stand on nothing [HINT-01]. */

import { longWay } from "../derive/ceilings.ts";
import { inArea, levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { samples } from "../derive/openBelow.ts";
import type { P2, RoomArea, Segment } from "../derive/wallGraph.ts";
import { formatAbout } from "../model/format.ts";
import type { WallKind } from "../model/types.ts";
import type { Hint, LevelRule } from "./hint.ts";

const SPAN = 240;
/** Floors rest on these. */
const BEARING: readonly WallKind[] = ["exterior", "interior"];
/** And an outer wall also on posts. */
const HOLDING: readonly WallKind[] = [...BEARING, "railing", "glazed"];
/** How far a wall can stand out over the one below, as in a jetty. */
const JETTY = 24;
const EVERY = 6;

/** How far it is from a point to the nearest of some walls. */
function toWalls(walls: readonly Segment[], p: P2, u: P2): number {
  let least = Number.POSITIVE_INFINITY;
  for (const { from: a, to: b } of walls) {
    const e: P2 = [b[0] - a[0], b[1] - a[1]];
    const k = u[0] * e[1] - u[1] * e[0];
    if (Math.abs(k) < 1e-9) continue;
    const d: P2 = [a[0] - p[0], a[1] - p[1]];
    const t = (d[0] * e[1] - d[1] * e[0]) / k;
    const s = (d[0] * u[1] - d[1] * u[0]) / k;
    if (t > 0 && t < least && s >= -1e-6 && s <= 1 + 1e-6) least = t;
  }
  return least;
}

export const spanHints: LevelRule = ({ level, areas, graph, beside: { above }, item }) => {
  if (!above) return [];
  const floors = [...roomAreas(above)].flatMap(([id, a]) =>
    above.rooms[id]?.openToBelow ? [] : [a],
  );
  const walls = graph.segments.filter((s) => BEARING.includes(level.walls[s.wall]?.kind ?? "half"));
  /** Rooms with only a line between them are one space. */
  const parent = graph.rooms.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : root(parent[i] as number));
  for (const s of graph.segments)
    if (level.walls[s.wall]?.kind === "divider" && s.leftRoom >= 0 && s.rightRoom >= 0)
      parent[root(s.leftRoom)] = root(s.rightRoom);
  const spaces = new Map<number, { ids: string[]; span: number }>();
  for (const [id, area] of areas) {
    const work = level.rooms[id]?.ceilingTreatment?.kind;
    if (work === "beams" || work === "coffers") continue;
    const key = root(graph.rooms.indexOf(area as RoomArea));
    const space = spaces.get(key) ?? { ids: [], span: 0 };
    spaces.set(key, space);
    space.ids.push(id);
    const { u } = longWay(area);
    const v: P2 = [-u[1], u[0]];
    const across = (p: P2, w: P2) => toWalls(walls, p, w) + toWalls(walls, p, [-w[0], -w[1]]);
    for (const p of samples(area)) {
      if (!floors.some((a) => inArea(p, a))) continue;
      const span = Math.min(across(p, u), across(p, v));
      if (Number.isFinite(span)) space.span = Math.max(space.span, span);
    }
  }
  return [...spaces.values()].flatMap(({ ids, span }): Hint[] =>
    // Between the middles of its walls.
    span > SPAN + 6
      ? [
          {
            kind: "span",
            message: `${ids.map((id) => level.rooms[id]?.name).join(", ")}: ${formatAbout(Math.round(span))} across, with no wall or beam under the floor above`,
            items: ids.map((id) => item("room", id)),
          },
        ]
      : [],
  );
};

export const supportHints: LevelRule = ({ level, graph, beside: { below }, b, n, item }) => {
  // The first floor stands on its own foundation, and an attic's walls on its floor.
  if (!below || level.attic || n <= b.levelOrder.indexOf(b.firstFloor)) return [];
  const holding = levelSegments(below);
  const loose = new Map<string, number>();
  for (const s of graph.segments) {
    const kind = level.walls[s.wall]?.kind;
    if (s.leftRoom < 0 === s.rightRoom < 0 || !kind || !BEARING.includes(kind)) continue;
    const l = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
    let bad = 0;
    for (let x = EVERY / 2; x < l; x += EVERY) {
      const p: P2 = [
        s.from[0] + ((s.to[0] - s.from[0]) * x) / l,
        s.from[1] + ((s.to[1] - s.from[1]) * x) / l,
      ];
      if (!holding.some((h) => distance(h, p) <= JETTY + 0.1)) bad += EVERY;
    }
    if (bad) loose.set(s.wall, (loose.get(s.wall) ?? 0) + bad);
  }
  return [...loose].flatMap(([wall, length]): Hint[] =>
    length >= JETTY
      ? [
          {
            kind: "support",
            message: `Outer wall: no wall or post under ${formatAbout(length)} of it`,
            items: [item("wall", wall)],
          },
        ]
      : [],
  );
};

const levelSegments = (level: Parameters<typeof levelGraph>[0]) =>
  levelGraph(level).segments.filter((s) => HOLDING.includes(level.walls[s.wall]?.kind ?? "half"));

function distance({ from: a, to: b }: Segment, p: P2): number {
  const e: P2 = [b[0] - a[0], b[1] - a[1]];
  const k = ((p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1]) / (e[0] ** 2 + e[1] ** 2 || 1);
  const t = Math.max(0, Math.min(1, k));
  return Math.hypot(a[0] + e[0] * t - p[0], a[1] + e[1] * t - p[1]);
}
