/** Putting down fixtures: bathrooms, equipment and fireplaces [FIX-03, FIX-06, FIX-09]. */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { addItem } from "../commands/items.ts";
import { FIXTURES } from "../data/fixtures.ts";
import { roomUnder } from "../derive/cabinetRuns.ts";
import { againstFaces, backToWall, facesOf } from "../derive/items.ts";
import { newId } from "../model/ids.ts";
import type { Fixture, Level } from "../model/types.ts";
import { fixturePaths } from "../plan/fixtureShapes.ts";
import { itemSize } from "../plan/labels.ts";
import { roundTo } from "../plan/snap.ts";
import { here, run } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

export function fixtureTool(session: Session): Tool {
  const [ghost, setGhost] = createSignal<Fixture | undefined>(undefined, { ownedWrite: true });
  let now: Fixture | undefined;
  let turns = 0;
  let last: ToolPointer | undefined;
  const show = (f: Fixture | undefined) => {
    now = f;
    setGhost(() => f);
  };
  const usual = (level: Level, p: ToolPointer): Fixture => {
    const kind = session.ui.drawing().fixture;
    const { name, width, depth, height, z = 0, toCeiling } = FIXTURES[kind];
    const room = toCeiling ? roomUnder(level, p.p)?.room : undefined;
    return {
      type: "fixture",
      kind,
      name,
      x: p.p[0],
      y: p.p[1],
      angle: 0,
      width,
      depth,
      height: toCeiling ? (room?.ceiling ?? level.ceiling) : height,
      z,
    };
  };
  const look = (p: ToolPointer) => {
    last = p;
    const h = here(session);
    if (!h) return;
    const raw = usual(h.level, p);
    const faces = facesOf(h.level);
    const reach = Math.max(14, (p.type === "pen" ? 14 : 10) * p.perPx);
    const angle = ((p.shift ? 0 : (backToWall(faces, raw, reach) ?? 0)) + turns * 90) % 360;
    const step = session.store.current().settings.adjustSnap;
    const item = { ...raw, angle, x: roundTo(raw.x, step), y: roundTo(raw.y, step) };
    show(p.shift ? { ...raw, angle } : againstFaces(faces, item, reach));
  };
  const put = () => {
    const h = here(session);
    if (!h || !now) return;
    const id = newId();
    if (run(session, addItem, { ...h.at, item: now, id }))
      session.selection.set([{ kind: "item", ...h.at, id }]);
    show(undefined);
  };
  return {
    id: "fixture",
    prompt: () => "Click where it goes. Near a wall it turns its back to it. R: turn",
    onHover: look,
    onDown: look,
    onDrag: look,
    onUp(p) {
      look(p);
      put();
    },
    onKey(e) {
      if (e.key !== "r" && e.key !== "R") return false;
      turns += e.key === "R" ? 3 : 1;
      if (last) look(last);
      return true;
    },
    onCancel: () => show(undefined),
    shapes(): Shape[] {
      const f = ghost();
      if (!f) return [];
      const { edge, lines } = fixturePaths(f);
      return [
        { kind: "path", d: edge, style: "ghost" },
        ...(lines ? [{ kind: "path", d: lines, style: "outline" } as const] : []),
        { kind: "label", at: [f.x, f.y], text: itemSize(f) },
      ];
    },
  };
}
