import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { addRoutines, changeRoutine, deleteRoutine } from "../../src/commands/routines.ts";
import { wrapFile } from "../../src/model/factory.ts";
import { validateFile } from "../../src/model/schema.ts";
import { drive } from "../tools/drive.ts";

describe("routines in the design [FLOW-03]", () => {
  test("are added, changed, deleted, undone and saved", () => {
    const d = drive(demoHouse());
    const { store } = d.session;
    const all = () => store.current().variants[store.currentVariant()]?.routines;
    const routines = {
      a: { name: "Tea", times: 14, stops: [{ kind: "thing" as const, what: "range" }] },
    };
    expect(store.dispatch(addRoutines, { routines }).ok).toBe(true);
    expect(store.dispatch(changeRoutine, { id: "a", change: { name: " " } }).ok).toBe(false);
    store.dispatch(changeRoutine, { id: "a", change: { times: 7, hidden: true } });
    expect(all()?.a?.times).toBe(7);
    const r = validateFile(JSON.parse(JSON.stringify(wrapFile(store.current()))));
    expect(r.ok).toBe(true);
    store.dispatch(deleteRoutine, { id: "a" });
    expect(all()).toBeUndefined();
    d.undo();
    d.undo();
    expect(all()).toEqual(routines);
  });

  test("clicks pick a route, and Enter keeps it [FLOW-02]", () => {
    const d = drive(demoHouse());
    d.use("route");
    d.click([8, 10]);
    d.click([32, 22]);
    expect(d.session.tools.tool().prompt()).toContain("Living room to Kitchen: ");
    d.key("Enter");
    const { store } = d.session;
    const [r] = Object.values(store.current().variants[store.currentVariant()]?.routines ?? {});
    expect(r?.stops.map((s) => s.kind)).toEqual(["room", "room"]);
  });
});
