/**
 * The modern farmhouse (requirements §1.5): a great room open to the roof, bedrooms upstairs, a
 * bedroom wing on one floor, dormers, and a porch along the front.
 */

import { addLevel } from "../../src/commands/levels.ts";
import { setGround, setMeta, updateLevel } from "../../src/commands/structure.ts";
import { applyStyle } from "../../src/commands/styles.ts";
import { setCeilingTreatment, setWallTreatment } from "../../src/commands/treatments.ts";
import { drive } from "../tools/drive.ts";
import { home } from "./home.ts";

export const UP = "up";

export function drawFarmhouse() {
  const h = home(drive());
  const { d, building, store } = h;
  const { ui } = d.session;
  const first = h.b().firstFloor;
  store.dispatch(setMeta, { title: "Modern farmhouse" });
  store.dispatch(updateLevel, { building, id: first, ceiling: 108 });
  store.dispatch(setGround, { id: building, above: 18 });
  d.use("room");
  d.drag([0, 0], [40, 28]);
  store.dispatch(addLevel, { building, id: UP, name: "Second floor", at: "top", walls: true });
  h.go(first);
  // The wing beside it is only on this floor.
  d.use("room");
  d.drag([40, 4], [60, 24]);
  h.walls(
    [
      [18, 0],
      [18, 28],
    ],
    [
      [28, 0],
      [28, 17],
    ],
    [
      [18, 17],
      [28, 17],
    ],
    [
      [28, 12],
      [40, 12],
    ],
    [
      [34, 12],
      [34, 17],
    ],
    [
      [34, 17],
      [40, 17],
    ],
    [
      [40, 12],
      [60, 12],
    ],
    [
      [50, 4],
      [50, 12],
    ],
  );
  h.clicks("door", [
    [24.5, 0.3],
    [28, 6],
    [34, 14.5],
    [39.7, 20],
    [45, 12],
    [55, 12],
  ]);
  ui.setDrawing({ door: "slidingGlass" });
  h.clicks("door", [[32, 27.7]]);
  ui.setDrawing({ door: "hinged", width: 72 });
  h.clicks("opening", [[18, 22.5]]);
  ui.setDrawing({ width: undefined });
  h.clicks("opening", [[24.5, 17]]);
  h.clicks("window", [
    [5, 0],
    [13, 0],
    [34, 0],
    [0, 7],
    [0, 21],
    [5, 28],
    [13, 28],
    [23.5, 28],
    [55, 24],
    [45, 24],
    [60, 18],
    [55, 4],
  ]);
  h.openings(
    [
      [23.5, 28],
      [55, 4],
    ],
    { sill: 44, height: 36 },
  );
  h.rooms(
    ["Great room", "living", [9, 8]],
    ["Entry", "entry", [25, 9]],
    ["Study", "office", [35, 9]],
    ["Powder room", "bath", [37, 16]],
    ["Kitchen", "kitchen", [32, 23]],
    ["Main bedroom", "bedroom", [50, 20]],
    ["Closet", "closet", [45, 8]],
    ["Main bath", "bath", [55, 9]],
  );
  ui.setDrawing({ stair: "straight" });
  d.use("stairs");
  d.click([19.8, 3]);
  h.cabinet("appliance:refrigerator", [19.8, 27]);
  h.cabinet("base", [21.6, 27], [28, 27]);
  h.cabinet("sink:farmhouse", [23.5, 27]);
  h.cabinet("appliance:dishwasher", [26.5, 27]);
  h.cabinet("island", [23, 20.3], [28, 22.3]);
  h.cabinet("base", [39, 23.5], [39, 27.5]);
  h.fixture("fireplace", [1.5, 14]);
  h.fixture("toilet", [38.6, 16]);
  h.fixture("pedestalSink", [38.5, 12.8]);
  h.cabinet("appliance:range", [39, 25.5]);
  h.cabinet("appliance:hood", [39.3, 25.5]);
  h.fixture("tub", [52, 5]);
  h.fixture("toilet", [59, 6]);
  h.cabinet("vanity", [59, 8], [59, 11]);
  h.cabinet("sink:basin", [59, 9.5]);
  d.key("Escape");

  h.go(UP);
  ui.setDrawing({ kind: "railing" });
  h.walls([
    [18, 0],
    [18, 28],
  ]);
  ui.setDrawing({ kind: "auto" });
  h.walls(
    [
      [28, 0],
      [28, 28],
    ],
    [
      [18, 20],
      [28, 20],
    ],
    [
      [28, 14],
      [40, 14],
    ],
  );
  h.clicks("door", [
    [28, 8],
    [28, 17],
    [24.5, 20],
  ]);
  h.clicks("window", [
    [5, 0],
    [13, 0],
    [24.5, 0],
    [34, 0],
    [0, 7],
    [0, 21],
    [5, 28],
    [13, 28],
    [23, 28],
    [34, 28],
  ]);
  h.openings([[23, 28]], { sill: 44, height: 36 });
  h.rooms(
    ["Over the great room", "other", [9, 8], { openToBelow: true, ceilingShape: "vaulted" }],
    ["Gallery", "hall", [25, 9]],
    ["Bath", "bath", [26, 23]],
    ["Bedroom 2", "bedroom", [35, 9]],
    ["Bedroom 3", "bedroom", [35, 24]],
  );
  h.fixture("tub", [20, 26]);
  h.fixture("toilet", [27, 26.5]);
  h.cabinet("vanity", [27, 21], [27, 24]);
  h.cabinet("sink:basin", [27, 22.5]);
  d.key("Escape");

  // Roofs over both parts, dormers, and a porch as long as the front.
  d.use("roof");
  d.click([34, 14]);
  h.go(first);
  d.use("roof");
  d.click([50, 14]);
  store.dispatch(applyStyle, {
    building,
    style: "farmhouse",
    parts: ["trim", "openings", "cabinets", "colors", "roof"],
  });
  h.go(UP);
  ui.setDrawing({ roofPart: "gable" });
  d.use("roof");
  for (const x of [9, 31]) d.click([x, 4]);
  h.go(first);
  ui.setDrawing({ roofPart: "chimney" });
  d.use("roof");
  d.click([1.5, 14]);
  ui.setDrawing({ roofPart: "roof", platform: "porch", porchRoof: "shed" });
  d.use("platform");
  d.drag([0, -8], [40, 0]);
  ui.setDrawing({ stair: "outdoor" });
  d.use("stairs");
  d.click([24.5, -9]);
  d.click([32, 29]);
  d.key("Escape");
  store.dispatch(setWallTreatment, {
    ...h.at("Entry"),
    treatment: { kind: "board", height: 60 },
  });
  store.dispatch(setCeilingTreatment, {
    ...h.at("Kitchen"),
    treatment: { kind: "beams", depth: 6, spacing: 48 },
  });
  d.use("select");
  return { ...h, first };
}
