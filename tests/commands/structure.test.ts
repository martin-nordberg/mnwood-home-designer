import { describe, expect, test } from "bun:test";
import { addLevel } from "../../src/commands/levels.ts";
import { createModelStore } from "../../src/commands/store.ts";
import {
  addBuilding,
  deleteBuilding,
  deleteLevel,
  updateLevel,
} from "../../src/commands/structure.ts";
import { newDesign } from "../../src/model/factory.ts";
import { floorHeights } from "../../src/model/levels.ts";
import type { Building, Variant } from "../../src/model/types.ts";

const store = () => {
  const s = createModelStore(newDesign());
  const variant = () => s.current().variants[s.currentVariant()] as Variant;
  const id = variant().buildingOrder[0] as string;
  return { s, variant, id, house: () => variant().buildings[id] as Building };
};

describe("buildings and levels", () => {
  test("a garage can be added and deleted", () => {
    const { s, variant } = store();
    s.dispatch(addBuilding, { id: "g", name: "Garage", kind: "garage" });
    expect(variant().buildingOrder.length).toBe(2);
    s.dispatch(deleteBuilding, { id: "g" });
    expect(Object.keys(variant().buildings)).toEqual(variant().buildingOrder);
  });

  test("levels go on top or underneath, and heights follow", () => {
    const { s, id, house } = store();
    s.dispatch(addLevel, { building: id, id: "up", name: "Second floor", at: "top" });
    s.dispatch(addLevel, { building: id, id: "down", name: "Basement", at: "bottom" });
    s.dispatch(updateLevel, { building: id, id: "down", ceiling: 90 });
    const z = floorHeights(house());
    expect(z.get("up")).toBe(108);
    expect(z.get("down")).toBe(-102);
    expect(z.get(house().firstFloor)).toBe(0);
  });

  test("deleting the first floor picks another, and the last level stays", () => {
    const { s, id, house } = store();
    const first = house().firstFloor;
    expect(s.dispatch(deleteLevel, { building: id, id: first }).ok).toBe(false);
    s.dispatch(addLevel, { building: id, id: "up", name: "Second floor", at: "top" });
    s.dispatch(deleteLevel, { building: id, id: first });
    expect(house().firstFloor).toBe("up");
    expect(house().levelOrder).toEqual(["up"]);
  });
});
