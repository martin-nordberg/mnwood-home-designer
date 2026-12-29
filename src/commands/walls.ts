/** Drawing walls, and the tidying after every change to them (design §6.3) [WALL-01, WALL-02]. */

import { current, type Draft, isDraft, original } from "immer";
import { levelGraph } from "../derive/levelGraph.ts";
import { onWall, toWall, wallAxes } from "../derive/openings.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type {
  BuildingId,
  Design,
  DimId,
  ItemId,
  Level,
  LevelId,
  NodeId,
  NoteId,
  Opening,
  OpeningId,
  Wall,
  WallId,
  WallKind,
} from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";
import { matchRooms } from "./rooms.ts";

/** The level a command works on. */
export interface At {
  building: BuildingId;
  level: LevelId;
}

export const NO_LEVEL = { error: "That level isn't there anymore." };

export const levelIn = (draft: Draft<Design>, at: At, ctx: CommandCtx) =>
  activeVariant(draft, ctx).buildings[at.building]?.levels[at.level] as Draft<Level> | undefined;

/** The level without Immer's wrapping, for what's worked out from it. */
export const plain = <T>(x: T): T => (isDraft(x) ? (current(x as object) as T) : x);

/** Points closer than this are the same (inches). */
const SAME = 0.01;

const pos = (l: Level, id: NodeId): P2 => {
  const n = l.nodes[id] as { x: number; y: number };
  return [n.x, n.y];
};
export const wallEnds = (l: Level, w: Wall): [P2, P2] => [pos(l, w.a), pos(l, w.b)];

/** Where a point is relative to a line: along it from `a`, and to its left. */
export function against(p: P2, a: P2, b: P2) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u: P2 = length ? [(b[0] - a[0]) / length, (b[1] - a[1]) / length] : [1, 0];
  const [dx, dy] = [p[0] - a[0], p[1] - a[1]];
  return { along: dx * u[0] + dy * u[1], left: u[0] * dy - u[1] * dx, length, u };
}

export interface NewWall {
  a: P2;
  b: P2;
  kind: WallKind;
  line: Wall["line"];
  thickness?: number;
  height?: number;
}

/** Adds a wall where there isn't one yet: stretches that already have a wall keep it. */
export function addLine(level: Level, line: NewWall, ctx: CommandCtx): void {
  const total = Math.hypot(line.b[0] - line.a[0], line.b[1] - line.a[1]);
  if (total < SAME) return;
  let open: [number, number][] = [[0, total]];
  for (const [id, w] of Object.entries(level.walls)) {
    const [p, q] = wallEnds(level, w).map((e) => against(e, line.a, line.b)) as [
      ReturnType<typeof against>,
      ReturnType<typeof against>,
    ];
    if (Math.abs(p.left) > SAME || Math.abs(q.left) > SAME) continue;
    const [lo, hi] = [Math.min(p.along, q.along), Math.max(p.along, q.along)];
    if (hi < SAME || lo > total - SAME) continue;
    if (w.kind === "divider" && line.kind !== "divider") {
      // A real wall replaces the divider under it.
      if (lo > -SAME && hi < total + SAME) delete level.walls[id];
      continue;
    }
    open = open.flatMap(([s, e]) =>
      (
        [
          [s, Math.min(e, lo)],
          [Math.max(s, hi), e],
        ] as [number, number][]
      ).filter(([x, y]) => y - x > SAME),
    );
  }
  const { u } = against(line.b, line.a, line.b);
  const at = (t: number): P2 =>
    t === 0 ? line.a : t === total ? line.b : [line.a[0] + u[0] * t, line.a[1] + u[1] * t];
  for (const [s, e] of open) {
    const [a, b] = [nodeAt(level, at(s), ctx), nodeAt(level, at(e), ctx)];
    if (a === b) continue;
    level.walls[ctx.newId()] = {
      a,
      b,
      kind: line.kind,
      line: line.line,
      ...(line.thickness === undefined ? {} : { thickness: line.thickness }),
      ...(line.height === undefined ? {} : { height: line.height }),
    };
  }
}

function nodeAt(level: Level, p: P2, ctx: CommandCtx): NodeId {
  for (const [id, n] of Object.entries(level.nodes))
    if (Math.hypot(n.x - p[0], n.y - p[1]) < SAME) return id;
  const id = ctx.newId();
  level.nodes[id] = { x: p[0], y: p[1] };
  return id;
}

