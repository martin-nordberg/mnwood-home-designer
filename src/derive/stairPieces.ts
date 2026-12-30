/** Stairs in 3-D (design §9.3): one piece for each flight, and one for a landing. */

import { SURFACES } from "../data/looks.ts";
import type { Prism } from "../geometry/solids.ts";
import { type Piece, piece, r3 } from "./pieces.ts";
import type { Flight, StairPlan } from "./stairs.ts";
import type { P2 } from "./wallGraph.ts";

const BOARD = 1;
const NOSING = 1;
/** From the line along the steps' corners down to the underside. */
const DEPTH = 9;

const COLORS = [SURFACES.tread, SURFACES.trim];

export function* stairPieces(s: StairPlan): Generator<Piece> {
  const item = { kind: "stair", id: s.id } as const;
  for (const [i, f] of s.flights.entries()) {
    if (f.risers < 2) continue;
    yield piece({
      id: `stair:${s.id}:${i}`,
      item,
      spec: { prisms: flight(s, f, i > 0) },
      at: [f.at[0], f.at[1], f.z],
      angle: Math.atan2(f.u[1], f.u[0]),
      colors: COLORS,
    });
  }
  const landing = s.treads.find((t) => t.landing);
  const [first] = s.flights;
  if (!landing || !first) return;
  const { at, u } = first;
  const local = ([x, y]: P2): P2 => [
    r3((x - at[0]) * u[0] + (y - at[1]) * u[1]),
    r3(-(x - at[0]) * u[1] + (y - at[1]) * u[0]),
  ];
  const c = landing.corners.map(local);
  const [x0, x1] = [Math.min(...c.map((p) => p[0])), Math.max(...c.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...c.map((p) => p[1])), Math.max(...c.map((p) => p[1]))];
  const box = (x: number): P2[] => [
    [x, y0],
    [x1, y0],
    [x1, y1],
    [x, y1],
  ];
  yield piece({
    id: `stair:${s.id}:landing`,
    item,
    spec: {
      prisms: [
        { outline: [box(x0)], z: [-10, -BOARD], slot: 1 },
        { outline: [box(x0)], z: [-BOARD, 0], slot: 0 },
      ],
    },
    at: [at[0], at[1], landing.z],
    angle: Math.atan2(u[1], u[0]),
    colors: COLORS,
  });
}

/** A solid with steps on top and a sloping underside, and a board on every step. */
function flight(s: StairPlan, f: Flight, raised: boolean): Prism[] {
  const { width, tread } = s.stair;
  const { rise } = s;
  const h = width / 2;
  const n = f.risers - 1;
  const up = (x: number) => (rise / tread) * x - DEPTH;
  // On a floor the underside starts where it reaches it.
  const low: P2[] = raised
    ? [[0, r3(up(0))]]
    : [
        [r3((DEPTH * tread) / rise), 0],
        [0, 0],
      ];
  const side: P2[] = [];
  for (let i = 1; i <= n; i++) {
    const z = r3(i * rise - BOARD);
    side.push([(i - 1) * tread, z], [i * tread, z]);
  }
  const outline = [...low, ...side, [n * tread, r3(Math.max(0, up(n * tread)))] as P2];
  if (raised) outline[outline.length - 1] = [n * tread, r3(up(n * tread))];
  // It ends before the underside leaves the floor: a couple of steps are solid.
  const short = !raised && n * tread <= (DEPTH * tread) / rise + 0.1;
  const body: P2[] = short ? [[0, 0], ...side, [n * tread, 0]] : outline;
  return [
    { outline: [[...body].reverse()], z: [-h, h], slot: 1, upright: true },
    ...Array.from({ length: n }, (_, i): Prism => {
      const [x0, x1] = [i * tread - NOSING, (i + 1) * tread];
      const z = r3((i + 1) * rise);
      return {
        outline: [
          [
            [x0, -h],
            [x1, -h],
            [x1, h],
            [x0, h],
          ],
        ],
        z: [r3(z - BOARD), z],
        slot: 0,
      };
    }),
  ];
}
