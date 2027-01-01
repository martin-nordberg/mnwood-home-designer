/** Household names for rooms, and what they say about a room's use [DP-05, WALL-05]. */

import type { Privacy, RoomUse } from "../model/types.ts";

export const ROOM_NAMES: Record<RoomUse, string> = {
  living: "Living room",
  dining: "Dining room",
  kitchen: "Kitchen",
  pantry: "Pantry",
  bedroom: "Bedroom",
  bath: "Bathroom",
  closet: "Closet",
  hall: "Hall",
  entry: "Entry",
  stairs: "Stairs",
  office: "Office",
  library: "Library",
  laundry: "Laundry",
  mudroom: "Mudroom",
  utility: "Utility room",
  storage: "Storage",
  garage: "Garage",
  workshop: "Workshop",
  porch: "Porch",
  conservatory: "Conservatory",
  other: "Other",
};

/** Offered while naming a room, besides the ones above. */
export const MORE_NAMES = [
  "Main bedroom",
  "Guest bedroom",
  "Family room",
  "Great room",
  "Sitting room",
  "Breakfast nook",
  "Main bath",
  "Powder room",
  "Walk-in closet",
  "Study",
  "Foyer",
  "Landing",
  "Playroom",
  "Sewing room",
  "Four-season room",
  "Attic",
] as const;

export const SUGGESTED_NAMES: readonly string[] = [
  ...Object.entries(ROOM_NAMES).flatMap(([use, name]) => (use === "other" ? [] : [name])),
  ...MORE_NAMES,
].sort();

/** The first that matches wins, so "pantry closet" is a pantry and "bathroom" isn't a bedroom. */
const SIGNS: [RegExp, RoomUse][] = [
  [/pantry|larder|scullery/, "pantry"],
  [/closet|wardrobe|dressing/, "closet"],
  [/mud ?room|boot room/, "mudroom"],
  [/laundry/, "laundry"],
  [/bath|powder|toilet|shower|\bwc\b|half bath/, "bath"],
  [/bed ?room|nursery|\bbed\b|guest room/, "bedroom"],
  [/kitchen/, "kitchen"],
  [/dining|breakfast/, "dining"],
  [/library|reading/, "library"],
  [/office|study|\bden\b/, "office"],
  [/living|family|great room|sitting|parlou?r|lounge|play ?room|\brec\b/, "living"],
  [/conservatory|four[- ]season|sun ?room|orangery/, "conservatory"],
  [/porch|veranda|patio|deck/, "porch"],
  [/garage|carport/, "garage"],
  [/work ?shop|studio|sewing|craft/, "workshop"],
  [/stair/, "stairs"],
  [/entry|foyer|vestibule/, "entry"],
  [/hall|landing|corridor|passage|gallery/, "hall"],
  [/utility|mechanical|boiler|furnace/, "utility"],
  [/storage|attic|store ?room|cellar/, "storage"],
];

/** "Bedroom 2" is a bedroom. Nothing for a name that doesn't say. */
export function useFromName(name: string): RoomUse | undefined {
  const text = name.toLowerCase();
  return SIGNS.find(([sign]) => sign.test(text))?.[1];
}

/** Named by the program and never by the user: "Room", "Room 2", or a use's own name. */
export function isPlainName(name: string, use: RoomUse): boolean {
  const base = name.replace(/ \d+$/, "");
  return base === "" || base === "Room" || (use !== "other" && base === ROOM_NAMES[use]);
}

/** Who rooms are for, until the user says otherwise [FLOW-06]. */
export const PRIVACY: Record<RoomUse, Privacy> = {
  living: "public",
  dining: "public",
  kitchen: "public",
  hall: "public",
  entry: "public",
  stairs: "public",
  library: "public",
  porch: "public",
  conservatory: "public",
  other: "public",
  bedroom: "private",
  bath: "private",
  closet: "private",
  office: "private",
  pantry: "service",
  laundry: "service",
  mudroom: "service",
  utility: "service",
  storage: "service",
  garage: "service",
  workshop: "service",
};
export const PRIVACY_NAMES: Record<Privacy, string> = {
  public: "Public",
  private: "Private",
  service: "Service",
};
