/** Cabinets of one's own, for every design in this browser [FIX-13]. */

import { type Accessor, createSignal } from "solid-js";
import * as v from "valibot";
import { newId } from "../model/ids.ts";
import { savedCabinet } from "../model/schema.ts";
import type { SavedCabinet } from "../model/types.ts";
import { idbGet, idbPut } from "../persistence/idb.ts";

export interface CabinetLibrary {
  list: Accessor<readonly SavedCabinet[]>;
  save(c: Omit<SavedCabinet, "id">): void;
  remove(id: string): void;
}

const KEY = "cabinets";

export function createCabinetLibrary(persist = true): CabinetLibrary {
  let value: readonly SavedCabinet[] = [];
  const [list, setList] = createSignal<readonly SavedCabinet[]>(value, { ownedWrite: true });
  const set = (next: readonly SavedCabinet[], keep = true) => {
    value = next;
    setList(() => next);
    if (persist && keep) void idbPut("prefs", KEY, { version: 1, cabinets: next }).catch(() => {});
  };
  if (persist)
    void idbGet<{ version: number; cabinets: unknown[] }>("prefs", KEY)
      .then((saved) => {
        if (saved?.version !== 1) return;
        const good = saved.cabinets.flatMap((c) => {
          const r = v.safeParse(savedCabinet, c);
          return r.success ? [r.output as SavedCabinet] : [];
        });
        // Anything saved meanwhile stays.
        set([...good, ...value], false);
      })
      .catch(() => {});
  return {
    list,
    save(c) {
      const same = value.find((x) => x.name.toLowerCase() === c.name.toLowerCase());
      const next = { ...structuredClone(c), id: same?.id ?? newId() };
      set(same ? value.map((x) => (x.id === same.id ? next : x)) : [...value, next]);
    },
    remove: (id) => set(value.filter((c) => c.id !== id)),
  };
}
