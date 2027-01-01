import { expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { twinOf } from "../../src/app/twin.ts";
import { newVariant } from "../../src/model/factory.ts";
import type { Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

test("the same place in another variant [FILE-11]", () => {
  const d = drive(demoHouse());
  const place = d.session.place();
  const same = structuredClone(place.variant) as Variant;
  expect(twinOf(place, same)?.levelId).toBe(place.levelId);
  const fresh = newVariant("Other");
  const t = twinOf(place, fresh);
  expect(t?.building.kind).toBe("house");
  expect(t?.levelId).toBe(t?.building.firstFloor);
  // It has no second floor.
  const up = place.building?.levelOrder[1] as string;
  const above = { ...place, levelId: up, level: place.building?.levels[up] } as typeof place;
  expect(twinOf(above, fresh)).toBeUndefined();
  expect(twinOf(above, same)?.levelId).toBe(up);
});
