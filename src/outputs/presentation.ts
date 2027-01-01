/** What the presentation page says about a building [OUT-05]. */

import { levelArea } from "../derive/dimensions.ts";
import { headroom } from "../derive/headroom.ts";
import { levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { formatAbout, formatArea } from "../model/format.ts";
import type { Building, RoomUse } from "../model/types.ts";

/** Not a part of the living area. */
const COLD: readonly RoomUse[] = ["garage", "workshop", "storage", "porch", "utility"];

export function pageFacts(b: Building): [string, string][] {
  const out: [string, string][] = [];
  let total = 0;
  const uses = new Map<RoomUse, number>();
  for (const id of [...b.levelOrder]) {
    const level = b.levels[id];
    if (!level) continue;
    const areas = roomAreas(level);
    for (const r of areas.keys()) {
      const use = level.rooms[r]?.use ?? "other";
      uses.set(use, (uses.get(use) ?? 0) + 1);
    }
    const lived = [...areas.keys()].some((r) => !COLD.includes(level.rooms[r]?.use ?? "other"));
    const { outside } = levelArea(level, areas, headroom(b, id)?.areas);
    if (!outside || !lived) continue;
    total += outside;
    out.push([level.name, formatArea(outside)]);
  }
  if (out.length > 1) out.push(["In all", formatArea(total)]);
  const count = (use: RoomUse, name: string) => {
    const n = uses.get(use) ?? 0;
    if (n) out.push([name, String(n)]);
  };
  count("bedroom", "Bedrooms");
  count("bath", "Bathrooms");
  const first = b.levels[b.firstFloor];
  const all = first ? levelGraph(first).outlines.flat() : [];
  if (all.length) {
    const size = (k: 0 | 1) =>
      Math.max(...all.map((p) => p[k])) - Math.min(...all.map((p) => p[k]));
    out.push(["Width", formatAbout(size(0))], ["Depth", formatAbout(size(1))]);
  }
  return out;
}

/** A sketch is made on cream paper. On white paper, that becomes white, and its edges fade out. */
export function onWhite(canvas: HTMLCanvasElement, paper: string): string {
  const c = canvas.getContext("2d");
  if (c) {
    const of = [1, 3, 5].map((i) => Number.parseInt(paper.slice(i, i + 2), 16));
    const image = c.getImageData(0, 0, canvas.width, canvas.height);
    const { data } = image;
    const { width: w, height: h } = canvas;
    const rim = w * 0.09;
    for (let i = 0; i < data.length; i += 4) {
      const [x, y] = [(i / 4) % w, Math.floor(i / 4 / w)];
      const t = Math.min(1, Math.min(x, w - 1 - x, y, h - 1 - y) / rim);
      const ink = t * t * (3 - 2 * t);
      for (let k = 0; k < 3; k++) {
        const v = Math.min(255, ((data[i + k] as number) * 255) / (of[k] as number));
        data[i + k] = 255 - (255 - v) * ink;
      }
    }
    c.putImageData(image, 0, 0);
  }
  return canvas.toDataURL("image/jpeg", 0.92);
}
