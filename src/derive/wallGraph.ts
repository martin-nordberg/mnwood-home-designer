/**
 * From walls to rooms (design §7.1) [WALL-02, WALL-05, WALL-09, WALL-11].
 *
 * Walls are stored as whole straight runs. Here they're split where they meet, the areas between
 * them are traced, and every wall piece gets its outline in plan. All corners are worked out once,
 * per traced area, and shared by the room and the walls around it. Rooms and walls therefore fit
 * together exactly, without gaps or overlaps. The one exception: where two joints are closer
 * together than the walls are thick, wall pieces can overlap by a few square inches inside the
 * joint, where it doesn't show.
 */

export type P2 = readonly [number, number];

/** A wall as this module needs it: which side of the node line its body lies on. */
export interface GraphWall {
  a: string;
  b: string;
  /** Distance from the node line to the left and right faces, looking from a to b. Both ≥ 0. */
  left: number;
  right: number;
}

export interface GraphInput {
  nodes: Readonly<Record<string, { x: number; y: number }>>;
  walls: Readonly<Record<string, GraphWall>>;
}

/** A piece of one wall between two meeting points. */
export interface Segment {
  wall: string;
  /** Node line, in the wall's direction. */
  from: P2;
  to: P2;
  /** Distances along the wall. */
  start: number;
  end: number;
  /** Index into `rooms`, or -1 for the outdoors. */
  leftRoom: number;
  rightRoom: number;
  /** The visible faces, in the wall's direction. */
  leftFace: [P2, P2];
  rightFace: [P2, P2];
  /** Outline in plan, counter-clockwise. Empty for a divider. */
  polygon: P2[];
}

export interface SegmentSide {
  segment: number;
  side: "left" | "right";
}

export interface RoomArea {
  /** The clear space inside the walls, counter-clockwise. */
  polygon: P2[];
  /** Rooms or loose walls standing inside this one, clockwise. */
  holes: P2[][];
  /** Clear floor area, square inches. */
  area: number;
  /** The wall sides around it, holes included. */
  sides: SegmentSide[];
}

export interface WallGraph {
  segments: Segment[];
  rooms: RoomArea[];
  /** The outside faces of each separate group of walls, counter-clockwise. */
  outlines: P2[][];
  /** Walls lying on top of another one, which are left out. */
  overlapping: string[];
}

/** Points closer than this meet (inches). */
const EPS = 0.005;
/** Corners sharper than about 20° are cut square instead of coming to a point (WALL-09). */
const SHARP = Math.cos((20 * Math.PI) / 180);

/** Walls at less than about 20° to each other are left as they are. */
const SKEW = Math.sin((20 * Math.PI) / 180);

type V = [number, number];
const sub = (a: P2, b: P2): V => [a[0] - b[0], a[1] - b[1]];
const along = (p: P2, d: P2, t: number): V => [p[0] + d[0] * t, p[1] + d[1] * t];
const cross = (a: P2, b: P2) => a[0] * b[1] - a[1] * b[0];
const dot = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1];
const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const left = (d: P2): V => [-d[1], d[0]];

export function polygonArea(p: readonly P2[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) s += cross(p[i] as P2, p[(i + 1) % p.length] as P2);
  return s / 2;
}

export function inPolygon(p: P2, poly: readonly P2[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as P2;
    const b = poly[j] as P2;
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      c = !c;
  }
  return c;
}

/** One direction along a segment, with the area to its left. */
interface Half {
  segment: number;
  forward: boolean;
  from: number;
  to: number;
  dir: V;
  /** Distance from the node line to the face on the left. */
  offset: number;
  twin: Half;
  /** Set once traced: the ends of the face on the left. */
  loop: number;
  start: P2;
  end: P2;
  /** Where the corner before or after is cut square: the middle of the cut. */
  cut: P2[];
  after: P2[];
}

interface Piece {
  wall: string;
  a: number;
  b: number;
  start: number;
  end: number;
}

