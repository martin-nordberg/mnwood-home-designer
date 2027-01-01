/**
 * Where one can walk (design §11) [FLOW-01]: every level, every stair and the ground outside is a
 * sheet of small cells, each with the height of its floor and how far it is from what's in the
 * way. Sheets are linked where stairs and outside doors join them.
 */

import { halfAtRail } from "../data/platforms.ts";
import { runAreas } from "../derive/cabinetShape.ts";
import { levelChimneys } from "../derive/chimneys.ts";
import { fenceLine, stripShapes } from "../derive/features.ts";
import { groundAlong, groundBy, landOf } from "../derive/ground.ts";
import { standingRoom } from "../derive/headroom.ts";
import { levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { onWall, openingAxes, openingOutline, outward } from "../derive/openings.ts";
import { type PlatformPlan, platformsOn } from "../derive/platforms.ts";
import { chimneysOn } from "../derive/roofs.ts";
import { fromSite, toSite } from "../derive/section.ts";
import { flightBox, levelStairs, lowPart, type StairPlan, stairPlan } from "../derive/stairs.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import { landHeight } from "../geometry/land.ts";
import { floorHeights } from "../model/levels.ts";
import {
  type Building,
  type BuildingId,
  DOOR_TYPES,
  type Level,
  type LevelId,
  type Opening,
  type OpeningId,
  type OpeningType,
  type StairId,
  type Variant,
} from "../model/types.ts";

/** Inches. */
export const CELL = 3;
const OUTDOOR_CELL = 6;
/** Half of a body 20″ wide. */
export const BODY = 10;
/** The highest step without stairs. */
export const STEP = 16;
/** How far a stair's sheet goes on into the next one. */
const RUN_ON = 24;
/** The same for an outside door: more, because the ground's cells are larger. */
const DOOR_RUN = 36;
/** How far the ground goes on round the buildings. */
const YARD = 480;
/** Without steps, a door this far above the ground still leads out. */
const DOORSTEP = 24;

type Place = Building["place"];
const HERE: Place = { x: 0, y: 0, angle: 0, floorZ: 0 };

export interface Doorway {
  id: OpeningId;
  type: OpeningType;
  outline: P2[];
}

export interface Sheet {
  kind: "level" | "stair" | "outside";
  building?: BuildingId;
  level?: LevelId;
  stair?: StairId;
  /** Its coordinates are the building's. */
  place: Place;
  cell: number;
  /** The corner of the first cell. */
  x: number;
  y: number;
  cols: number;
  rows: number;
  /** Above the building's zero; NaN where one can't be. */
  floor: Float32Array;
  /** To the nearest thing in the way. */
  clear: Float32Array;
  doors: Doorway[];
}

/** One sheet's cell is the same place as another's. */
export interface Link {
  from: number;
  cell: number;
  to: number;
  toCell: number;
}

export interface WalkGrid {
  sheets: Sheet[];
  links: Link[];
}

const isWay = (t: OpeningType) =>
  t === "cased" || (DOOR_TYPES as readonly OpeningType[]).includes(t);

function sheet(
  as: Pick<Sheet, "kind" | "building" | "level" | "stair" | "place">,
  points: readonly P2[],
  margin: number,
  cell = CELL,
): Sheet {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const start = (v: number[]) => Math.floor((Math.min(...v) - margin) / cell) * cell;
  const [x, y] = [start(xs), start(ys)];
  const cols = Math.ceil((Math.max(...xs) + margin - x) / cell);
  const rows = Math.ceil((Math.max(...ys) + margin - y) / cell);
  return {
    ...as,
    cell,
    x,
    y,
    cols,
    rows,
    floor: new Float32Array(cols * rows).fill(Number.NaN),
    clear: new Float32Array(cols * rows),
    doors: [],
  };
}

/**
 * Cells are looked at a hair off their middles. Floors, walls and doorways share their edges, and
 * where one lies right on the middles, rounding could otherwise leave a row out of both.
 */
const OFF = 1.37e-4;

/** Sets the cells whose middles are in a polygon, or in its first loop but not the others. */
function fill(
  s: Sheet,
  loops: readonly (readonly P2[])[],
  value: number | ((p: P2, old: number) => number),
): void {
  const ys = loops.flat().map((p) => p[1]);
  const row = (y: number) => Math.floor((y - s.y) / s.cell);
  for (
    let r = Math.max(0, row(Math.min(...ys)));
    r < Math.min(s.rows, row(Math.max(...ys)) + 1);
    r++
  ) {
    const y = s.y + (r + 0.5 + OFF) * s.cell;
    const at: number[] = [];
    for (const loop of loops)
      for (const [i, a] of loop.entries()) {
        const b = loop[(i + 1) % loop.length] as P2;
        if (a[1] > y !== b[1] > y) at.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    at.sort((a, b) => a - b);
    for (let i = 0; i + 1 < at.length; i += 2) {
      const col = (x: number) =>
        Math.min(s.cols, Math.max(0, Math.round((x - s.x) / s.cell - OFF)));
      for (let c = col(at[i] as number); c < col(at[i + 1] as number); c++) {
        const k = r * s.cols + c;
        s.floor[k] =
          typeof value === "number"
            ? value
            : value([s.x + (c + 0.5) * s.cell, y], s.floor[k] as number);
      }
    }
  }
}

/** Exact distances to the closed cells, one direction after the other. */
function measure(s: Sheet): Sheet {
  const { cols, rows, floor, clear, cell } = s;
  const FAR = 1e9;
  const n = Math.max(cols, rows) + 2;
  const f = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  /** The lowest of the parabolas that stand on each value. */
  const line = (
    length: number,
    get: (i: number) => number,
    set: (i: number, d: number) => void,
  ) => {
    // Beyond the sheet is closed.
    f[0] = f[length + 1] = 0;
    for (let i = 0; i < length; i++) f[i + 1] = get(i);
    let k = 0;
    v[0] = 0;
    z[0] = -FAR;
    z[1] = FAR;
    for (let q = 1; q < length + 2; q++) {
      const cross = (p: number) =>
        ((f[q] as number) + q * q - ((f[p] as number) + p * p)) / (2 * q - 2 * p);
      let x = cross(v[k] as number);
      while (x <= (z[k] as number)) x = cross(v[--k] as number);
      v[++k] = q;
      z[k] = x;
      z[k + 1] = FAR;
    }
    k = 0;
    for (let i = 0; i < length; i++) {
      while ((z[k + 1] as number) < i + 1) k++;
      const p = v[k] as number;
      set(i, (i + 1 - p) ** 2 + (f[p] as number));
    }
  };
  for (let r = 0; r < rows; r++)
    line(
      cols,
      (c) => (Number.isNaN(floor[r * cols + c]) ? 0 : FAR),
      (c, d) => (clear[r * cols + c] = d),
    );
  for (let c = 0; c < cols; c++)
    line(
      rows,
      (r) => clear[r * cols + c] as number,
      (r, d) => (clear[r * cols + c] = d),
    );
  // From a cell's middle to the edge of the closed one.
  for (let i = 0; i < clear.length; i++)
    clear[i] = Math.max(0, (Math.sqrt(clear[i] as number) - 0.5) * cell);
  return s;
}

const known = new WeakMap<object, { key: string; sheet: Sheet }>();

/** Is the ground before an outer door near enough to its floor to step out? */
function leadsOut(level: Level, o: Opening, floorZ: number, ground: (p: P2) => number): boolean {
  const w = openingAxes(level, o);
  const out = w && outward(level, o);
  if (!w || !out) return false;
  const [x, y] = onWall(w, o.at, (w.left + w.right) / 2);
  return Math.abs(floorZ - ground([x + out[0] * 24, y + out[1] * 24])) <= DOORSTEP;
}

/** Does a door lead to a porch of its level? */
function onPlatform(platforms: readonly PlatformPlan[], level: Level, o: Opening): boolean {
  const w = platforms.length ? openingAxes(level, o) : undefined;
  const out = w && outward(level, o);
  if (!w || !out) return false;
  const [x, y] = onWall(w, o.at, (w.left + w.right) / 2);
  return platforms.some((p) => inPolygon([x + out[0] * 24, y + out[1] * 24], p.outline));
}

/** Where one can step off a platform onto the ground. */
const stepsOff = (p: PlatformPlan, floorZ: number, ground: (p: P2) => number) =>
  p.free.flatMap(({ a, b, out }) => {
    const middle: P2 = [(a[0] + b[0]) / 2 + out[0] * 12, (a[1] + b[1]) / 2 + out[1] * 12];
    if (Math.abs(floorZ + p.platform.z - ground(middle)) > STEP) return [];
    const far = (q: P2): P2 => [q[0] + out[0] * DOOR_RUN, q[1] + out[1] * DOOR_RUN];
    return [{ a, b, out, beyond: [a, b, far(b), far(a)] }];
  });

function levelSheet(
  b: Building,
  building: BuildingId,
  id: LevelId,
  floorZ: number,
  /** The ground at a place of the building, over its zero. */
  ground: (p: P2) => number,
) {
  const level = b.levels[id];
  if (!level) return undefined;
  const g = levelGraph(level);
  if (!g.segments.length) return undefined;
  const { stairs, wells } = levelStairs(b, id);
  const platforms = platformsOn(b, id);
  const closed = [
    // One walks under the high end of a stair.
    ...stairs.flatMap(lowPart),
    ...wells.flatMap((s) => s.well),
    ...levelChimneys(b, id, chimneysOn(b, id)).map((c) => c.outline),
  ];
  const ways = Object.entries(level.openings).filter(([, o]) => isWay(o.type) && o.sill < STEP);
  /** The doors that lead out onto the ground. */
  const outside = ways.flatMap(([door, o]) =>
    leadsOut(level, o, floorZ, ground) && !onPlatform(platforms, level, o) ? [door] : [],
  );
  // An attic's roof can change without the level.
  const roofs = level.attic ? JSON.stringify([b.roofs, b.dormers]) : "";
  const key = JSON.stringify([building, id, b.place, floorZ, outside, closed, platforms]) + roofs;
  const hit = known.get(level);
  if (hit?.key === key) return hit.sheet;

  const s = sheet(
    { kind: "level", building, level: id, place: b.place },
    [
      ...g.segments.flatMap((x) => [...x.polygon, x.from, x.to]),
      ...platforms.flatMap((p) => p.outline),
    ],
    DOOR_RUN + CELL,
  );
  for (const p of platforms) {
    const z = floorZ + p.platform.z;
    fill(s, [p.outline], z);
    for (const f of stepsOff(p, floorZ, ground)) fill(s, [f.beyond], z);
    for (const { a, b: c } of p.rails) fill(s, stripShapes([a, c], 4), Number.NaN);
    const half = p.platform.columns ? halfAtRail(p.platform.columns) : 0;
    for (const { at } of p.columns)
      fill(
        s,
        stripShapes(
          [
            [at[0] - half, at[1]],
            [at[0] + half, at[1]],
          ],
          half * 2,
        ),
        Number.NaN,
      );
  }
  for (const [door, o] of ways) {
    const w = openingAxes(level, o);
    const out = w && outward(level, o);
    if (!w || !out || !outside.includes(door)) continue;
    const left = -w.u[1] * out[0] + w.u[0] * out[1] > 0;
    const [face, far] = left ? [w.left, w.left + DOOR_RUN] : [w.right, w.right - DOOR_RUN];
    const [from, to] = [o.at - o.width / 2, o.at + o.width / 2];
    fill(
      s,
      [[onWall(w, from, face), onWall(w, to, face), onWall(w, to, far), onWall(w, from, far)]],
      floorZ,
    );
  }
  for (const x of g.segments) if (x.polygon.length) fill(s, [x.polygon], Number.NaN);
  const stands = standingRoom(b, id);
  const areas = roomAreas(level);
  for (const [room, area] of areas) {
    const r = level.rooms[room];
    if (!r || r.openToBelow) continue;
    const z = floorZ + r.floorOffset;
    fill(
      s,
      [area.polygon, ...area.holes],
      level.attic ? (p) => (stands(p, r.floorOffset) ? z : Number.NaN) : z,
    );
  }
  for (const [door, o] of ways) {
    const outline = openingOutline(level, o);
    if (outline.length < 3) continue;
    s.doors.push({ id: door, type: o.type, outline });
    const w = openingAxes(level, o);
    // As high as the higher floor beside it.
    let z = floorZ;
    const beside = w
      ? [onWall(w, o.at, w.left + CELL), onWall(w, o.at, w.right - CELL)].map((p) => floorAt(s, p))
      : [];
    const floors = beside.filter((v) => !Number.isNaN(v));
    if (floors.length) z = Math.max(...floors);
    fill(s, [outline], z);
  }
  // One walks under what hangs on the wall.
  for (const i of Object.values(level.items))
    if (i.type === "size" || i.z < 40) for (const area of runAreas(i)) fill(s, [area], Number.NaN);
  for (const c of closed) fill(s, [c], Number.NaN);
  measure(s);
  for (const [, o] of ways) squeeze(s, level, o);
  known.set(level, { key, sheet: s });
  return s;
}

/** Narrower doors than this are passed sideways, along their middle. */
const NARROW = 2 * BODY + 2 * CELL;

function squeeze(s: Sheet, level: Level, o: Opening): void {
  const w = openingAxes(level, o);
  if (!w || o.width > NARROW || o.width < 16) return;
  const [from, to] = [w.right - 6, w.left + 6];
  for (let across = from; across <= to; across += 1)
    for (let along = -CELL; along <= CELL; along += 1) {
      const [x, y] = onWall(w, o.at + along, across);
      const [c, r] = [Math.floor((x - s.x) / s.cell), Math.floor((y - s.y) / s.cell)];
      if (c < 0 || r < 0 || c >= s.cols || r >= s.rows) continue;
      const k = r * s.cols + c;
      if (!Number.isNaN(s.floor[k])) s.clear[k] = Math.max(BODY, s.clear[k] as number);
    }
}

/** A stair, with some of the floor before and after it. */
function stairSheet(b: Building, building: BuildingId, plan: StairPlan, base: number): Sheet {
  const raw = b.stairs[plan.id] as object;
  const key = JSON.stringify([building, b.place, base, plan]);
  const hit = known.get(raw);
  if (hit?.key === key) return hit.sheet;
  const { width: w, tread } = plan.stair;
  // The yard's cells are larger, and both need room for a body in the same place.
  const before = RUN_ON + (plan.stair.drop === undefined ? 0 : 2 * OUTDOOR_CELL);
  const s = sheet(
    { kind: "stair", building, stair: plan.id, level: plan.from, place: b.place },
    plan.outline.flat(),
    before + CELL,
  );
  const [first, last] = [plan.flights[0], plan.flights.at(-1)];
  if (!first || !last) return s;
  const length = (f: typeof first) => (f.risers - 1) * tread;
  fill(s, [flightBox(first, w, -before, 0)], base + plan.bottom);
  fill(s, [flightBox(last, w, length(last), length(last) + RUN_ON)], base + plan.top);
  for (const t of plan.treads) if (t.landing) fill(s, [t.corners], base + t.z);
  // A ramp up the middles of the treads.
  for (const f of plan.flights)
    if (f.risers > 1)
      fill(s, [flightBox(f, w, 0, length(f))], ([x, y]) => {
        const along = (x - f.at[0]) * f.u[0] + (y - f.at[1]) * f.u[1];
        return base + f.z + plan.rise * (along / tread + 0.5);
      });
  measure(s);
  known.set(raw, { key, sheet: s });
  return s;
}

/** Nobody walks where the ground rises more than it goes along. */
function tooSteep(s: Sheet): void {
  const { cols, rows, cell } = s;
  const was = s.floor.slice();
  const at = (c: number, r: number) =>
    was[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))] as number;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const up = Math.hypot(at(c + 1, r) - at(c - 1, r), at(c, r + 1) - at(c, r - 1));
      if (up > 2 * cell) s.floor[r * cols + c] = Number.NaN;
    }
}

