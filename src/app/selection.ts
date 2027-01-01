// Copied from Emmenwood Designer, src/app/selection.ts at 9e81b76, and changed.
/**
 * What's selected. It's UI state, never part of undo. Items that no longer exist in the variant
 * being edited drop out of `items()` by themselves.
 */

import { type Accessor, createMemo, createSignal } from "solid-js";
import { roofPlans } from "../derive/roofs.ts";
import type {
  BuildingId,
  ChimneyId,
  DimId,
  DormerId,
  FeatureId,
  ItemId,
  LevelId,
  NoteId,
  OpeningId,
  PlatformId,
  RoofId,
  RoomId,
  StairId,
  Variant,
  WallId,
} from "../model/types.ts";

export type SelItem =
  | { kind: "site" }
  | { kind: "feature"; id: FeatureId }
  | { kind: "building"; building: BuildingId }
  | { kind: "level"; building: BuildingId; level: LevelId }
  | { kind: "room"; building: BuildingId; level: LevelId; id: RoomId }
  | { kind: "wall"; building: BuildingId; level: LevelId; id: WallId }
  | { kind: "opening"; building: BuildingId; level: LevelId; id: OpeningId }
  /** A dimension the program made, by its key. */
  | { kind: "dim"; building: BuildingId; level: LevelId; id: string }
  /** One of the user's own. */
  | { kind: "manual"; building: BuildingId; level: LevelId; id: DimId }
  | { kind: "note"; building: BuildingId; level: LevelId; id: NoteId }
  | { kind: "item"; building: BuildingId; level: LevelId; id: ItemId }
  /** The level is the one it starts from. */
  | { kind: "stair"; building: BuildingId; level: LevelId; id: StairId }
  | { kind: "roof"; building: BuildingId; level: LevelId; id: RoofId }
  | { kind: "dormer"; building: BuildingId; level: LevelId; id: DormerId }
  | { kind: "chimney"; building: BuildingId; level: LevelId; id: ChimneyId }
  | { kind: "platform"; building: BuildingId; level: LevelId; id: PlatformId }
  /** The roof's ID, a slash, and one of the edge's keys. */
  | { kind: "roofEdge"; building: BuildingId; level: LevelId; id: string }
  | { kind: "tracing"; building: BuildingId; level: LevelId };

export const selKey = (s: SelItem): string =>
  [s.kind, "building" in s && s.building, "level" in s && s.level, "id" in s && s.id]
    .filter(Boolean)
    .join(":");

function exists(v: Variant, s: SelItem): boolean {
  if (s.kind === "site") return true;
  if (s.kind === "feature") return !!v.site.features[s.id];
  const building = v.buildings[s.building];
  if (s.kind === "building") return !!building;
  const level = building?.levels[s.level];
  if (s.kind === "level") return !!level;
  if (s.kind === "tracing") return !!level?.tracing;
  if (s.kind === "dim") return !!level && !level.dims.changes[s.id]?.hidden;
  if (s.kind === "stair") return building?.stairs[s.id]?.from === s.level;
  if (s.kind === "roof") return building?.roofs[s.id]?.level === s.level;
  if (s.kind === "chimney") return building?.chimneys[s.id]?.from === s.level;
  if (s.kind === "platform") return building?.platforms[s.id]?.level === s.level;
  if (s.kind === "dormer")
    return building?.roofs[building.dormers[s.id]?.roof as RoofId]?.level === s.level;
  if (s.kind === "roofEdge") {
    const [id, key] = s.id.split("/") as [RoofId, string];
    const plan = building && roofPlans(building).get(id);
    return !!plan?.edges.some((e) => e.keys.includes(key));
  }
  const group = {
    room: level?.rooms,
    wall: level?.walls,
    opening: level?.openings,
    manual: level?.dims.manual,
    note: level?.notes,
    item: level?.items,
  }[s.kind];
  return !!group?.[s.id];
}

export interface Selection {
  items: Accessor<SelItem[]>;
  /** The selected item, if there's exactly one. */
  one: Accessor<SelItem | undefined>;
  set(items: SelItem[]): void;
  add(items: SelItem[]): void;
  toggle(item: SelItem): void;
  clear(): void;
  has(item: SelItem): boolean;
}

export function createSelection(variant: Accessor<Variant>): Selection {
  const [raw, setRaw] = createSignal<SelItem[]>([]);
  const items = createMemo(
    () => {
      const v = variant();
      return raw().filter((s) => exists(v, s));
    },
    {
      equals: (a, b) =>
        a.length === b.length && a.every((x, i) => selKey(x) === selKey(b[i] as SelItem)),
    },
  );
  const keys = createMemo(() => new Set(items().map(selKey)));
  const dedupe = (list: SelItem[]) => [...new Map(list.map((s) => [selKey(s), s])).values()];
  return {
    items,
    one: () => (items().length === 1 ? items()[0] : undefined),
    set: (list) => setRaw(dedupe(list)),
    add: (list) => setRaw((cur) => dedupe([...cur, ...list])),
    toggle: (item) =>
      setRaw((cur) =>
        cur.some((s) => selKey(s) === selKey(item))
          ? cur.filter((s) => selKey(s) !== selKey(item))
          : [...cur, item],
      ),
    clear: () => setRaw([]),
    has: (item) => keys().has(selKey(item)),
  };
}