/** A whole wall. Distances along it are from its first node, also where its ends were moved. */
interface Run {
  id: string;
  wall: GraphWall;
  p: V;
  q: V;
  from: number;
  to: number;
  dir: V;
}

const touches = (s: Run, p: P2) => {
  const t = Math.max(0, Math.min(s.to, dot(sub(p, s.p), s.dir)));
  return dist(along(s.p, s.dir, t), p) < EPS;
};

/**
 * Ends that stop inside another wall's body, a little before or after its line, go to that line.
 * So two walls whose ends nearly meet make one mitered corner, as they look like they should,
 * and not a butt joint with a stub. An end that's on another wall's line already stays.
 */
function settle(runs: Run[]): void {
  const ends = runs.flatMap((r) =>
    ([-1, 1] as const).map((way) => ({ r, way, p: way < 0 ? r.p : r.q })),
  );
  const free = (e: (typeof ends)[0], but?: Run) =>
    runs.every((s) => s === e.r || s === but || !touches(s, e.p));
  const moves: (() => void)[] = [];
  for (const end of ends) {
    if (!free(end)) continue;
    const { r, way, p } = end;
    let best: number | undefined;
    for (const s of runs) {
      const c = cross(r.dir, s.dir);
      if (s === r || Math.abs(c) < SKEW) continue;
      const d = sub(s.p, p);
      /** How far it is from the end to the other wall's line, ahead or back along this wall. */
      const gap = (cross(d, s.dir) / c) * way;
      const u = cross(d, r.dir) / c;
      const own = (r.wall.left + r.wall.right) / Math.abs(c);
      // At a corner the other wall ends here as well, also if that's a little too early or late.
      const corner = ends.some(
        (o) => o.r === s && Math.abs((o.way < 0 ? 0 : s.to) - u) <= own + EPS && free(o, r),
      );
      if (!corner && (u < -EPS || u > s.to + EPS)) continue;
      // Past the line it's in the body on the far side, and before the line on the near side.
      const { left, right } = s.wall;
      const body = way * c < 0 === gap < 0 ? left : right;
      if (Math.abs(gap) > (corner ? left + right : body) / Math.abs(c) + EPS) continue;
      if (best === undefined || Math.abs(gap) < Math.abs(best)) best = gap;
    }
    const by = best;
    // Not if hardly anything is left of it.
    if (by === undefined || r.to - r.from + by < Math.abs(by) * 2) continue;
    moves.push(() => {
      if (way < 0) r.from -= by;
      else r.to += by;
    });
  }
  // All at once, so that their order doesn't matter.
  for (const move of moves) move();
}

