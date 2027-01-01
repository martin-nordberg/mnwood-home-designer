/** Routes [FLOW-02]: click where one starts and where one goes. Also adds stops to routines. */

import type { Session } from "../app/session.ts";
import { addRoutines, changeRoutine } from "../commands/routines.ts";
import { isWindow } from "../data/openings.ts";
import { isRun, roomUnder, unitAt } from "../derive/cabinetRuns.ts";
import { type RoutineWay, stopName } from "../flow/routines.ts";
import { newId } from "../model/ids.ts";
import type { Level, Stop } from "../model/types.ts";
import { feet, here, run } from "./shared.ts";
import type { Tool, ToolPointer } from "./tool.ts";

/** What a click means as a stop: an appliance or fixture, a door, or else the room. */
function stopAt(
  at: { building: string; level: string },
  level: Level,
  p: ToolPointer,
): Stop | undefined {
  const hit = p.hit();
  const room = roomUnder(level, p.p)?.id;
  if (hit?.kind === "item") {
    const i = level.items[hit.id];
    const c = isRun(i) ? unitAt(i, p.p)?.unit.content : undefined;
    const what =
      i && i.type !== "size" && !isRun(i)
        ? i.kind
        : c?.kind === "appliance"
          ? c.type
          : c?.kind === "cabinet" && c.sink
            ? `sink:${c.sink}`
            : undefined;
    if (what) {
      const stop: Stop = { kind: "thing", what, ...(room ? { in: { ...at, id: room } } : {}) };
      return stop;
    }
  }
  if (hit?.kind === "opening" && !isWindow(level.openings[hit.id]?.type ?? "fixed"))
    return { kind: "door", ...at, id: hit.id };
  return room ? { kind: "room", ...at, id: room } : undefined;
}

/** Whole feet: nobody walks to the inch. In a week it can be miles. */
export const walked = (inches: number) =>
  inches < 12 * 5280 * 0.2
    ? `${Math.round(inches / 12).toLocaleString("en-US")} ft`
    : `${(inches / 12 / 5280).toFixed(1)} miles`;

export function wayText(w: RoutineWay): string {
  const n = w.doors.length;
  const tight = w.tight.length
    ? `, ${w.tight.length === 1 ? "a tight spot" : `${w.tight.length} tight spots`} of ${feet(Math.min(...w.tight.map((t) => t.width)))}`
    : "";
  return `${walked(w.length)}, through ${n === 1 ? "1 door" : `${n || "no"} doors`}${tight}`;
}

export function routeTool(session: Session): Tool {
  const { flow, ui, place, store } = session;
  const look = (p: ToolPointer) => {
    const h = here(session);
    return h && stopAt(h.at, h.level, p);
  };
  const variant = () => place().variant;
  let picked: readonly Stop[] = [];
  const pick = (stops: readonly Stop[]) => {
    picked = stops;
    flow.setEnds(stops);
  };
  return {
    id: "route",
    highlights: true,
    prompt() {
      const adding = flow.adding();
      const r = adding && variant().routines?.[adding];
      if (r) return `Click a room, a door or an appliance to add it to “${r.name}”. Esc: done`;
      const [a, b] = flow.ends();
      if (!a) return "Click where a route starts: a room, a door or an appliance";
      const from = stopName(variant(), a) ?? "";
      if (!b) return `From ${from}. Click where it goes. It can be on another level`;
      const way = flow.route();
      const to = stopName(variant(), b) ?? "";
      if (!way) return "";
      if (way.blocked) return `There's no way to walk from ${from} to ${to}`;
      return `${from} to ${to}: ${wayText(way)}. Enter: keep it as a routine`;
    },
    onUp(p, click) {
      const s = click ? look(p) : undefined;
      if (!s) return;
      const adding = flow.adding();
      const r = adding && store.current().variants[store.currentVariant()]?.routines?.[adding];
      if (adding && r) {
        run(session, changeRoutine, {
          id: adding,
          change: { stops: [...r.stops, s] },
          label: "Add stop",
        });
        return;
      }
      pick(picked.length === 1 ? [...picked, s] : [s]);
    },
    onKey(e) {
      if (e.key === "Escape") {
        if (flow.adding()) flow.setAdding(undefined);
        else if (picked.length) pick([]);
        else return false;
        return true;
      }
      if (e.key !== "Enter" || picked.length < 2) return false;
      const names = picked.map((s) => stopName(variant(), s) ?? "");
      run(session, addRoutines, {
        routines: { [newId()]: { name: names.join(" to "), times: 7, stops: [...picked] } },
      });
      pick([]);
      ui.notify("Kept as a routine, once a day");
      return true;
    },
  };
}
