/**
 * What's under the pointer in the plan, worked out from the model (design §10.2) [INPUT-02]. The
 * tolerance makes thin things easy to hit with a pen.
 */

import { runAreas } from "../derive/cabinetShape.ts";
import { type ChimneyPlan, inChimney } from "../derive/chimneys.ts";
import type { Dim } from "../derive/dimensions.ts";
import { itemCorners } from "../derive/items.ts";
import { inArea, levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { openingOutline } from "../derive/openings.ts";
import type { PlatformPlan } from "../derive/platforms.ts";
import type { RoofPlan } from "../derive/roofs.ts";
import { type StairPlan, stairAt } from "../derive/stairs.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import type {
  DimId,
  ItemId,
  Level,
  LevelId,
  NoteId,
  OpeningId,
  PlatformId,
  RoofId,
  RoomId,
  StairId,
  WallId,
} from "../model/types.ts";
import {
  dimMiddle,
  labelBlocks,
  labelBox,
  labelKey,
  labelOptions,
  manualLine,
  noteBox,
  roomLabel,
} from "./labels.ts";
import { platformAt } from "./platformShapes.ts";
import { pathData, polygonOps } from "./primitives.ts";
import { dormerNear, type RoofHit, roofAt, roofEdgeAt } from "./roofShapes.ts";

export type PlanItem =
  | { kind: "opening"; id: OpeningId }
  | { kind: "wall"; id: WallId }
  | { kind: "room"; id: RoomId }
  | { kind: "dim"; id: string }
  | { kind: "manual"; id: DimId }
  | { kind: "note"; id: NoteId }
  | { kind: "item"; id: ItemId }
  /** It starts on this level, which isn't always the one that's shown. */
  | { kind: "stair"; id: StairId; level: LevelId }
  | { kind: "platform"; id: PlatformId; level: LevelId }
  | RoofHit;

/** From a point to a line between two others. */
export function distanceTo(p: P2, a: P2, b: P2): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = dx * dx + dy * dy;
  const t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

export const edgeDistance = (p: P2, poly: readonly P2[]) =>
  poly.reduce(
    (m, a, i) => Math.min(m, distanceTo(p, a, poly[(i + 1) % poly.length] as P2)),
    Number.POSITIVE_INFINITY,
  );

/** The nearest wall within the tolerance. Being inside one counts as no distance. */
export function wallAt(level: Level, p: P2, tolerance: number): WallId | undefined {
  let best: WallId | undefined;
  let least = tolerance;
  for (const s of levelGraph(level).segments) {
    const d = s.polygon.length
      ? inPolygon(p, s.polygon)
        ? 0
        : edgeDistance(p, s.polygon)
      : distanceTo(p, s.from, s.to);
    if (d < least || (d === 0 && best === undefined)) {
      least = d;
      best = s.wall;
    }
  }
  return best;
}

/** The nearest door or window within the tolerance. */
export function openingAt(level: Level, p: P2, tolerance: number): OpeningId | undefined {
  let best: OpeningId | undefined;
  let least = tolerance;
  for (const [id, o] of Object.entries(level.openings)) {
    const hole = openingOutline(level, o);
    if (!hole.length) continue;
    const d = inPolygon(p, hole) ? 0 : edgeDistance(p, hole);
    if (d < least || (d === 0 && best === undefined)) {
      least = d;
      best = id;
    }
  }
  return best;
}

export function roomAt(level: Level, p: P2): RoomId | undefined {
  for (const [id, area] of roomAreas(level)) if (inArea(p, area)) return id;
  return undefined;
}

export interface PickOptions {
  /** The dimensions that show. */
  dims?: readonly Dim[];
  /** The text size in inches. */
  text?: number;
  /** The user's own dimensions show too. */
  manual?: boolean;
  stairs?: readonly StairPlan[];
  wells?: readonly StairPlan[];
  roofs?: readonly RoofPlan[];
  chimneys?: readonly ChimneyPlan[];
  platforms?: readonly PlatformPlan[];
  /** Working on roofs, they come first. */
  roofFirst?: boolean;
  /** This one's edges can be picked. */
  roof?: RoofId;
}

export function pickPlan(
  level: Level,
  p: P2,
  tolerance: number,
  {
    dims = [],
    text = 0,
    manual = false,
    roofs = [],
    chimneys = [],
    platforms = [],
    roofFirst,
    roof,
    ...stairs
  }: PickOptions = {},
): PlanItem | undefined {
  const chimney = inChimney(p, chimneys);
  if (chimney) return { kind: "chimney", id: chimney.id, level: chimney.chimney.from };
  const dormer = dormerNear(roofs, p, tolerance, roofFirst || roof !== undefined);
  if (dormer) return dormer;
  if (roofFirst) return roofEdgeAt(roofs, p, tolerance, true) ?? roofAt(roofs, p);
  for (const [id, n] of Object.entries(level.notes)) {
    const { width, height } = noteBox(n, text);
    if (Math.abs(p[0] - n.x) < width / 2 + 1 && Math.abs(p[1] - n.y) < height / 2 + 1)
      return { kind: "note", id };
  }
  if (manual)
    for (const [id, d] of Object.entries(level.dims.manual)) {
      const l = manualLine(d);
      if (distanceTo(p, l.a, l.b) < tolerance) return { kind: "manual", id };
    }
  const dim = dims.find((d) => {
    // The text stands above the line, or left of an upright one.
    const [x, y] = dimMiddle(d);
    const up = d.side === "left" || d.side === "right";
    const text: P2 = up ? [x - tolerance * 2, y] : [x, y + tolerance * 2];
    return (
      distanceTo(p, d.a, d.b) < tolerance ||
      (Math.abs(p[0] - text[0]) < tolerance * (up ? 2 : 6) &&
        Math.abs(p[1] - text[1]) < tolerance * (up ? 6 : 2))
    );
  });
  if (dim) return { kind: "dim", id: dim.key };
  const opening = openingAt(level, p, tolerance);
  if (opening) return { kind: "opening", id: opening };
  const wall = wallAt(level, p, tolerance);
  if (wall) return { kind: "wall", id: wall };
  const eave = roofEdgeAt(roofs, p, tolerance, false);
  if (eave) {
    const [id] = eave.id.split("/") as [RoofId];
    return id === roof ? eave : { ...eave, kind: "roof", id };
  }
  // The last one drawn is on top, and what hangs on the wall is over the rest.
  const under = Object.entries(level.items).filter(([, i]) =>
    runAreas(i).some((o) => inPolygon(p, o)),
  );
  const item =
    under.findLast(([, i]) => i.type === "cabinets" && i.kind === "wall") ?? under.at(-1);
  if (item) return { kind: "item", id: item[0] };
  const stair = stairAt(p, stairs);
  if (stair) return { kind: "stair", id: stair.id, level: stair.from };
  const platform = platformAt(p, platforms);
  if (platform) return { kind: "platform", id: platform.id, level: platform.platform.level };
  const room = roomAt(level, p);
  return room === undefined ? undefined : { kind: "room", id: room };
}

