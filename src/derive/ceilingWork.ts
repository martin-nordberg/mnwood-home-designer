/** Beams, coffers and trays, centered in their room (design §9.4) [TRIM-05]. */

import type { Board } from "../geometry/boards.ts";
import type { CeilingTreatment, Level, Room } from "../model/types.ts";
import type { Beside } from "./beside.ts";
import { archRise, ceilingHeight, hasFloorAbove, longWay } from "./ceilings.ts";
import { surface } from "./finishes.ts";
import { inArea, levelGraph } from "./levelGraph.ts";
import { openAreas } from "./openBelow.ts";
import { type Piece, piece, r3, roomOf } from "./pieces.ts";
import { sweeper } from "./trim.ts";
import type { P2, RoomArea } from "./wallGraph.ts";

const isLevel = (room: Room | undefined) => (room?.ceilingShape ?? "flat") === "flat";

/** A room's, if its ceiling can have it: only beams go across a vault. */
export function ceilingWork(room: Room | undefined): CeilingTreatment | undefined {
  const t = room?.ceilingTreatment;
  return t && (t.kind === "beams" || isLevel(room)) ? t : undefined;
}

/** How high the walls are free: under the edge of a tray, or of coffers. */
export function wallTop(level: Level, room: Room | undefined, area: RoomArea, beside: Beside) {
  const high = ceilingHeight(level, room, area, beside);
  const t = ceilingWork(room);
  return t && t.kind !== "beams" ? high - t.depth : high;
}

/** Where a line runs inside a room and not under an opening. */
function insideOf(area: RoomArea, holes: readonly P2[][], p: P2, u: P2, width: number): P2[] {
  const v: P2 = [-u[1], u[0]];
  const lines = [-width / 2 + 0.05, 0, width / 2 - 0.05].map(
    (d): P2 => [p[0] + v[0] * d, p[1] + v[1] * d],
  );
  const loops = [area.polygon, ...area.holes, ...holes];
  const ts = lines.flatMap((q) =>
    loops.flatMap((loop) =>
      loop.flatMap((a, i) => {
        const b = loop[(i + 1) % loop.length] as P2;
        const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
        const k = u[0] * ey - u[1] * ex;
        if (Math.abs(k) < 1e-9) return [];
        const [wx, wy] = [a[0] - q[0], a[1] - q[1]];
        const s = (wx * u[1] - wy * u[0]) / k;
        return s >= -1e-9 && s <= 1 + 1e-9 ? [(wx * ey - wy * ex) / k] : [];
      }),
    ),
  );
  ts.sort((a, b) => a - b);
  const out: P2[] = [];
  ts.slice(1).forEach((t1, i) => {
    const t0 = ts[i] as number;
    const m = (t0 + t1) / 2;
    if (t1 - t0 < 0.02) return;
    const free = lines.every((q) => {
      const c: P2 = [q[0] + u[0] * m, q[1] + u[1] * m];
      return (
        inArea(c, area) &&
        !holes.some((h) => inArea(c, { polygon: h, holes: [], area: 0, sides: [] }))
      );
    });
    if (!free) return;
    const last = out.at(-1);
    if (last && t0 - last[1] < 0.03) out[out.length - 1] = [last[0], t1];
    else out.push([t0, t1]);
  });
  return out.filter(([a, b]) => b - a > 6);
}

export function* ceilingWorkPieces(level: Level, beside: Beside): Generator<Piece> {
  if (level.attic) return;
  for (const area of levelGraph(level).rooms) {
    const named = roomOf(level, area);
    const t = ceilingWork(named?.room);
    if (!named || !t) continue;
    const { room, id } = named;
    const { u, box } = longWay(area);
    const v: P2 = [-u[1], u[0]];
    const size: P2 = [box[1][0] - box[0][0], box[1][1] - box[0][1]];
    const high = ceilingHeight(level, room, area, beside);
    // Across a vault or an arch, from the top of one wall to the other's.
    const top =
      room.ceilingShape === "arched"
        ? high - archRise(size[1], high)
        : high - (room.ceilingShape === "vaulted" && !hasFloorAbove(area, beside.above) ? 0 : 0.1);
    const holes = [
      ...(beside.above ? openAreas(beside.above).map((a) => a.polygon) : []),
      ...(beside.stairs ?? []).flatMap((s) => s.well),
    ];
    const { origin, sweeps, run } = sweeper(area);
    const boards: Board[] = [];
    const place = (x: number, y: number): P2 => [
      (box[0][0] + x) * u[0] + (box[0][1] + y) * v[0],
      (box[0][0] + x) * u[1] + (box[0][1] + y) * v[1],
    ];
    /** Boards the same way, evenly across the room, without any at its walls. */
    const row = (
      along: P2,
      start: (d: number) => P2,
      across: number,
      width: number,
      up: number,
    ) => {
      const n = Math.max(1, Math.round(across / t.spacing));
      for (let i = 1; i < n || (n === 1 && i === 1); i++) {
        const p = start(n === 1 ? across / 2 : (across * i) / n);
        for (const [a, b] of insideOf(area, holes, p, along, width))
          boards.push({
            at: [r3(p[0] - origin[0]), r3(p[1] - origin[1])],
            u: [along[0], along[1]],
            x: [r3(a), r3(b)],
            y: [-width / 2, width / 2],
            z: [r3(top - t.depth + up), r3(top)],
            slot: 0,
          });
      }
    };
    const around = [area.polygon, ...area.holes].map((loop) =>
      loop.map((a, i) => {
        const b = loop[(i + 1) % loop.length] as P2;
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return { a, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] as P2, from: 0, to: l, wall: "" };
      }),
    );
    const edge = (wide: number) =>
      run(
        [
          [wide, -t.depth],
          [wide, 0],
        ],
        top,
        around,
      );
    if (t.kind === "tray") edge(Math.min(t.spacing, size[1] / 3));
    else {
      const width = t.kind === "beams" ? Math.max(3, Math.round(t.depth * 0.75)) : 6;
      if (t.kind === "coffers" || !t.turned) row(v, (d) => place(d, 0), size[0], width, 0);
      // The others a hair higher, so that they don't flicker where they cross.
      if (t.kind === "coffers" || t.turned) row(u, (d) => place(0, d), size[1], width, 0.02);
      if (t.kind === "coffers") edge(width / 2);
    }
    if (!boards.length && !sweeps.length) continue;
    yield piece({
      id: `beams:${id}`,
      item: { kind: "room", id },
      spec: {
        prisms: [],
        ...(sweeps.length ? { sweeps } : {}),
        ...(boards.length ? { boards } : {}),
      },
      at: [origin[0], origin[1], 0],
      angle: 0,
      surfaces: [
        surface(
          t.kind === "beams" ? "beam" : t.kind === "tray" ? "ceiling" : "trim",
          undefined,
          named,
        ),
      ],
    });
  }
}
