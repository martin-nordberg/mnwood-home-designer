/** Drives the plan's tools without a browser. Points are in feet. */

import { flush } from "solid-js";
import { createPrefsStore, mergePrefs } from "../../src/app/prefs.ts";
import { createSession } from "../../src/app/session.ts";
import type { ToolId } from "../../src/app/ui.ts";
import { levelGraph } from "../../src/derive/levelGraph.ts";
import { newDesign } from "../../src/model/factory.ts";
import type { Design, Level } from "../../src/model/types.ts";
import { pickPlan } from "../../src/plan/pick.ts";
import { visibleDims } from "../../src/tools/shared.ts";
import type { ToolPointer } from "../../src/tools/tool.ts";

type XY = [number, number];

export function drive(design: Design = newDesign()) {
  const session = createSession(createPrefsStore(mergePrefs(undefined), false), design);
  flush();
  const level = () => {
    const { buildingId, levelId } = session.place();
    const v = session.store.current().variants[session.store.currentVariant()];
    return v?.buildings[buildingId as string]?.levels[levelId as string] as Level;
  };
  const pointer = ([x, y]: XY, more: Partial<ToolPointer> = {}): ToolPointer => ({
    p: [x * 12, y * 12],
    perPx: 0.5,
    shift: false,
    ctrl: false,
    alt: false,
    fine: false,
    type: "mouse",
    hit: () => pickPlan(level(), [x * 12, y * 12], 2.5, { dims: visibleDims(session, level()) }),
    ...more,
  });
  const page = { x: 0, y: 0 };
  const { tools } = session;
  const done = <T>(r: T) => {
    flush();
    return r;
  };
  return {
    session,
    level,
    graph: () => levelGraph(level()),
    /** Square feet of each room, smallest first. */
    areas: () =>
      levelGraph(level())
        .rooms.map((r) => r.area / 144)
        .sort((a, b) => a - b),
    use: (id: ToolId) => done(tools.set(id)),
    hover: (at: XY, more?: Partial<ToolPointer>) => done(tools.hover(pointer(at, more), page)),
    click(at: XY, more?: Partial<ToolPointer>) {
      tools.hover(pointer(at, more), page);
      flush();
      tools.down(pointer(at, more));
      tools.up(pointer(at, more), true);
      flush();
    },
    drag(from: XY, to: XY, more?: Partial<ToolPointer>) {
      tools.hover(pointer(from, more), page);
      tools.down(pointer(from, more));
      for (const k of [0.3, 0.7, 1]) {
        const at: XY = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
        tools.drag(pointer(at, more), page);
        flush();
      }
      tools.up(pointer(to, more), false);
      flush();
    },
    key: (key: string) => done(tools.key({ key, ctrlKey: false, metaKey: false, altKey: false })),
    enter: (...texts: string[]) => done(tools.submitEntry(texts)),
    shapes: () => tools.tool().shapes?.() ?? [],
    undo: () => done(session.store.undo()),
    notices: () => session.ui.notices().map((n) => n.text),
  };
}