function split(input: GraphInput) {
  const points: V[] = [];
  const pointAt = (p: P2) => {
    for (let i = 0; i < points.length; i++) if (dist(points[i] as V, p) < EPS) return i;
    points.push([p[0], p[1]]);
    return points.length - 1;
  };
  const runs = Object.entries(input.walls).flatMap(([id, w]): Run[] => {
    const [a, b] = [input.nodes[w.a], input.nodes[w.b]];
    if (!a || !b) return [];
    const [p, q]: [V, V] = [
      [a.x, a.y],
      [b.x, b.y],
    ];
    const length = dist(p, q);
    if (length < EPS) return [];
    return [
      {
        id,
        wall: w,
        p,
        q,
        from: 0,
        to: length,
        dir: [(q[0] - p[0]) / length, (q[1] - p[1]) / length] as V,
      },
    ];
  });
  settle(runs);
  // Ends first, so that they stay exactly where they are.
  for (const r of runs) {
    pointAt(r.from ? along(r.p, r.dir, r.from) : r.p);
    pointAt(r.to === dist(r.p, r.q) ? r.q : along(r.p, r.dir, r.to));
  }
  for (let i = 0; i < runs.length; i++)
    for (let j = i + 1; j < runs.length; j++) {
      const [r, s] = [runs[i], runs[j]] as [Run, Run];
      const c = cross(r.dir, s.dir);
      if (Math.abs(c) < 1e-9) continue;
      const d = sub(s.p, r.p);
      const t = cross(d, s.dir) / c;
      const u = cross(d, r.dir) / c;
      if (t > r.from - EPS && t < r.to + EPS && u > s.from - EPS && u < s.to + EPS)
        pointAt(along(r.p, r.dir, t));
    }
  const pieces: Piece[] = [];
  const taken = new Map<string, string>();
  const overlapping = new Set<string>();
  for (const r of runs) {
    const on: { t: number; i: number }[] = [];
    points.forEach((p, i) => {
      const d = sub(p, r.p);
      const t = dot(d, r.dir);
      if (t > r.from - EPS && t < r.to + EPS && Math.abs(cross(r.dir, d)) < EPS) on.push({ t, i });
    });
    on.sort((x, y) => x.t - y.t);
    for (let k = 1; k < on.length; k++) {
      const [x, y] = [on[k - 1], on[k]] as [{ t: number; i: number }, { t: number; i: number }];
      const key = x.i < y.i ? `${x.i},${y.i}` : `${y.i},${x.i}`;
      if (taken.has(key)) {
        overlapping.add(r.id);
        continue;
      }
      taken.set(key, r.id);
      pieces.push({ wall: r.id, a: x.i, b: y.i, start: Math.max(r.from, x.t), end: y.t });
    }
  }
  return { points, pieces, overlapping: [...overlapping] };
}

/** The end of one face and the start of the next. */
interface Corner {
  end: P2;
  /** The middle of a square cut between them. */
  cut: P2[];
  start: P2;
}

function corner(p: P2, h1: Half, h2: Half): Corner {
  const e = along(p, left(h1.dir), h1.offset);
  const s = along(p, left(h2.dir), h2.offset);
  const c = cross(h1.dir, h2.dir);
  // A loose end, cut square; or two walls in line, possibly with a step between their faces.
  if (Math.abs(c) < 1e-6) return { end: e, cut: [], start: s };
  // An outside corner this sharp would grow a spike.
  if (c < 0 && dot(h1.dir, h2.dir) < -SHARP)
    return { end: e, cut: [[(e[0] + s[0]) / 2, (e[1] + s[1]) / 2]], start: s };
  const at = along(e, h1.dir, cross(sub(s, e), h2.dir) / c);
  return { end: at, cut: [], start: at };
}