/** Fences, hedges and the trunks of trees. */
const inTheWay = (v: Variant): P2[][] =>
  Object.values(v.site.features).flatMap((f) => {
    if (f.type === "fence") {
      const thick = f.style === "stone" ? 16 : f.style === "hedge" ? 28 : 7;
      return stripShapes(fenceLine(f), thick);
    }
    if (f.type !== "plant") return [];
    const r = f.kind === "shrub" ? f.width * 0.4 : 9;
    return [
      [
        [f.x - r, f.y - r],
        [f.x + r, f.y - r],
        [f.x + r, f.y + r],
        [f.x - r, f.y + r],
      ],
    ];
  });

const grids = new WeakMap<Variant["buildings"], { site: Variant["site"]; grid: WalkGrid }>();

export function walkGrid(v: Variant): WalkGrid {
  // Names, colors and routines don't change where one can walk.
  const hit = grids.get(v.buildings);
  if (hit?.site === v.site) return hit.grid;
  const land = landOf(v);
  const sheets: Sheet[] = [];
  const levelAt = new Map<string, number>();
  const footprints: P2[][] = [];
  const groundIn = (b: Building) => (p: P2) => groundBy(v, b, p);
  for (const [id, b] of Object.entries(v.buildings))
    for (const [level, z] of floorHeights(b)) {
      const s = levelSheet(b, id, level, z, groundIn(b));
      if (!s) continue;
      levelAt.set(`${id}/${level}`, sheets.push(s) - 1);
      const l = b.levels[level];
      if (!l) continue;
      for (const p of platformsOn(b, level)) {
        const outline = p.outline.map((q) => toSite(b.place, q));
        const under = b.place.floorZ + z + p.platform.z - p.platform.thickness;
        if (under < groundAlong(v, outline)[0] + 76) footprints.push(outline);
      }
      for (const o of levelGraph(l).outlines) {
        const outline = o.map((p) => toSite(b.place, p));
        const [low, high] = groundAlong(v, outline);
        const floor = b.place.floorZ + z;
        if (floor < high + 60 && floor + l.ceiling > low + STEP) footprints.push(outline);
      }
    }
  const links: Link[] = [];
  /** Joins two sheets at the first place along a line where both have room. */
  const join = (a: number, b: number, at: P2, u: P2, place: Place) => {
    for (let d = BODY; d <= DOOR_RUN; d += 1) {
      const p = toSite(place, [at[0] + u[0] * d, at[1] + u[1] * d]);
      const [i, j] = [cellAt(sheets[a] as Sheet, p), cellAt(sheets[b] as Sheet, p)];
      const room = (n: number, c: number) => ((sheets[n] as Sheet).clear[c] ?? 0) >= BODY;
      if (i < 0 || j < 0 || !room(a, i) || !room(b, j)) continue;
      links.push({ from: a, cell: i, to: b, toCell: j }, { from: b, cell: j, to: a, toCell: i });
      return;
    }
  };

  let outside = -1;
  if (footprints.length) {
    const all = footprints.flat();
    const span = (k: 0 | 1) =>
      Math.max(...all.map((p) => p[k])) - Math.min(...all.map((p) => p[k])) + 2 * YARD;
    const cell = Math.max(OUTDOOR_CELL, Math.ceil(Math.sqrt((span(0) * span(1)) / 250_000)));
    const s = sheet({ kind: "outside", place: HERE }, all, YARD, cell);
    for (let i = 0; i < s.floor.length; i++) {
      const [x, y] = cellMiddle(s, i);
      s.floor[i] = land.parts.length ? landHeight(land, x, y) : land.base;
    }
    if (land.parts.length) tooSteep(s);
    for (const o of footprints) fill(s, [o], Number.NaN);
    for (const b of Object.values(v.buildings))
      for (const id of Object.keys(b.stairs))
        if (b.stairs[id]?.drop !== undefined)
          for (const o of stairPlan(b, id)?.outline ?? [])
            fill(s, [o.map((p) => toSite(b.place, p))], Number.NaN);
    for (const o of inTheWay(v)) fill(s, [o], Number.NaN);
    outside = sheets.push(measure(s)) - 1;
  }
  for (const [id, b] of Object.entries(v.buildings)) {
    const floors = floorHeights(b);
    for (const stair of Object.keys(b.stairs)) {
      const plan = stairPlan(b, stair);
      const from = plan && levelAt.get(`${id}/${plan.from}`);
      const [first, last] = [plan?.flights[0], plan?.flights.at(-1)];
      if (!plan || from === undefined || !first || !last) continue;
      const n = sheets.push(stairSheet(b, id, plan, floors.get(plan.from) ?? 0)) - 1;
      const outdoors = plan.stair.drop !== undefined;
      const low = outdoors ? outside : from;
      const high = outdoors ? from : levelAt.get(`${id}/${plan.to}`);
      if (low >= 0) join(low, n, first.at, [-first.u[0], -first.u[1]], b.place);
      const end = (last.risers - 1) * plan.stair.tread;
      const top: P2 = [last.at[0] + last.u[0] * end, last.at[1] + last.u[1] * end];
      if (high !== undefined) join(n, high, top, last.u, b.place);
    }
    if (outside < 0) continue;
    for (const [level, z] of floors) {
      const l = b.levels[level];
      const n = levelAt.get(`${id}/${level}`);
      if (!l || n === undefined) continue;
      const platforms = platformsOn(b, level);
      for (const p of platforms)
        for (const { a, b: c, out } of stepsOff(p, z, groundIn(b))) {
          const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
          const places = Math.max(1, Math.floor(long / 48));
          for (let k = 0; k < places; k++) {
            const t = (k + 0.5) / places;
            const at: P2 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
            join(n, outside, at, out, b.place);
          }
        }
      for (const { id: door } of (sheets[n] as Sheet).doors) {
        const o = l.openings[door];
        const w = o && openingAxes(l, o);
        const out = o && outward(l, o);
        if (!w || !out || !leadsOut(l, o, z, groundIn(b)) || onPlatform(platforms, l, o)) continue;
        const left = -w.u[1] * out[0] + w.u[0] * out[1] > 0;
        join(n, outside, onWall(w, o.at, left ? w.left : w.right), out, b.place);
      }
    }
  }
  const grid = { sheets, links };
  grids.set(v.buildings, { site: v.site, grid });
  return grid;
}

