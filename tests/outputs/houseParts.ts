/** The solids of a building, as the elevations get them from the 3-D view. */

import { Matrix4 } from "three";
import { besideLevel } from "../../src/derive/beside.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import type { Kernel } from "../../src/geometry/kernel/interface.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import { floorHeights } from "../../src/model/levels.ts";
import type { Building } from "../../src/model/types.ts";
import type { LinePart, LineView } from "../../src/outputs/hiddenLines.ts";

export function houseParts(k: Kernel, b: Building): LinePart[] {
  const floors = floorHeights(b);
  return Object.entries(b.levels).flatMap(([id, level]) =>
    levelPieces(level, besideLevel(b, id)).flatMap((p): LinePart[] => {
      if (p.id.startsWith("ceiling:")) return [];
      const { positions, edges } = buildSolid(k, p.spec);
      const matrix = new Matrix4()
        .makeRotationZ(p.angle)
        .setPosition(p.at[0], p.at[1], p.at[2] + (floors.get(id) ?? 0))
        .toArray();
      return [{ positions, matrix, ...(p.glass ? {} : { edges }) }];
    }),
  );
}

export const FRONT: LineView = { right: [1, 0, 0], up: [0, 0, 1], dir: [0, 1, 0] };