export function wallGraph(input: GraphInput): WallGraph {
  const { points, pieces, overlapping } = split(input);

  const halves: Half[] = [];
  const out: Half[][] = points.map(() => []);
  pieces.forEach((s, segment) => {
    const w = input.walls[s.wall] as GraphWall;
    const [a, b] = [points[s.a] as V, points[s.b] as V];
    const l = dist(a, b);
    const dir: V = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const blank = { segment, loop: -1, start: a, end: b, cut: [], after: [] };
    const f = {
      ...blank,
      forward: true,
      from: s.a,
      to: s.b,
      dir,
      offset: w.left,
    } as unknown as Half;
    const r: Half = {
      ...blank,
      forward: false,
      from: s.b,
      to: s.a,
      dir: [-dir[0], -dir[1]],
      offset: w.right,
      twin: f,
    };
    f.twin = r;
    halves.push(f, r);
    out[s.a]?.push(f);
    out[s.b]?.push(r);
  });
  const angle = (h: Half) => Math.atan2(h.dir[1], h.dir[0]);
  for (const o of out) o.sort((x, y) => angle(x) - angle(y));
  /** The next side of the same area: turn as sharply left as possible. */
  const next = (h: Half): Half => {
    const o = out[h.to] as Half[];
    const i = o.indexOf(h.twin);
    return o[(i + o.length - 1) % o.length] as Half;
  };

  // Trace the areas, and give each its corners.
  const loops: { halves: Half[]; polygon: P2[]; lineArea: number }[] = [];
  for (const first of halves) {
    if (first.loop >= 0) continue;
    const loop: Half[] = [];
    let h = first;
    do {
      h.loop = loops.length;
      loop.push(h);
      h = next(h);
    } while (h !== first);
    const lineArea = polygonArea(loop.map((x) => points[x.from] as V));
    const polygon = corners(loop, points);
    loops.push({ halves: loop, polygon, lineArea });
  }

  // Groups of walls that hang together, to find loose groups inside rooms.
  const group = points.map((_, i) => i);
  const root = (i: number): number => {
    let r = i;
    while (group[r] !== r) r = group[r] as number;
    group[i] = r;
    return r;
  };
  for (const s of pieces) group[root(s.a)] = root(s.b);
  const groupOf = (l: (typeof loops)[0]) => root((l.halves[0] as Half).from);

  const rooms: RoomArea[] = [];
  const roomOfLoop = loops.map(() => -1);
  loops.forEach((l, i) => {
    if (l.lineArea <= EPS) return;
    roomOfLoop[i] = rooms.length;
    rooms.push({ polygon: l.polygon, holes: [], area: 0, sides: [] });
  });
  const outlines: P2[][] = [];
  loops.forEach((l, i) => {
    if (l.lineArea > EPS) return;
    const p = points[(l.halves[0] as Half).from] as V;
    let home = -1;
    let least = Number.POSITIVE_INFINITY;
    loops.forEach((o, j) => {
      if (o.lineArea <= EPS || o.lineArea >= least || groupOf(o) === groupOf(l)) return;
      const line = o.halves.map((x) => points[x.from] as V);
      if (inPolygon(p, line)) {
        home = roomOfLoop[j] as number;
        least = o.lineArea;
      }
    });
    roomOfLoop[i] = home;
    if (l.polygon.length < 3) return;
    if (home >= 0) (rooms[home] as RoomArea).holes.push(l.polygon);
    else outlines.push([...l.polygon].reverse());
  });
  loops.forEach((l, i) => {
    const room = rooms[roomOfLoop[i] as number];
    for (const h of l.halves)
      room?.sides.push({ segment: h.segment, side: h.forward ? "left" : "right" });
  });
  for (const r of rooms)
    r.area = Math.max(0, polygonArea(r.polygon) + r.holes.reduce((s, h) => s + polygonArea(h), 0));

  const segments = pieces.map((s, i): Segment => {
    const f = halves[2 * i] as Half;
    const r = halves[2 * i + 1] as Half;
    const face = (h: Half) => [
      ...h.cut,
      h.start,
      h.end,
      ...h.after,
      ...middle(h, points, pieces, out),
    ];
    const polygon = clean([...face(f), ...face(r)]).reverse();
    return {
      wall: s.wall,
      from: points[s.a] as V,
      to: points[s.b] as V,
      start: s.start,
      end: s.end,
      leftRoom: roomOfLoop[f.loop] as number,
      rightRoom: roomOfLoop[r.loop] as number,
      leftFace: [f.start, f.end],
      rightFace: [r.end, r.start],
      polygon: f.offset + r.offset < EPS ? [] : polygon,
    };
  });
  return { segments, rooms, outlines, overlapping };
}

