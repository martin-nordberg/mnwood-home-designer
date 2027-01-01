/**
 * The large colonial (requirements §1.5): a center hall with formal rooms on both sides, five bays
 * across the front, a chimney at each end, a basement, and an attic with dormers.
 */

import { addLevel } from "../../src/commands/levels.ts";
import { setGround, setMeta, updateLevel } from "../../src/commands/structure.ts";
import { applyStyle } from "../../src/commands/styles.ts";
import { setCeilingTreatment, setWallTreatment } from "../../src/commands/treatments.ts";
import { drive } from "../tools/drive.ts";
import { home, type XY } from "./home.ts";

const [WIDE, DEEP] = [48, 32];
/** Windows stand over each other, on both sides of the door. */
const BAYS = [5, 13.5, 24, 34.5, 43];
export const [UP, ATTIC, CELLAR] = ["up", "attic", "cellar"];

export function drawColonial() {
  const h = home(drive());
  const { d, building, store } = h;
  const { ui } = d.session;
  const first = h.b().firstFloor;
  store.dispatch(setMeta, { title: "Colonial" });
  store.dispatch(updateLevel, { building, id: first, ceiling: 108 });
  d.use("room");
  d.drag([0, 0], [WIDE, DEEP]);
  store.dispatch(addLevel, { building, id: UP, name: "Second floor", at: "top", walls: true });
  store.dispatch(addLevel, { building, id: CELLAR, name: "Basement", at: "bottom", walls: true });
  store.dispatch(setGround, { id: building, above: 24 });

  h.go(first);
  h.walls(
    [
      [19, 0],
      [19, DEEP],
    ],
    [
      [29, 0],
      [29, DEEP],
    ],
    [
      [0, 17],
      [19, 17],
    ],
    [
      [13, 17],
      [13, 23],
    ],
    [
      [13, 23],
      [19, 23],
    ],
    [
      [29, 15],
      [WIDE, 15],
    ],
  );
  h.clicks("door", [
    [24, 0.3],
    [19.1, 20],
    [45, DEEP - 0.3],
  ]);
  h.clicks("opening", [
    [19, 6],
    [29, 5.5],
    [29, 27],
  ]);
  ui.setDrawing({ door: "double" });
  h.clicks("door", [[19, 27.5]]);
  ui.setDrawing({ door: "hinged" });
  h.clicks("window", [
    ...BAYS.filter((x) => x !== 24).map((x): XY => [x, 0]),
    [0, 5],
    [0, 26],
    [WIDE, 5],
    [WIDE, 26],
    [5, DEEP],
    [13.5, DEEP],
    [24, DEEP],
    [35, DEEP],
  ]);
  h.openings([[35, DEEP]], { sill: 44, height: 36 });
  h.rooms(
    ["Living room", "living", [9, 4]],
    ["Library", "library", [6, 28]],
    ["Powder room", "bath", [16, 21]],
    ["Hall", "entry", [22, 15]],
    ["Dining room", "dining", [36, 4]],
    ["Kitchen", "kitchen", [34, 26]],
  );
  ui.setDrawing({ stair: "straight" });
  d.use("stairs");
  d.click([27.2, 9]);
  h.cabinet("base", [30.5, 31], [42, 31]);
  h.cabinet("sink:farmhouse", [35, 31]);
  h.cabinet("appliance:dishwasher", [38, 31]);
  h.cabinet("island", [34, 22], [41, 25]);
  h.cabinet("base", [47, 17], [47, 24]);
  h.cabinet("appliance:range", [47, 20]);
  h.cabinet("appliance:hood", [47.3, 20]);
  h.cabinet("appliance:refrigerator", [30.5, 17]);
  h.cabinet("bookcase", [0.8, 18.5], [0.8, 22]);
  h.fixture("toilet", [15, 22.5]);
  h.fixture("pedestalSink", [14, 18.5]);
  d.key("Escape");

  h.go(UP);
  h.walls(
    [
      [19, 0],
      [19, DEEP],
    ],
    [
      [29, 0],
      [29, DEEP],
    ],
    [
      [0, 18],
      [19, 18],
    ],
    [
      [10, 18],
      [10, DEEP],
    ],
    [
      [19, 25],
      [29, 25],
    ],
    [
      [29, 15],
      [WIDE, 15],
    ],
    [
      [29, 18],
      [WIDE, 18],
    ],
    [
      [38, 15],
      [38, 18],
    ],
  );
  h.clicks("door", [
    [19, 5],
    [14.5, 18],
    [10, 27],
    [29, 5],
    [29, 23],
    [24, 25],
    [33, 15],
    [43, 18],
  ]);
  h.clicks("window", [
    ...BAYS.map((x): XY => [x, 0]),
    [0, 5],
    [0, 26],
    [WIDE, 5],
    [WIDE, 26],
    [5, DEEP],
    [24, DEEP],
    [35, DEEP],
    [43, DEEP],
  ]);
  h.openings(
    [
      [5, DEEP],
      [24, DEEP],
    ],
    { sill: 44, height: 36 },
  );
  h.rooms(
    ["Main bedroom", "bedroom", [9, 4]],
    ["Main bath", "bath", [5, 21]],
    ["Dressing room", "closet", [14.5, 24]],
    ["Landing", "hall", [22, 15]],
    ["Bath", "bath", [26, 30]],
    ["Bedroom 2", "bedroom", [38, 4]],
    ["Bedroom 3", "bedroom", [38, 28]],
    ["Closet 2", "closet", [34, 16.5]],
    ["Closet 3", "closet", [45, 16.5]],
  );
  h.fixture("freeTub", [5, 30]);
  h.fixture("shower", [2, 20]);
  h.fixture("toilet", [9, 20]);
  h.cabinet("vanity", [9, 21.5], [9, 25]);
  h.cabinet("sink:basin", [9, 23]);
  h.fixture("tub", [20.5, 29]);
  h.fixture("toilet", [28, 30.5]);
  h.cabinet("vanity", [28, 26], [28, 29]);
  h.cabinet("sink:basin", [28, 27.5]);
  d.key("Escape");

  // The roof, with a chimney at each end.
  d.use("roof");
  d.click([24, 16]);
  store.dispatch(applyStyle, {
    building,
    style: "colonial",
    parts: ["trim", "openings", "cabinets", "colors", "roof"],
  });
  h.go(first);
  ui.setDrawing({ roofPart: "chimney" });
  d.use("roof");
  d.click([1.5, 11]);
  d.click([WIDE - 1.5, 11]);
  h.fixture("fireplace", [2, 11]);
  h.fixture("fireplace", [WIDE - 2, 11]);
  d.key("Escape");

  // Upstairs again, for the attic's stairs and its dormers.
  store.dispatch(addLevel, {
    building,
    id: ATTIC,
    name: "Attic",
    at: "top",
    walls: true,
    attic: true,
  });
  h.go(UP);
  ui.setDrawing({ stair: "straight", roofPart: "gable" });
  d.use("stairs");
  d.click([27.2, 9]);
  d.use("roof");
  for (const x of [10, 24, 38]) d.click([x, 6]);
  ui.setDrawing({ roofPart: "roof" });
  h.go(ATTIC);
  h.rooms(["Attic", "storage", [14, 20]]);

  // The basement, with its stairs under the others.
  h.go(CELLAR);
  h.walls(
    [
      [19, 0],
      [19, DEEP],
    ],
    [
      [29, 0],
      [29, DEEP],
    ],
  );
  h.clicks("opening", [[19, 27]]);
  h.clicks("door", [[29, 27]]);
  ui.setDrawing({ stair: "straight" });
  d.use("stairs");
  d.click([27.2, 9]);
  h.rooms(
    ["Workroom", "workshop", [9, 20]],
    ["Basement hall", "hall", [22, 28]],
    ["Furnace room", "utility", [38, 20]],
  );
  h.fixture("furnace", [44, 28]);
  h.fixture("waterHeater", [40, 30.5]);

  // Formal rooms have their woodwork.
  h.go(first);
  store.dispatch(setWallTreatment, {
    ...h.at("Dining room"),
    treatment: { kind: "wainscot", height: 36 },
  });
  store.dispatch(setWallTreatment, {
    ...h.at("Hall"),
    treatment: { kind: "chair", height: 34 },
  });
  store.dispatch(setCeilingTreatment, {
    ...h.at("Library"),
    treatment: { kind: "coffers", depth: 6, spacing: 48 },
  });
  ui.setDrawing({ stair: "outdoor" });
  d.use("stairs");
  d.click([24, -1]);
  d.click([45, DEEP + 1]);
  d.key("Escape");
  d.use("select");
  return { ...h, first };
}
