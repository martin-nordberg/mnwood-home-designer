/** Sets a tracing image's scale: mark two points on it and type how far apart they are [FILE-07]. */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { updateTracing } from "../commands/tracing.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { scaledTo } from "../plan/tracing.ts";
import { feet, here, lengthLabel, run, segment } from "./shared.ts";
import type { Shape, Tool } from "./tool.ts";

export function scaleImageTool(session: Session): Tool {
  const [ends, setEnds] = createSignal<P2[]>([], { ownedWrite: true });
  const [tip, setTip] = createSignal<P2 | undefined>(undefined, { ownedWrite: true });
  let now: P2[] = [];
  let fresh = false;
  const set = (list: P2[]) => {
    now = list;
    setEnds(() => list);
  };
  return {
    id: "scaleImage",
    prompt: () =>
      [
        "On the image, click one end of something whose length you know",
        "Click its other end. The longer it is, the more exact the scale",
        "Type how long it really is",
      ][ends().length] ?? "",
    onHover: (p) => setTip(() => p.p),
    onDown(p) {
      fresh = now.length !== 1;
      if (fresh) set([p.p]);
    },
    onDrag: (p) => setTip(() => p.p),
    onUp(p, click) {
      setTip(() => p.p);
      const [a] = now;
      if ((click && fresh) || !a || Math.hypot(p.p[0] - a[0], p.p[1] - a[1]) < p.perPx * 5) return;
      set([a, p.p]);
      session.tools.ask([""]);
    },
    onKey(e) {
      if (e.key !== "Escape" || !now.length) return false;
      set([]);
      return true;
    },
    busy: () => now.length > 0,
    onCancel: () => set([]),
    entry: () => (now.length === 2 ? [{ label: "Real length", unit: "feet" }] : undefined),
    onEntry([length]) {
      const h = here(session);
      const [a, b] = now;
      if (!h?.level.tracing || !a || !b || length === undefined) return;
      const change = { ...scaledTo(h.level.tracing, a, b, length), locked: true };
      if (!run(session, updateTracing, { ...h.at, change, label: "Scale tracing image" })) return;
      session.tools.set("select");
      session.selection.set([{ kind: "tracing", ...h.at }]);
      session.ui.viewRequests.emit({ kind: "fit" });
    },
    shapes(): Shape[] {
      const [a, b] = ends();
      const t = b ?? tip();
      if (!t) return [];
      if (!a) return [{ kind: "mark", at: t, snap: "free" }];
      return [
        { kind: "path", d: segment(a, t), style: "measure" },
        { kind: "mark", at: a, snap: "node" },
        { kind: "mark", at: t, snap: "node" },
        ...(b ? [] : [lengthLabel(a, t, `${feet(Math.hypot(t[0] - a[0], t[1] - a[1]))} now`)]),
      ];
    },
  };
}