/** Work out an area's corners, and drop sides that have no room left between their neighbors. */
function corners(loop: Half[], points: readonly V[]): P2[] {
  let live = [...loop];
  const at = (h: Half) => points[h.to] as V;
  const solve = () =>
    live.forEach((h, i) => {
      const n = live[(i + 1) % live.length] as Half;
      // Without the sides between them, the two faces still meet where their lines cross.
      const k = corner(at(h), h, n);
      const far = loop.indexOf(n) !== (loop.indexOf(h) + 1) % loop.length;
      if (far && Math.abs(cross(h.dir, n.dir)) >= 1e-6) {
        const e = along(at(h), left(h.dir), h.offset);
        const s = along(points[n.from] as V, left(n.dir), n.offset);
        const t = cross(sub(s, e), n.dir) / cross(h.dir, n.dir);
        k.end = along(e, h.dir, t);
        k.start = k.end;
      } else if (far) k.start = along(points[n.from] as V, left(n.dir), n.offset);
      h.end = k.end;
      h.after = far ? [] : k.cut;
      n.cut = h.after;
      n.start = k.start;
    });
  solve();
  for (;;) {
    let worst: Half | undefined;
    let least = -EPS;
    for (const h of live) {
      const l = dot(sub(h.end, h.start), h.dir);
      if (l < least) {
        least = l;
        worst = h;
      }
    }
    if (!worst || live.length <= 3) break;
    live = live.filter((h) => h !== worst);
    solve();
  }
  // A side that dropped out shrinks to the corner its neighbors make.
  loop.forEach((h, i) => {
    if (live.includes(h)) return;
    let j = i;
    while (!live.includes(loop[j] as Half)) j = (j + loop.length - 1) % loop.length;
    h.start = (loop[j] as Half).end;
    h.end = h.start;
    h.after = [];
    h.cut = [];
  });
  return clean(live.flatMap((h) => [h.start, h.end, ...h.after]));
}

/** Points inside the joint where `h` ends, between its two faces. */
function middle(
  h: Half,
  points: readonly V[],
  pieces: readonly Piece[],
  out: readonly Half[][],
): P2[] {
  const o = out[h.to] as Half[];
  const p = points[h.to] as V;
  if (o.length < 2) return [];
  // A wall that runs straight through keeps its shape, and the others stop at its faces.
  const through = o.find((x) =>
    o.some(
      (y) =>
        x !== y &&
        (pieces[x.segment] as Piece).wall === (pieces[y.segment] as Piece).wall &&
        x.forward,
    ),
  );
  if (!through || o.length < 3) return [p];
  const wall = (pieces[through.segment] as Piece).wall;
  const on = o.filter((x) => (pieces[x.segment] as Piece).wall === wall);
  const ahead = on.find((x) => x.forward) as Half;
  const back = on.find((x) => !x.forward) as Half;
  /** Where the cut across the through wall meets its face on one side. */
  const foot = (enter: Half, leave: Half): P2 => {
    const f = along(p, left(leave.dir), leave.offset);
    const lo = dot(sub(enter.end, f), leave.dir);
    const hi = dot(sub(leave.start, f), leave.dir);
    return along(f, leave.dir, Math.max(Math.min(lo, hi), Math.min(0, Math.max(lo, hi))));
  };
  const leftFoot = foot(back.twin, ahead);
  const rightFoot = foot(ahead.twin, back);
  if (h.twin === ahead) return [rightFoot, p, leftFoot];
  if (h.twin === back) return [leftFoot, p, rightFoot];
  return [cross(ahead.dir, h.twin.dir) > 0 ? leftFoot : rightFoot];
}

/** Drop repeated points and points in the middle of a straight side. */
function clean(points: readonly P2[]): P2[] {
  let p = points.filter(
    (q, i) => dist(q, points[(i + points.length - 1) % points.length] as P2) > 1e-6,
  );
  for (let again = true; again && p.length > 2; ) {
    again = false;
    for (let i = 0; i < p.length; i++) {
      const [a, b, c] = [p[(i + p.length - 1) % p.length], p[i], p[(i + 1) % p.length]] as [
        P2,
        P2,
        P2,
      ];
      const l = dist(a, c);
      const same = dist(a, b) < 1e-6;
      if (
        same ||
        (l > 1e-6 &&
          Math.abs(cross(sub(c, a), sub(b, a))) / l < 1e-6 &&
          dot(sub(b, a), sub(c, b)) > 0)
      ) {
        p = p.filter((_, j) => j !== i);
        again = true;
        break;
      }
    }
  }
  return p.length > 2 ? p : [];
}
