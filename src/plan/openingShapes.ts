/** Plan symbols of doors and windows, as builders draw them [OPEN-02, OPEN-03]. */

import { BAR, doorSpan } from "../data/openingStyles.ts";
import { bayPlace, bayShape } from "../derive/bay.ts";
import { onWall, openingAxes, openingOutline } from "../derive/openings.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Level, Opening } from "../model/types.ts";
import type { PathOp, PlanStyle } from "./primitives.ts";

const line = (...p: P2[]): PathOp[] => p.map((q, i): PathOp => [i ? "L" : "M", q[0], q[1]]);
const ring = (...p: P2[]): PathOp[] => [...line(...p), ["Z"]];

export function openingShapes(
  level: Level,
  o: Opening,
): [part: string, style: PlanStyle, ops: PathOp[]][] {
  const w = openingAxes(level, o);
  if (!w) return [];
  const { width } = o;
  const forward = o.hinge === "start" ? 1 : -1;
  const jamb = o.at - (forward * width) / 2;
  const thick = w.left - w.right;
  /** From the hinge jamb toward the other one, and out from the face it opens toward. */
  const out = (t: number, s: number): P2 =>
    onWall(w, jamb + forward * t, o.swing === "left" ? w.left + s : w.right - s);
  /** The same way along, and through the wall from the face it opens toward: 0 to 1. */
  const inside = (t: number, k: number): P2 => out(t, -k * thick);

  /** An open leaf with the arc it swings through. */
  const leaf = (hinge: number, toward: 1 | -1, size: number, angle = 90) => {
    const a = (angle * Math.PI) / 180;
    const pin = out(hinge, 0);
    const tip = out(hinge + toward * size * Math.cos(a), size * Math.sin(a));
    const shut = out(hinge + toward * size, 0);
    const turn = (tip[0] - pin[0]) * (shut[1] - pin[1]) - (tip[1] - pin[1]) * (shut[0] - pin[0]);
    return {
      leaf: line(pin, tip),
      arc: [
        ["M", tip[0], tip[1]],
        ["A", size, turn > 0, shut[0], shut[1]],
      ] as PathOp[],
    };
  };
  const clear = ring(inside(0, 0), inside(width, 0), inside(width, 1), inside(0, 1));
  const jambs = [...line(inside(0, 0), inside(0, 1)), ...line(inside(width, 0), inside(width, 1))];
  const faces = [...line(inside(0, 0), inside(width, 0)), ...line(inside(0, 1), inside(width, 1))];
  const parts: ReturnType<typeof openingShapes> = [
    ["", "clear", clear],
    [":jambs", "line", jambs],
  ];
  const add = (part: string, style: PlanStyle, ops: PathOp[]) => parts.push([part, style, ops]);

  const [from, to] = doorSpan(o);
  if (to - from < width) {
    // Sidelights: glass on both sides of the bar.
    const lights = [
      [0, from - BAR],
      [to + BAR, width],
    ] as const;
    add(
      ":lights",
      "thin",
      lights.flatMap(([a, b]) =>
        b - a > 1
          ? [
              ...line(inside(a, 0), inside(b, 0)),
              ...line(inside(a, 1), inside(b, 1)),
              ...line(inside(a, 0.5), inside(b, 0.5)),
            ]
          : [],
      ),
    );
    add(
      ":bars",
      "line",
      [from, to].flatMap((t) => (t > 0 && t < width ? line(inside(t, 0), inside(t, 1)) : [])),
    );
  }
  switch (o.type) {
    case "hinged": {
      const l = leaf(from, 1, to - from);
      add(":leaf", "line", l.leaf);
      add(":arc", "thin", l.arc);
      break;
    }
    case "double": {
      const half = (to - from) / 2;
      const [a, b] = [leaf(from, 1, half), leaf(to, -1, half)];
      add(":leaf", "line", [...a.leaf, ...b.leaf]);
      add(":arc", "thin", [...a.arc, ...b.arc]);
      break;
    }
    case "pocket": {
      // Half open, with the pocket it slides into.
      const [p, q] = [0.38, 0.62];
      add(
        ":pocket",
        "clear",
        ring(inside(0, p), inside(-width, p), inside(-width, q), inside(0, q)),
      );
      add(":leaf", "line", line(inside(-width * 0.55, 0.5), inside(width * 0.45, 0.5)));
      break;
    }
    case "bifold": {
      const fold = (from: number, toward: 1 | -1, size: number) => {
        // Two panels, folded to 60°.
        const [x, y] = [size / 4, (size / 2) * Math.sin(Math.PI / 3)];
        return line(out(from, 0), out(from + toward * x, y), out(from + toward * 2 * x, 0));
      };
      add(
        ":leaf",
        "line",
        width > 36 ? [...fold(0, 1, width / 2), ...fold(width, -1, width / 2)] : fold(0, 1, width),
      );
      break;
    }
    case "slidingGlass":
    case "slider":
      add(":faces", "thin", faces);
      add(":leaf", "line", [
        ...line(inside(0, 0.35), inside(width * 0.52, 0.35)),
        ...line(inside(width * 0.48, 0.65), inside(width, 0.65)),
      ]);
      break;
    case "garage":
      add(":leaf", "line", line(inside(0, 0.15), inside(width, 0.15)));
      // Where the door goes when it's up.
      add(":up", "dashed", line(out(0, 0), out(0, o.height), out(width, o.height), out(width, 0)));
      break;
    case "doubleHung":
      add(":faces", "thin", faces);
      add(":glass", "thin", [
        ...line(inside(0, 0.4), inside(width, 0.4)),
        ...line(inside(0, 0.6), inside(width, 0.6)),
      ]);
      break;
    case "fixed":
      add(":faces", "thin", faces);
      add(":glass", "thin", line(inside(0, 0.5), inside(width, 0.5)));
      break;
    case "casement": {
      const l = leaf(0, 1, width, 30);
      add(":faces", "thin", faces);
      add(":glass", "thin", [...line(inside(0, 0.5), inside(width, 0.5)), ...l.leaf, ...l.arc]);
      break;
    }
    case "bay": {
      const place = bayPlace(w, o);
      const { outer, inner, windows } = bayShape(o, thick);
      add(":bay", "clear", ring(...openingOutline(level, o)));
      add(":walls", "line", [...line(...outer.map(place)), ...line(...inner.map(place))]);
      add(":seat", "thin", faces);
      add(
        ":glass",
        "thin",
        windows.flatMap(({ at, angle, width: wide }) => {
          const [x, y] = [(Math.cos(angle) * wide) / 2, (Math.sin(angle) * wide) / 2];
          return line(place([at[0] - x, at[1] - y]), place([at[0] + x, at[1] + y]));
        }),
      );
      break;
    }
    case "cased":
      add(":faces", "dashed", faces);
  }
  return parts;
}
