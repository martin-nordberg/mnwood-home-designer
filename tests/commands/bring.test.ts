import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { updateBuilding } from "../../src/commands/structure.ts";
import { addSuite, assignSuite } from "../../src/commands/suites.ts";
import { addVariant, bringParts, duplicateVariant } from "../../src/commands/variants.ts";
import { wrapFile } from "../../src/model/factory.ts";
import { validateFile } from "../../src/model/schema.ts";
import type { Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

describe("between variants [FILE-08]", () => {
  const start = () => {
    const d = drive(demoHouse());
    const { store } = d.session;
    const now = (id: string) => store.current().variants[id] as Variant;
    const first = store.currentVariant();
    return { d, store, now, first, house: now(first).buildingOrder[0] as string };
  };

  test("a building takes the place of its copy, and undo puts it back", () => {
    const { store, now, first, house, d } = start();
    store.dispatch(duplicateVariant, { from: first, id: "b", name: "B" });
    store.switchVariant("b");
    store.dispatch(updateBuilding, { id: house, name: "Long house" });
    store.switchVariant(first);
    expect(store.dispatch(bringParts, { from: "b", buildings: [house] }).ok).toBe(true);
    expect(now(first).buildings[house]?.name).toBe("Long house");
    expect(now(first).buildingOrder).toEqual(now("b").buildingOrder);
    d.undo();
    expect(now(first).buildings[house]?.name).toBe("House");
    expect(store.dispatch(bringParts, { from: first, buildings: [house] }).ok).toBe(false);
  });

  test("into an empty one it's added, with its suites", () => {
    const { store, now, first, house } = start();
    store.dispatch(addSuite, { id: "s", suite: { name: "Main", tint: "blue" } });
    store.dispatch(assignSuite, {
      rooms: [{ building: house, level: "first", id: "r1" }],
      suite: "s",
    });
    store.dispatch(addVariant, { id: "b", name: "B" });
    store.switchVariant("b");
    store.dispatch(bringParts, { from: first, buildings: [house], parts: ["interior", "site"] });
    expect(now("b").buildingOrder).toHaveLength(2);
    expect(now("b").suites).toEqual({ s: { name: "Main", tint: "blue" } });
    // Its own from now on.
    store.dispatch(updateBuilding, { id: house, name: "Other" });
    expect(now(first).buildings[house]?.name).toBe("House");
    expect(validateFile(JSON.parse(JSON.stringify(wrapFile(store.current())))).ok).toBe(true);
  });

  test("rooms copied in one are pasted right where they were in another", () => {
    const { d, store, now, first } = start();
    store.dispatch(addVariant, { id: "b", name: "B" });
    d.click([8, 7]);
    const text = d.session.clipboard.copyText();
    store.switchVariant("b");
    d.hover([0, 0]);
    d.session.clipboard.paste(text);
    d.key("Enter");
    const [level] = Object.values(Object.values(now("b").buildings)[0]?.levels ?? {});
    const [room] = Object.values(level?.rooms ?? {});
    expect(room?.name).toBe("Living room");
    const old =
      now(first).buildings.house?.levels.first ??
      Object.values(now(first).buildings)[0]?.levels.first;
    const xs = (l: typeof level) => Object.values(l?.nodes ?? {}).map((n) => n.x);
    expect(Math.min(...xs(level))).toBe(Math.min(...xs(old)));
  });
});
