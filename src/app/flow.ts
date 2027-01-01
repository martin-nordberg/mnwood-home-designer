/**
 * Routes, routines and traffic as they're shown (design §11) [FLOW-02, FLOW-03, FLOW-04]. Ways
 * are found a moment after a change, one variant at a time, and only while somebody looks.
 */

import { type Accessor, createEffect, createSignal } from "solid-js";
import { walkGrid } from "../flow/grid.ts";
import { type RoutineWay, routineWays, stopsWay } from "../flow/routines.ts";
import { type Traffic, trafficMap } from "../flow/traffic.ts";
import type { RoutineId, Stop, Variant, VariantId } from "../model/types.ts";
import type { Session } from "./session.ts";

const PAUSE = 250;

export interface Flow {
  /** The stops of the route that's being picked. */
  ends: Accessor<readonly Stop[]>;
  setEnds(stops: readonly Stop[]): void;
  /** Once there are two. */
  route: Accessor<RoutineWay | undefined>;
  /** The routine that clicks add stops to. */
  adding: Accessor<RoutineId | undefined>;
  setAdding(id: RoutineId | undefined): void;
  ways: Accessor<ReadonlyMap<VariantId, ReadonlyMap<RoutineId, RoutineWay>>>;
  traffic: Accessor<Traffic>;
}

export function createFlow({ store, place, ui }: Pick<Session, "store" | "place" | "ui">): Flow {
  const own = { ownedWrite: true };
  const [ends, setEnds] = createSignal<readonly Stop[]>([], own);
  const [route, setRoute] = createSignal<RoutineWay | undefined>(undefined, own);
  const [adding, setAdding] = createSignal<RoutineId | undefined>(undefined, own);
  const [ways, setWays] = createSignal<Flow["ways"] extends Accessor<infer W> ? W : never>(
    new Map(),
    own,
  );
  const [traffic, setTraffic] = createSignal<Traffic>(new Map(), own);
  const picking = () => ui.tool() === "route";

  createEffect(
    () => [picking() ? ends() : [], place().variant] as const,
    ([stops, variant]) => {
      setRoute(() => (stops.length > 1 ? stopsWay(variant, stops) : undefined));
    },
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  /** What each variant's ways were found for. */
  const done = new Map<VariantId, { v: Variant; ways: Map<RoutineId, RoutineWay> }>();
  createEffect(
    () => {
      const [shown, map] = [picking(), ui.trafficShown()];
      const now = store.variant();
      const { variants, variantOrder } = store.model();
      // The one that's shown comes first. The others are only to compare with.
      const ids = shown ? [now, ...variantOrder.filter((id) => id !== now)] : map ? [now] : [];
      return ids.flatMap((id): [VariantId, Variant][] => {
        const v = variants[id];
        return v ? [[id, v]] : [];
      });
    },
    (wanted) => {
      clearTimeout(timer);
      const look = (n: number) => {
        // Not in the middle of a drag.
        if (store.inPreview()) {
          timer = setTimeout(() => look(n), PAUSE);
          return;
        }
        const [id, v] = wanted[n] ?? [];
        if (!id || !v) return;
        const before = done.get(id)?.v;
        if (
          before?.buildings !== v.buildings ||
          before.site !== v.site ||
          before.routines !== v.routines
        )
          done.set(id, { v, ways: routineWays(v) });
        setWays(
          () =>
            new Map(
              wanted.flatMap(([id]) => {
                const w = done.get(id);
                return w ? [[id, w.ways]] : [];
              }),
            ),
        );
        if (!n) setTraffic(() => mapOf(v, done.get(id)?.ways));
        timer = setTimeout(() => look(n + 1), 0);
      };
      timer = setTimeout(() => look(0), done.size ? PAUSE : 0);
    },
  );
  return {
    ends,
    setEnds: (s) => setEnds(() => s),
    route,
    adding,
    setAdding: (id) => setAdding(() => id),
    ways,
    traffic,
  };
}

const mapOf = (v: Variant, ways: ReadonlyMap<RoutineId, RoutineWay> = new Map()): Traffic => {
  const shown = [...ways].flatMap(([id, w]) => {
    const r = v.routines?.[id];
    return r && !r.hidden
      ? w.legs.flatMap((route) => (route ? [{ route, times: r.times }] : []))
      : [];
  });
  return shown.length ? trafficMap(walkGrid(v), shown) : new Map();
};