/** The cell at a place in the site, or −1. */
export function cellAt(s: Sheet, p: P2): number {
  const [x, y] = s.place === HERE ? p : fromSite(s.place, p);
  const [c, r] = [Math.floor((x - s.x) / s.cell), Math.floor((y - s.y) / s.cell)];
  return c < 0 || r < 0 || c >= s.cols || r >= s.rows ? -1 : r * s.cols + c;
}

/** The middle of a cell, in the site. */
export function cellMiddle(s: Sheet, i: number): [number, number] {
  const p: [number, number] = [
    s.x + ((i % s.cols) + 0.5) * s.cell,
    s.y + (Math.floor(i / s.cols) + 0.5) * s.cell,
  ];
  return s.place === HERE ? p : toSite(s.place, p);
}

/** In the sheet's own coordinates. */
function floorAt(s: Sheet, [x, y]: P2): number {
  const [c, r] = [Math.floor((x - s.x) / s.cell), Math.floor((y - s.y) / s.cell)];
  return c < 0 || r < 0 || c >= s.cols || r >= s.rows
    ? Number.NaN
    : (s.floor[r * s.cols + c] as number);
}

/** The floor's height in the site, or NaN. */
export function heightAt(s: Sheet, p: P2): number {
  const i = cellAt(s, p);
  return i < 0 ? Number.NaN : (s.floor[i] as number) + s.place.floorZ;
}