/** The part of a stair that shows on a level. */
export const stairParts = (s: StairPlan, level: LevelId | undefined): readonly P2[][] =>
  s.from === level ? s.outline : s.to === level ? s.well : [];

/** An item's outline, to highlight it. */
export function itemPath(
  level: Level,
  item: PlanItem,
  dims: readonly Dim[] = [],
  text = 0,
): string {
  if (item.kind === "note") {
    const n = level.notes[item.id];
    if (!n) return "";
    const { width, height } = noteBox(n, text);
    const [w, h] = [width / 2 + text * 0.3, height / 2 + text * 0.15];
    return pathData(
      polygonOps([
        [n.x - w, n.y - h],
        [n.x + w, n.y - h],
        [n.x + w, n.y + h],
        [n.x - w, n.y + h],
      ]),
    );
  }
  if (item.kind === "item") {
    const i = level.items[item.id];
    return i ? pathData(runAreas(i).flatMap(polygonOps)) : "";
  }
  if (item.kind === "manual") {
    const d = level.dims.manual[item.id];
    if (!d) return "";
    const { a, b } = manualLine(d);
    return pathData([
      ["M", ...a],
      ["L", ...b],
    ]);
  }
  if (item.kind === "dim") {
    const d = dims.find((x) => x.key === item.id);
    return d
      ? pathData([
          ["M", ...d.a],
          ["L", ...d.b],
        ])
      : "";
  }
  if (item.kind === "room") {
    const area = roomAreas(level).get(item.id);
    return area ? pathData([area.polygon, ...area.holes].flatMap(polygonOps)) : "";
  }
  if (item.kind === "opening") {
    const o = level.openings[item.id];
    return o ? pathData(polygonOps(openingOutline(level, o))) : "";
  }
  return pathData(
    levelGraph(level)
      .segments.filter((s) => s.wall === item.id)
      .flatMap((s) => polygonOps(s.polygon.length ? s.polygon : [s.from, s.to])),
  );
}

/** The label under the pointer: its room, and how far it is from its usual place. */
export function labelAt(
  level: Level,
  p: P2,
  text: number,
  sizes: boolean,
  around: Parameters<typeof labelBlocks>[0] & Parameters<typeof labelOptions>[2] = {},
): { room: RoomId; off: P2 } | undefined {
  const blocks = labelBlocks(around);
  const graph = levelGraph(level);
  for (const [id, area] of roomAreas(level)) {
    const room = level.rooms[id];
    const l =
      room &&
      roomLabel(
        graph,
        room,
        area,
        text,
        sizes,
        level.dims.changes[labelKey(id)],
        labelOptions(level, id, around, blocks),
      );
    if (!l) continue;
    const { width, height } = labelBox(l, text);
    if (Math.abs(p[0] - l.at[0]) < width / 2 && Math.abs(p[1] - l.at[1]) < height / 2)
      return { room: id, off: [l.at[0] - room.seed.x, l.at[1] - room.seed.y] };
  }
  return undefined;
}

/** Points around an item, to zoom to it. Stairs belong to the building: see `stairParts`. */
export function itemPoints(level: Level, item: PlanItem, dims: readonly Dim[]): P2[] {
  switch (item.kind) {
    case "room":
      return roomAreas(level).get(item.id)?.polygon ?? [];
    case "wall":
      return levelGraph(level).segments.flatMap((s) =>
        s.wall === item.id ? [s.from, s.to, ...s.polygon] : [],
      );
    case "opening": {
      const o = level.openings[item.id];
      return o ? openingOutline(level, o) : [];
    }
    case "dim": {
      const d = dims.find((x) => x.key === item.id);
      return d ? [d.a, d.b, ...d.from] : [];
    }
    case "manual": {
      const d = level.dims.manual[item.id];
      const l = d && manualLine(d);
      return l ? [l.a, l.b, ...l.from] : [];
    }
    case "stair":
    case "roof":
    case "roofEdge":
    case "dormer":
    case "chimney":
    case "platform":
      return [];
    case "item": {
      const i = level.items[item.id];
      return i ? itemCorners(i) : [];
    }
    case "note": {
      const n = level.notes[item.id];
      return n
        ? [
            [n.x - 60, n.y - 60],
            [n.x + 60, n.y + 60],
          ]
        : [];
    }
  }
}