/** Merges ends that meet, attaches ends that stand on a wall, and drops walls without length. */
export function tidyNodes(level: Level): void {
  const kept: [NodeId, P2][] = [];
  const same = new Map<NodeId, NodeId>();
  for (const id of Object.keys(level.nodes)) {
    const p = pos(level, id);
    const twin = kept.find(([, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < SAME);
    if (twin) same.set(id, twin[0]);
    else kept.push([id, p]);
  }
  const used = new Set<NodeId>();
  for (const [id, w] of Object.entries(level.walls)) {
    if (same.has(w.a)) w.a = same.get(w.a) as NodeId;
    if (same.has(w.b)) w.b = same.get(w.b) as NodeId;
    if (w.a === w.b) delete level.walls[id];
    else {
      used.add(w.a);
      used.add(w.b);
    }
  }
  const walls = Object.entries(plain(level).walls);
  for (const [id, n] of Object.entries(level.nodes)) {
    if (!used.has(id)) {
      delete level.nodes[id];
      continue;
    }
    const stands = (w: Wall | undefined) => {
      if (!w || w.a === id || w.b === id) return false;
      const [a, b] = wallEnds(level, w);
      const { along, left, length } = against([n.x, n.y], a, b);
      return Math.abs(left) < SAME && along > SAME && along < length - SAME;
    };
    if (n.on !== undefined && stands(level.walls[n.on])) continue;
    const host = walls.find(([, w]) => stands(w))?.[0];
    if (host !== undefined) n.on = host;
    else if (n.on !== undefined) delete n.on;
  }
}

/** Turns exterior walls so that their body lies on the side of the room [WALL-14]. */
function faceOutside(level: Level): void {
  for (const s of levelGraph(plain(level)).segments) {
    const w = level.walls[s.wall];
    if (w?.kind !== "exterior" || w.line === "center") continue;
    // The line follows one face, and the wall's body lies on the other side of it.
    const [body, face] = w.line === "right" ? [s.leftRoom, s.rightRoom] : [s.rightRoom, s.leftRoom];
    if (body < 0 && face >= 0) w.line = w.line === "right" ? "left" : "right";
  }
}

/** Openings stay as far from the nearer end of their wall as they were [WALL-04]. */
function keepPlaces(level: Level, before: Level): void {
  for (const [id, o] of Object.entries(level.openings)) {
    const [old, now] = [before.walls[o.host.wall], level.walls[o.host.wall]];
    if (!now || now.kind === "divider") delete level.openings[id];
    else if (old) {
      const long = (l: Level, w: Wall) => {
        const [a, b] = wallEnds(l, w);
        return Math.hypot(b[0] - a[0], b[1] - a[1]);
      };
      const was = long(before, old);
      const by = long(level, now) - was;
      if (Math.abs(by) > 1e-9 && o.at > was / 2) o.at += by;
    }
  }
}

/** Dimensions the user placed on a wall go along with it. */
function followWalls(level: Level, before: Level): void {
  for (const d of Object.values(level.dims.manual))
    for (const p of [d.a, d.b]) {
      if (p.wall === undefined) continue;
      const [old, now] = [before.walls[p.wall], level.walls[p.wall]];
      const [from, to] = [old && wallAxes(before, old), now && wallAxes(level, now)];
      if (!from || !to) {
        delete p.wall;
        continue;
      }
      const [along, left] = toWall(from, [p.x, p.y]);
      const at = along > from.length / 2 ? along + to.length - from.length : along;
      // A thicker wall's faces move too.
      const side =
        left > (from.left + from.right) / 2 ? to.left - from.left : to.right - from.right;
      const [x, y] = onWall(to, at, left + side);
      if (Math.hypot(x - p.x, y - p.y) > 1e-9) Object.assign(p, { x, y });
    }
}

/** Gives openings whose wall became part of others a place in those. */
function rehost(level: Level, lost: [Opening, P2][]): void {
  const walls = Object.entries(level.walls);
  for (const [o, p] of lost)
    for (const [id, w] of walls) {
      const [a, b] = wallEnds(level, w);
      const at = against(p, a, b);
      if (w.kind === "divider" || Math.abs(at.left) > SAME) continue;
      if (at.along < 0 || at.along > at.length) continue;
      o.host.wall = id;
      o.at = at.along;
      break;
    }
}

/** A wall that came to lie on another keeps only the stretches where there's no other wall. */
function joinOverlaps(level: Level, ctx: CommandCtx): boolean {
  const { overlapping } = levelGraph(plain(level));
  const lost: [Opening, P2][] = [];
  for (const id of overlapping) {
    const w = level.walls[id];
    if (!w) continue;
    const [a, b] = wallEnds(level, w);
    const { u } = against(b, a, b);
    for (const o of Object.values(level.openings))
      if (o.host.wall === id) lost.push([o, [a[0] + u[0] * o.at, a[1] + u[1] * o.at]]);
    const { kind, line, thickness, height } = w;
    delete level.walls[id];
    addLine(level, { a, b, kind, line, thickness, height }, ctx);
  }
  rehost(level, lost);
  return overlapping.length > 0;
}

/** Every wall command ends with this. `before` is the level as it was. */
export function settle(level: Level, before: Level, ctx: CommandCtx): void {
  keepPlaces(level, before);
  tidyNodes(level);
  if (joinOverlaps(level, ctx)) tidyNodes(level);
  faceOutside(level);
  followWalls(level, before);
  const rooms = matchRooms(before, plain(level), ctx);
  // Only what changed is written, so that undo stays small.
  for (const id of Object.keys(level.rooms)) {
    if (rooms[id]) continue;
    delete level.rooms[id];
    delete level.dims.changes[`room:${id}`];
  }
  for (const [id, r] of Object.entries(rooms)) if (before.rooms[id] !== r) level.rooms[id] = r;
}

/** Walls drawn a moment ago whose corners turn out to be elsewhere, now that the line goes on. */
export interface Redrawn {
  was: NewWall;
  now: NewWall;
}

function redraw(level: Level, changes: readonly Redrawn[]): void {
  const at = (p: P2) =>
    Object.keys(level.nodes).find((id) => {
      const [x, y] = pos(level, id);
      return Math.hypot(x - p[0], y - p[1]) < SAME;
    });
  const moves = new Map<NodeId, P2>();
  const mine = new Set<WallId>();
  for (const { was, now } of changes) {
    const [a, b] = [at(was.a), at(was.b)];
    const found = Object.entries(level.walls).find(([, w]) => w.a === a && w.b === b);
    if (!found || a === undefined || b === undefined) continue; // it was there before
    mine.add(found[0]);
    found[1].line = now.line;
    moves.set(a, now.a);
    moves.set(b, now.b);
  }
  // Corners shared with other walls stay.
  for (const [id, w] of Object.entries(level.walls))
    if (!mine.has(id)) for (const end of [w.a, w.b]) moves.delete(end);
  for (const [id, [x, y]] of moves) Object.assign(level.nodes[id] as object, { x, y });
}

export const addWalls = defineCommand<
  At & { walls: NewWall[]; redrawn?: Redrawn[]; label?: string }
>({
  id: "wall.add",
  label: (a) => a.label ?? "Add wall",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    const was = original(level) as Level;
    if (a.redrawn) redraw(level, a.redrawn);
    for (const w of a.walls) addLine(level, w, ctx);
    if (Object.keys(level.walls).every((id) => was.walls[id]))
      return { error: "There's a wall already." };
    settle(level, was, ctx);
  },
});

export const updateWall = defineCommand<
  At & { ids: WallId[]; kind?: WallKind; thickness?: number | null; height?: number | null }
>({
  id: "wall.update",
  label: (a) =>
    a.kind
      ? "Change wall type"
      : a.height === undefined
        ? "Change thickness"
        : "Change wall height",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    const was = original(level) as Level;
    for (const id of a.ids) {
      const w = level.walls[id];
      if (!w) continue;
      if (a.kind && a.kind !== w.kind) {
        w.kind = a.kind;
        // Another kind has its own usual sizes.
        delete w.thickness;
        delete w.height;
      }
      if (a.thickness === null) delete w.thickness;
      else if (a.thickness !== undefined) w.thickness = a.thickness;
      if (a.height === null) delete w.height;
      else if (a.height !== undefined) w.height = a.height;
    }
    settle(level, was, ctx);
  },
});

