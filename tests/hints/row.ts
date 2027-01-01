import { flush } from "solid-js";
import { updateRoom } from "../../src/commands/roomEdits.ts";
import { addSuite, assignSuite } from "../../src/commands/suites.ts";
import { allRooms } from "../../src/derive/suites.ts";
import type { RoomUse } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

/**
 * Three rooms in a row, each 10 ft wide: left, middle and right, with doors where they're asked
 * for: at these places, in feet.
 */
export function row(doors: [number, number][]) {
  const d = drive();
  d.session.ui.setDrawing({ line: "center" });
  d.use("room");
  for (const x of [0, 10, 20]) d.drag([x, 0], [x + 10, 12]);
  d.use("door");
  for (const p of doors) {
    d.hover([...p]);
    d.click([...p]);
  }
  const { store } = d.session;
  const variant = () => {
    const v = store.current().variants[store.currentVariant()];
    if (!v) throw new Error();
    return v;
  };
  const rooms = () => allRooms(variant()).toSorted((a, b) => a.room.seed.x - b.room.seed.x);
  const at = (i: number) => {
    const r = rooms()[i];
    if (!r) throw new Error();
    return { building: r.building, level: r.level, id: r.id };
  };
  const use = (i: number, use: RoomUse) => store.dispatch(updateRoom, { ...at(i), use });
  const suites = (...of: (string | undefined)[]) => {
    store.dispatch(addSuite, { id: "m", suite: { name: "Main", tint: "blue" } });
    store.dispatch(addSuite, { id: "i", suite: { name: "In-law", tint: "rose" } });
    of.forEach((suite, i) => {
      if (suite) store.dispatch(assignSuite, { rooms: [at(i)], suite });
    });
    flush();
  };
  return { d, store, variant, rooms, at, use, suites };
}
