/** The starter house [FILE-06]: a small cottage with a porch. `scripts/starter.ts` saves it. */

import { updateOpening } from "../../src/commands/openings.ts";
import { setMeta } from "../../src/commands/structure.ts";
import { applyStyle } from "../../src/commands/styles.ts";
import { drive } from "../tools/drive.ts";
import { home, type XY } from "./home.ts";

export function drawStarter() {
  const h = home(drive());
  const { d, building, store } = h;
  const { ui, place } = d.session;
  d.use("room");
  d.drag([0, 0], [40, 26]);
  d.use("wall");
  const walls: [XY, XY][] = [
    [
      [22, 0],
      [22, 26],
    ],
    [
      [22, 11],
      [40, 11],
    ],
    [
      [22, 15],
      [40, 15],
    ],
    [
      [30, 15],
      [30, 26],
    ],
  ];
  for (const [a, b] of walls) d.drag(a, b);
  ui.setDrawing({ kind: "divider" });
  d.drag([0, 15], [22, 15]);
  ui.setDrawing({ kind: "interior" });
  h.clicks("door", [
    [14, 0.3],
    [36, 11],
    [26, 15],
    [35, 15],
    [3, 25.7],
  ]);
  h.clicks("opening", [[22, 13]]);
  h.clicks("window", [
    [4.5, 0],
    [31, 0],
    [40, 5.5],
    [40, 20.5],
    [35, 26],
    [26, 26],
    [11, 26],
    [0, 7.5],
    [0, 20],
  ]);
  h.room([11, 10], { name: "Living room", use: "living" });
  h.room([11, 18], { name: "Kitchen", use: "kitchen" });
  h.room([26, 13], { name: "Hall", use: "hall" });
  h.room([31, 9], { name: "Bedroom", use: "bedroom" });
  h.room([26, 19], { name: "Bath", use: "bath" });
  h.room([35, 23], { name: "Main bedroom", use: "bedroom" });
  // Those over the sinks are higher.
  const level = place().levelId as string;
  const high = Object.entries(d.level().openings).flatMap(([id, o]) => {
    const w = d.level().walls[o.host.wall];
    const [a, b] = [w && d.level().nodes[w.a], w && d.level().nodes[w.b]];
    const back = !!a && !!b && Math.min(a.y, b.y) > 25 * 12;
    const x = (a && b && a.x + Math.sign(b.x - a.x) * o.at) ?? 0;
    return o.type === "doubleHung" && back && x < 30 * 12 ? [id] : [];
  });
  store.dispatch(updateOpening, {
    building,
    level,
    ids: high,
    change: { sill: 44, height: 36 },
  });
  h.cabinet("base", [6, 25], [20, 25]);
  h.cabinet("sink:double", [11, 25]);
  h.cabinet("appliance:dishwasher", [13.8, 25]);
  h.cabinet("appliance:range", [17, 25]);
  h.cabinet("wall", [14, 25.3], [20, 25.3]);
  h.cabinet("appliance:hood", [17, 25.3]);
  h.cabinet("appliance:refrigerator", [21.3, 23]);
  h.fixture("tub", [23, 23]);
  h.cabinet("vanity", [29.3, 17], [29.3, 20]);
  h.cabinet("sink:basin", [29.3, 18.5]);
  h.fixture("toilet", [29, 23]);
  d.key("Escape");

  d.use("roof");
  d.click([11, 8]);
  ui.setDrawing({ platform: "porch", porchRoof: "shed" });
  d.use("platform");
  d.drag([9, -7], [19, 0]);
  ui.setDrawing({ stair: "outdoor" });
  d.use("stairs");
  d.click([14, -8]);
  d.key("Escape");
  store.dispatch(applyStyle, {
    building,
    style: "colonial",
    parts: ["trim", "openings", "cabinets", "colors"],
  });
  store.dispatch(setMeta, { title: "Starter house" });
  d.use("select");
  return h;
}