export const deleteItems = defineCommand<
  At & {
    walls?: WallId[];
    openings?: OpeningId[];
    dims?: DimId[];
    notes?: NoteId[];
    items?: ItemId[];
  }
>({
  id: "plan.delete",
  label: (a) => {
    const drawn = (a.dims?.length ?? 0) + (a.notes?.length ?? 0) + (a.items?.length ?? 0);
    if (drawn)
      return a.walls?.length || a.openings?.length || drawn > 1
        ? "Delete items"
        : a.items?.length
          ? "Delete size rectangle"
          : a.notes?.length
            ? "Delete note"
            : "Delete dimension";
    const [w, o] = [a.walls?.length ?? 0, a.openings?.length ?? 0];
    if (w && o) return "Delete items";
    return w
      ? w === 1
        ? "Delete wall"
        : "Delete walls"
      : o === 1
        ? "Delete opening"
        : "Delete openings";
  },
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    const was = original(level) as Level;
    for (const id of a.openings ?? []) delete level.openings[id];
    for (const id of a.dims ?? []) delete level.dims.manual[id];
    for (const id of a.notes ?? []) delete level.notes[id];
    for (const id of a.items ?? []) delete level.items[id];
    if (!a.walls?.length) return;
    for (const id of a.walls) delete level.walls[id];
    settle(level, was, ctx);
  },
});

/** Exterior outdoors, and interior inside a room: what "Automatic" draws [DP-02]. */
export function usualKind(level: Level, a: P2, b: P2, inRoom: (p: P2) => boolean): WallKind {
  if (!Object.keys(level.walls).length) return "exterior";
  return inRoom([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) ? "interior" : "exterior";
}
