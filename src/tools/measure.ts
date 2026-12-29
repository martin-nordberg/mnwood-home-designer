/** Measuring, dimensions of your own, and notes [DIM-04]. */

import { createSignal } from "solid-js";
import { selKey } from "../app/selection.ts";
import type { Session } from "../app/session.ts";
import { addDim, addNote } from "../commands/annotate.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { newId } from "../model/ids.ts";
import type { DimPoint, ManualDim } from "../model/types.ts";
import { measureSnap } from "../plan/measureSnap.ts";
import type { Snap } from "../plan/snap.ts";
import { angleOf, feet, here, lengthLabel, run, segment, snapShapes } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

const REACH = { pen: 12, other: 9 };

/** The end of a dimension follows the wall it's on. */
const pointOf = (s: Snap): DimPoint => ({
  x: s.point[0],
  y: s.point[1],
  ...(s.wall === undefined ? {} : { wall: s.wall }),
});

/** How far a point is to the left of a line. */
const leftOf = (p: P2, a: P2, b: P2) =>
  ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) /
  (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);

function twoPoints(session: Session) {
  const [ends, setEnds] = createSignal<Snap[]>([], { ownedWrite: true });
  const [tip, setTip] = createSignal<Snap | undefined>(undefined, { ownedWrite: true });
  let now: Snap[] = [];
  return {
    ends,
    tip,
    current: () => now,
    set(list: Snap[]) {
      now = list;
      setEnds(() => list);
    },
    look(p: ToolPointer): Snap | undefined {
      const h = here(session);
      const from = now.length === 1 ? now[0]?.point : undefined;
      const s: Snap | undefined = !h
        ? undefined
        : p.shift
          ? { point: p.p, kind: "free", guides: [] }
          : measureSnap(h.level, p.p, (p.type === "pen" ? REACH.pen : REACH.other) * p.perPx, from);
      setTip(() => s);
      return s;
    },
    clear() {
      now = [];
      setEnds([]);
      setTip(undefined);
    },
  };
}

const apart = (a: Snap, b: Snap) => Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]);

export function measureTool(session: Session): Tool {
  const m = twoPoints(session);
  let fresh = false;
  return {
    id: "measure",
    prompt() {
      const [a, b] = m.ends();
      const t = b ?? m.tip();
      if (!a) return "Click the first point to measure from, or drag from it. Shift: no snapping";
      if (!t) return "Click the second point";
      const [dx, dy] = [t.point[0] - a.point[0], t.point[1] - a.point[1]];
      const text = `${feet(Math.hypot(dx, dy))} at ${angleOf(a.point, t.point)}°: ${feet(Math.abs(dx))} across, ${feet(Math.abs(dy))} up`;
      return b ? `${text}. Enter: keep it as a dimension` : text;
    },
    onHover: (p) => void m.look(p),
    onDown(p) {
      const s = m.look(p);
      fresh = m.current().length !== 1;
      if (fresh && s) m.set([s]);
    },
    onDrag: (p) => void m.look(p),
    onUp(p, click) {
      const s = m.look(p);
      const [a] = m.current();
      if (click && fresh) return;
      if (a && s && apart(a, s) > 0.01) m.set([a, s]);
    },
    onKey(e) {
      const [a, b] = m.current();
      if (e.key === "Escape" && a) {
        m.clear();
        return true;
      }
      const h = here(session);
      if (e.key !== "Enter" || !a || !b || !h) return false;
      run(session, addDim, { ...h.at, dim: { a: pointOf(a), b: pointOf(b), off: 0 } });
      m.clear();
      return true;
    },
    busy: () => m.current().length === 1,
    onCancel: m.clear,
    shapes() {
      const [a, b] = m.ends();
      const t = b ?? m.tip();
      if (!t) return [];
      if (!a) return snapShapes(t);
      return [
        { kind: "path", d: segment(a.point, t.point), style: "measure" },
        lengthLabel(a.point, t.point),
        { kind: "mark", at: a.point, snap: a.kind },
        { kind: "mark", at: t.point, snap: t.kind },
      ];
    },
  };
}

export function dimensionTool(session: Session): Tool {
  const m = twoPoints(session);
  let fresh = false;
  const [at, setAt] = createSignal<P2 | undefined>(undefined, { ownedWrite: true });
  const make = (a: Snap, b: Snap, p: P2): ManualDim => ({
    a: pointOf(a),
    b: pointOf(b),
    off: Math.round(leftOf(p, a.point, b.point)),
  });
  const clear = () => {
    m.clear();
    setAt(undefined);
  };
  const look = (p: ToolPointer) => {
    setAt(() => p.p);
    return m.current().length < 2 ? m.look(p) : undefined;
  };
  return {
    id: "dimension",
    prompt: () =>
      ["Click the first point, or drag from it to the second", "Click the second point", ""][
        m.ends().length
      ] || "Click where the dimension goes",
    onHover: (p) => void look(p),
    onDown(p) {
      const s = look(p);
      fresh = m.current().length === 0;
      if (fresh && s) m.set([s]);
    },
    onDrag: (p) => void look(p),
    onUp(p, click) {
      const [a, b] = m.current();
      const h = here(session);
      if (a && b && h) {
        const id = newId();
        if (run(session, addDim, { ...h.at, dim: make(a, b, p.p), id }))
          session.selection.set([{ kind: "manual", ...h.at, id }]);
        return clear();
      }
      const s = look(p);
      if (click && fresh) return;
      if (a && s && apart(a, s) > 0.01) m.set([a, s]);
    },
    onKey(e) {
      if (e.key !== "Escape" || !m.current().length) return false;
      clear();
      return true;
    },
    busy: () => m.current().length > 0,
    onCancel: clear,
    shapes(): Shape[] {
      const [a, b] = m.ends();
      const [t, p] = [m.tip(), at()];
      if (!a) return snapShapes(t);
      if (!b)
        return t
          ? [
              { kind: "path", d: segment(a.point, t.point), style: "measure" },
              lengthLabel(a.point, t.point),
              ...snapShapes(t),
            ]
          : [];
      const off = p ? Math.round(leftOf(p, a.point, b.point)) : 0;
      const l = apart(a, b);
      const n: P2 = [(-(b.point[1] - a.point[1]) / l) * off, ((b.point[0] - a.point[0]) / l) * off];
      const [q, r] = [a, b].map((s): P2 => [s.point[0] + n[0], s.point[1] + n[1]]) as [P2, P2];
      return [
        { kind: "path", d: segment(a.point, q), style: "guide" },
        { kind: "path", d: segment(b.point, r), style: "guide" },
        { kind: "path", d: segment(q, r), style: "measure" },
        lengthLabel(q, r, feet(l)),
      ];
    },
  };
}

export function noteTool(session: Session): Tool {
  return {
    id: "note",
    prompt: () => "Click where the note goes, then type it",
    onUp(p) {
      const h = here(session);
      if (!h) return;
      const id = newId();
      const note = { x: Math.round(p.p[0]), y: Math.round(p.p[1]), text: "Note" };
      if (!run(session, addNote, { ...h.at, note, id })) return;
      const item = { kind: "note", ...h.at, id } as const;
      session.tools.set("select");
      session.selection.set([item]);
      session.ui.setRenaming(selKey(item));
    },
  };
}
