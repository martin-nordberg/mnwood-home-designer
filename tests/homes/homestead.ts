/**
 * The homestead (requirements §1.5): a house on one floor with an in-law suite, a detached
 * workshop, a driveway and a garden.
 */

import { goToSite } from "../../src/app/site.ts";
import { addBuilding, placeBuilding, setMeta } from "../../src/commands/structure.ts";
import { applyStyle } from "../../src/commands/styles.ts";
import { addSuite, assignSuite } from "../../src/commands/suites.ts";
import type { GardenChoice } from "../../src/data/garden.ts";
import { drive } from "../tools/drive.ts";
import { home, type XY } from "./home.ts";

export const WORKSHOP = "workshop";

export function drawHomestead() {
  const h = home(drive());
  const { d, building, store } = h;
  const { ui } = d.session;
  const first = h.b().firstFloor;
  store.dispatch(setMeta, { title: "Homestead" });
  d.use("room");
  d.drag([0, 0], [64, 28]);
  h.walls(
    [
      [20, 0],
      [20, 28],
    ],
    [
      [44, 0],
      [44, 28],
    ],
    [
      [20, 12],
      [44, 12],
    ],
    [
      [20, 16],
      [44, 16],
    ],
    [
      [32, 0],
      [32, 12],
    ],
    [
      [26, 16],
      [26, 28],
    ],
    [
      [34, 16],
      [34, 28],
    ],
    [
      [44, 16],
      [64, 16],
    ],
    [
      [55, 16],
      [55, 28],
    ],
  );
  ui.setDrawing({ kind: "divider" });
  h.walls(
    [
      [0, 14],
      [20, 14],
    ],
    [
      [56, 0],
      [56, 16],
    ],
  );
  ui.setDrawing({ kind: "auto" });
  h.clicks("door", [
    [12, 0.3],
    [3, 27.7],
    [26, 12],
    [38, 12],
    [24, 16],
    [30, 16],
    [38, 16],
    [44, 14],
    [51, 0.3],
    [49, 16],
    [59, 16],
  ]);
  h.clicks("opening", [[20, 14]]);
  h.clicks("window", [
    [5, 0],
    [26, 0],
    [38, 0],
    [59, 0],
    [0, 7],
    [0, 20],
    [11, 28],
    [30, 28],
    [38, 28],
    [49, 28],
    [57.5, 28],
    [64, 7],
  ]);
  h.openings(
    [
      [11, 28],
      [30, 28],
      [57.5, 28],
    ],
    { sill: 44, height: 36 },
  );
  h.rooms(
    ["Living room", "living", [10, 9]],
    ["Kitchen", "kitchen", [10, 18]],
    ["Hall", "hall", [32, 14]],
    ["Bedroom 2", "bedroom", [26, 9]],
    ["Bedroom 3", "bedroom", [38, 9]],
    ["Laundry", "laundry", [23, 21]],
    ["Bath", "bath", [30, 19]],
    ["Main bedroom", "bedroom", [38, 25]],
    ["Sitting room", "living", [50, 11]],
    ["Kitchenette", "kitchen", [60, 11]],
    ["In-law bedroom", "bedroom", [49, 25]],
    ["In-law bath", "bath", [59, 19]],
  );
  h.cabinet("base", [6, 27], [18, 27]);
  h.cabinet("sink:double", [11, 27]);
  h.cabinet("appliance:dishwasher", [13.8, 27]);
  h.cabinet("appliance:range", [17, 27]);
  h.cabinet("appliance:hood", [17, 27.3]);
  h.cabinet("appliance:refrigerator", [19.3, 24]);
  h.cabinet("appliance:washer", [21, 26.5]);
  h.cabinet("appliance:dryer", [21, 23.5]);
  h.fixture("tub", [27, 25]);
  h.fixture("toilet", [33, 26]);
  h.cabinet("vanity", [33, 18], [33, 22]);
  h.cabinet("sink:basin", [33, 20]);
  // A kitchenette, and a shower one can walk into.
  h.cabinet("base", [63, 9.5], [63, 14]);
  h.cabinet("sink:bar", [63, 11]);
  h.fixture("shower", [62.5, 26.5]);
  h.cabinet("appliance:washer", [56, 18.5]);
  h.cabinet("appliance:dryer", [56, 21]);
  h.fixture("toilet", [56.5, 25.5]);
  h.cabinet("vanity", [63, 17], [63, 20]);
  h.cabinet("sink:basin", [63, 18.5]);
  d.key("Escape");
  d.use("roof");
  d.click([32, 14]);
  store.dispatch(applyStyle, {
    building,
    style: "craftsman",
    parts: ["trim", "openings", "cabinets", "colors", "roof"],
  });
  ui.setDrawing({ platform: "porch", porchRoof: "gable" });
  d.use("platform");
  d.drag([7, -7], [17, 0]);
  d.use("platform");
  d.drag([46, -6], [56, 0]);
  ui.setDrawing({ stair: "outdoor" });
  d.use("stairs");
  d.click([12, -8]);
  d.click([51, -7]);
  d.click([3, 29]);
  d.key("Escape");

  // Two households.
  const rooms = (...names: string[]) => names.map((n) => h.named(n));
  store.dispatch(addSuite, { id: "main", suite: { name: "Main", tint: "blue" } });
  store.dispatch(addSuite, {
    id: "inlaw",
    suite: { name: "In-law", tint: "rose" },
    rooms: rooms("Sitting room", "Kitchenette", "In-law bedroom", "In-law bath"),
  });
  store.dispatch(assignSuite, {
    suite: "main",
    rooms: rooms(
      "Hall",
      "Laundry",
      "Living room",
      "Kitchen",
      "Bedroom 2",
      "Bedroom 3",
      "Bath",
      "Main bedroom",
    ),
  });

  // The workshop stands behind, with its doors to the drive.
  store.dispatch(addBuilding, { id: WORKSHOP, name: "Workshop", kind: "workshop" });
  store.dispatch(placeBuilding, { id: WORKSHOP, place: { x: 80 * 12, y: 30 * 12, angle: 0 } });
  const shop = h.variant().buildings[WORKSHOP]?.firstFloor as string;
  h.go(shop, WORKSHOP);
  d.use("room");
  d.drag([0, 0], [30, 24]);
  ui.setDrawing({ door: "garage" });
  h.clicks("door", [[9, 0.3]]);
  ui.setDrawing({ door: "hinged" });
  h.clicks("door", [[20, 0.3]]);
  h.clicks("window", [
    [25, 0],
    [30, 12],
    [0, 12],
    [10, 24],
    [20, 24],
  ]);
  h.rooms(["Workshop", "workshop", [15, 16]]);
  d.use("roof");
  d.click([15, 12]);
  store.dispatch(applyStyle, {
    building: WORKSHOP,
    style: "craftsman",
    parts: ["trim", "openings", "roof"],
  });

  // Outdoors, in the site's coordinates.
  goToSite(d.session);
  const garden = (what: GardenChoice, at: XY[], width?: number) => {
    ui.setDrawing({ garden: what, ...(width ? { gardenWidth: width } : {}) });
    d.use("select");
    d.use("garden");
    for (const p of at) d.click(p);
    if (!what.startsWith("plant")) d.key("Enter");
  };
  garden(
    "strip:gravel",
    [
      [89, -60],
      [89, 30],
    ],
    144,
  );
  garden(
    "strip:stone",
    [
      [83, -14],
      [12, -14],
      [12, -9],
    ],
    48,
  );
  garden(
    "strip:stone",
    [
      [51, -14],
      [51, -8],
    ],
    48,
  );
  garden("area:bed", [
    [18, -4],
    [44, -4],
    [44, -1],
    [18, -1],
  ]);
  garden("area:mulch", [
    [-2, 44],
    [24, 44],
    [24, 60],
    [-2, 60],
  ]);
  garden("fence:picket", [
    [-6, 40],
    [28, 40],
    [28, 64],
    [-6, 64],
    [-6, 40],
  ]);
  garden("plant:tree", [
    [-14, -20],
    [40, -34],
    [-12, 50],
    [66, 62],
  ]);
  garden("plant:evergreen", [
    [118, 64],
    [122, 48],
  ]);
  garden("plant:shrub", [
    [22, -2.5],
    [28, -2.5],
    [34, -2.5],
    [40, -2.5],
  ]);
  d.key("Escape");
  ui.choose(building, first);
  d.use("select");
  return { ...h, first };
}
