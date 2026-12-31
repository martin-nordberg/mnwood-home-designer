/** How high a wall is where a door or window stands in it, under a roof too. */

import { headRise } from "../data/openingStyles.ts";
import type { Level, Opening } from "../model/types.ts";
import type { Beside } from "./beside.ts";
import { levelGraph } from "./levelGraph.ts";
import { onWall, openingAxes } from "./openings.ts";
import { atticFloor, roomOf, wallHeight } from "./pieces.ts";
import { roofHeight } from "./roofLines.ts";
import { wallUnder } from "./roofPieces.ts";
import type { P2 } from "./wallGraph.ts";

/** A door or window's frame needs this much wall over it. A cased opening can go all the way. */
const HEADER = 1.5;

export function tooTall(level: Level, o: Opening, beside: Beside): boolean {
  const wall = level.walls[o.host.wall];
  const w = openingAxes(level, o);
  const { segments, rooms } = levelGraph(level);
  const s = segments.find((x) => x.wall === o.host.wall && x.start <= o.at && x.end >= o.at);
  if (!wall || !w || !s) return false;
  const height = wallHeight(level, s, beside);
  const { covers = [], above } = beside;
  const attic = !!above?.attic && Object.keys(above.walls).length > 0;
  const beyond = [s.leftRoom, s.rightRoom].map((i) => roomOf(level, rooms[i])?.room);
  const how = wallUnder(level, wall, beyond, covers, attic);
  const floor = (covers[0]?.floor ?? 0) + (level.attic ? atticFloor(level, beside) : 0);
  const topAt = (p: P2) => {
    if (!how) return height;
    const under = covers.flatMap((c) => {
      const z = roofHeight(c, p);
      return z === undefined ? [] : [z - (c.body?.thickness ?? 0) - floor];
    });
    const roof = Math.max(how.keeps ? height : 0, ...under);
    return how.rises ? roof : Math.min(height, roof);
  };
  const least = wall.kind === "glazed" || o.type === "cased" ? 0 : HEADER;
  const top = o.sill + o.height;
  const half = o.width / 2;
  return [
    [-half, top - headRise(o)],
    [0, top],
    [half, top - headRise(o)],
  ].some(([x = 0, z = 0]) => z > topAt(onWall(w, o.at + x, (w.left + w.right) / 2)) - least + 0.01);
}
