/** Sightlines [FLOW-07]: what one sees from a place, such as the front door. */

import { createMemo, createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { onWall, openingAxes, outward } from "../derive/openings.ts";
import { frontDoor, privacyOf } from "../derive/privacy.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { roomsInSight, sightFrom } from "../flow/sight.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import type { Tool } from "./tool.ts";

const list = new Intl.ListFormat("en-US");

export function sightTool(session: Session): Tool {
  const { place, ui } = session;
  const [spot, setSpot] = createSignal<{ at: P2; level: string } | undefined>(undefined, {
    ownedWrite: true,
  });
  const seen = createMemo(() => {
    const [s, level] = [spot(), place().level];
    return s && level && s.level === place().levelId
      ? { at: s.at, level, area: sightFrom(level, s.at) }
      : undefined;
  });
  const put = (at: P2) => {
    const level = place().levelId;
    if (level) setSpot({ at, level });
  };
  /** Just inside the front door, as one comes in. */
  const atDoor = () => {
    const door = frontDoor(place().variant);
    const level = door && place().variant.buildings[door.building]?.levels[door.level];
    const o = level?.openings[door?.id ?? ""];
    const w = level && o && openingAxes(level, o);
    const out = level && o && outward(level, o);
    if (!door || !o || !w || !out) return ui.notify("There's no outside door yet");
    const [x, y] = onWall(w, o.at, (w.left + w.right) / 2);
    ui.choose(door.building, door.level);
    setSpot({ at: [x - out[0] * 12, y - out[1] * 12], level: door.level });
  };
  return {
    id: "sight",
    prompt() {
      const s = seen();
      if (!s) return "Click where to look from, or drag. Enter: from the front door";
      const rooms = roomsInSight(s.level, s.area).flatMap(({ room, part }) => {
        const r = s.level.rooms[room];
        return r ? [{ r, part }] : [];
      });
      if (!rooms.length) return "No room is in sight from here";
      const shut = rooms.filter(({ r }) => privacyOf(r) === "private").map(({ r }) => r.name);
      const named = rooms.map(
        ({ r, part }) => `${r.name} ${part > 0.985 ? "all" : `${Math.ceil(part * 100)}%`}`,
      );
      return `In sight, with all doors open: ${named.join(", ")}${shut.length ? `. Private: ${list.format(shut)}` : ""}`;
    },
    onDown: (p) => put(p.p),
    onDrag: (p) => put(p.p),
    onUp: (p) => put(p.p),
    onKey(e) {
      if (e.key === "Enter") {
        atDoor();
        return true;
      }
      if (e.key !== "Escape" || !spot()) return false;
      setSpot(undefined);
      return true;
    },
    shapes() {
      const s = seen();
      return s
        ? [
            { kind: "path", d: pathData(polygonOps(s.area)), style: "ghost" },
            { kind: "mark", at: s.at, snap: "node" },
          ]
        : [];
    },
  };
}
