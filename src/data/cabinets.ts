/** Cabinets and what goes in them [FIX-01, FIX-02, FIX-12]. Inches. */

import type {
  ApplianceType,
  CabinetKind,
  CabinetStyle,
  DoorLook,
  FrontFill,
  FrontNode,
  SinkType,
} from "../model/types.ts";

export interface CabinetKindData {
  name: string;
  /** With its countertop, if it has one. */
  height: number;
  depth: number;
  /** Its foot over the floor. */
  z: number;
  counter: boolean;
  /** The recess at the foot. */
  toe: boolean;
  /** The widest unit the run is filled with. */
  most: number;
}

export const CABINETS: Record<CabinetKind, CabinetKindData> = {
  base: { name: "Base cabinets", height: 36, depth: 24, z: 0, counter: true, toe: true, most: 36 },
  wall: {
    name: "Wall cabinets",
    height: 30,
    depth: 12,
    z: 54,
    counter: false,
    toe: false,
    most: 36,
  },
  tall: { name: "Tall cabinets", height: 84, depth: 24, z: 0, counter: false, toe: true, most: 36 },
  island: { name: "Island", height: 36, depth: 24, z: 0, counter: true, toe: true, most: 36 },
  bookcase: {
    name: "Bookcases",
    height: 84,
    depth: 12,
    z: 0,
    counter: false,
    toe: true,
    most: 36,
  },
  /** Under a window, with a cushion on top. */
  seat: { name: "Window seat", height: 16, depth: 20, z: 0, counter: false, toe: true, most: 36 },
  closet: {
    name: "Closet shelves",
    height: 84,
    depth: 16,
    z: 0,
    counter: false,
    toe: false,
    most: 36,
  },
  vanity: { name: "Vanity", height: 34, depth: 21, z: 0, counter: true, toe: true, most: 36 },
};

/** Widths a run is filled with. */
export const STEP = 3;
export const LEAST = 9;
export const COUNTER = 1.5;
export const OVERHANG = 1.25;
/** How far an island's counter goes out over its seats. */
export const SEATING = 12;
export const TOE = 3.5;
export const TOE_BACK = 3;
/** Wider than this has two doors. */
export const PAIR = 24;
/** Doors at a corner need this much to open. */
export const CORNER_FILLER = 3;

const door: FrontNode = { fill: "door" };
const drawer: FrontNode = { fill: "drawer" };
const rows = (...list: [FrontNode, (number | null)?][]): FrontNode => ({
  split: "rows",
  parts: list.map(([n]) => n),
  sizes: list.map(([, size]) => size ?? null),
});

/** Fronts to choose from, from the top down. */
export const FRONTS: {
  id: string;
  name: string;
  kinds: readonly CabinetKind[];
  front: FrontNode;
}[] = [
  {
    id: "drawerDoor",
    name: "Drawer over doors",
    kinds: ["base", "island", "vanity"],
    front: rows([drawer, 6], [door]),
  },
  { id: "doors", name: "Doors", kinds: ["base", "wall", "tall", "island", "vanity"], front: door },
  {
    id: "glass",
    name: "Glass doors",
    kinds: ["base", "wall", "tall", "island"],
    front: { fill: "glass" },
  },
  {
    id: "drawers3",
    name: "Three drawers",
    kinds: ["base", "island", "vanity"],
    front: rows([drawer, 6], [drawer], [drawer]),
  },
  {
    id: "drawers4",
    name: "Four drawers",
    kinds: ["base", "island", "vanity"],
    front: rows([drawer], [drawer], [drawer], [drawer]),
  },
  {
    id: "shelves",
    name: "Open shelves",
    kinds: ["base", "wall", "tall", "island", "vanity"],
    front: { fill: "shelves" },
  },
  {
    id: "pantry",
    name: "Pantry, doors in two rows",
    kinds: ["tall"],
    front: rows([door], [door, 50]),
  },
  {
    id: "pantryDrawers",
    name: "Doors over drawers",
    kinds: ["tall"],
    front: rows([door], [drawer, 10], [drawer, 10]),
  },
  {
    id: "doorsShelf",
    name: "Doors over an open shelf",
    kinds: ["wall", "tall"],
    front: rows([door], [{ fill: "open" }, 12]),
  },
  {
    id: "panel",
    name: "Plain panel",
    kinds: ["base", "wall", "tall", "island", "vanity"],
    front: { fill: "panel" },
  },
];

const rod: FrontNode = { fill: "rod" };
const shelves: FrontNode = { fill: "shelves" };
FRONTS.push(
  { id: "books", name: "Shelves", kinds: ["bookcase"], front: shelves },
  {
    id: "booksDoors",
    name: "Shelves over doors",
    kinds: ["bookcase", "tall"],
    front: rows([shelves], [door, 26]),
  },
  {
    id: "booksDrawers",
    name: "Shelves over two drawers",
    kinds: ["bookcase", "tall"],
    front: rows([shelves], [drawer, 10], [drawer, 10]),
  },
  {
    id: "booksGlass",
    name: "Glass doors over doors",
    kinds: ["bookcase", "tall"],
    front: rows([{ fill: "glass" }], [door, 26]),
  },
  { id: "seatDrawer", name: "Drawer", kinds: ["seat"], front: drawer },
  { id: "seatDoors", name: "Doors", kinds: ["seat"], front: door },
  { id: "seatPanel", name: "Panel, with a lid", kinds: ["seat"], front: { fill: "panel" } },
  { id: "seatOpen", name: "Open", kinds: ["seat"], front: { fill: "open" } },
  {
    id: "twoRods",
    name: "Two rods",
    kinds: ["closet"],
    front: rows([{ fill: "open" }, 10], [rod], [rod]),
  },
  {
    id: "longRod",
    name: "One rod, for long clothes",
    kinds: ["closet"],
    front: rows([{ fill: "open" }, 10], [rod]),
  },
  { id: "closetShelves", name: "Shelves", kinds: ["closet"], front: shelves },
  {
    id: "closetDrawers",
    name: "A rod over drawers",
    kinds: ["closet"],
    front: rows([{ fill: "open" }, 10], [rod], [drawer, 9], [drawer, 9], [drawer, 9]),
  },
);
const USUAL_FRONTS: Partial<Record<CabinetKind, string>> = {
  wall: "doors",
  tall: "pantry",
  bookcase: "books",
  seat: "seatDrawer",
  closet: "twoRods",
};
/** Of a window seat. */
export const CUSHION = 3;

export const usualFront = (kind: CabinetKind): FrontNode =>
  (FRONTS.find((f) => f.id === (USUAL_FRONTS[kind] ?? "drawerDoor")) as (typeof FRONTS)[number])
    .front;
/** Under a sink the drawer is only a front. */
export const SINK_FRONT: FrontNode = rows([{ fill: "panel" }, 6], [door]);

export const SINKS: Record<
  SinkType,
  { name: string; width: number; bowls: 1 | 2; size: [number, number]; deep: number }
> = {
  single: { name: "Single sink", width: 33, bowls: 1, size: [28, 17], deep: 9 },
  double: { name: "Double sink", width: 36, bowls: 2, size: [31, 17], deep: 9 },
  farmhouse: { name: "Farmhouse sink", width: 36, bowls: 1, size: [31, 18], deep: 9.5 },
  bar: { name: "Bar sink", width: 18, bowls: 1, size: [13, 14], deep: 7 },
  basin: { name: "Bathroom sink", width: 30, bowls: 1, size: [18, 13], deep: 5 },
  basins: { name: "Two bathroom sinks", width: 60, bowls: 2, size: [54, 13], deep: 5 },
};

export interface ApplianceData {
  name: string;
  /** For the plan. */
  short: string;
  width: number;
  /** From the floor up; under a counter it's as high as the cabinets are. */
  height?: number;
  depth?: number;
  kinds: readonly CabinetKind[];
}
const LOW: readonly CabinetKind[] = ["base", "island"];
export const APPLIANCES: Record<ApplianceType, ApplianceData> = {
  range: { name: "Range", short: "Range", width: 30, height: 36, depth: 26, kinds: LOW },
  cooktop: { name: "Cooktop", short: "Cooktop", width: 30, kinds: LOW },
  dishwasher: { name: "Dishwasher", short: "DW", width: 24, kinds: LOW },
  refrigerator: {
    name: "Refrigerator",
    short: "Ref.",
    width: 36,
    height: 70,
    depth: 30,
    kinds: ["base", "tall"],
  },
  wineCooler: { name: "Wine cooler", short: "Wine", width: 24, kinds: LOW },
  washer: { name: "Washer", short: "W", width: 27, height: 39, depth: 30, kinds: ["base", "tall"] },
  dryer: { name: "Dryer", short: "D", width: 27, height: 39, depth: 30, kinds: ["base", "tall"] },
  ovens: { name: "Wall ovens", short: "Ovens", width: 30, kinds: ["tall"] },
  hood: { name: "Range hood", short: "Hood", width: 30, kinds: ["wall"] },
  microwave: { name: "Microwave", short: "Micro.", width: 30, kinds: ["wall", "tall"] },
};

/** The counter goes on over it. */
export const underCounter = (t: ApplianceType): boolean =>
  t === "cooktop" || t === "dishwasher" || t === "wineCooler";

/** Until the home, the room or the cabinets say otherwise. */
export const USUAL_STYLE: CabinetStyle = { door: "shaker", front: "overlay" };
export const DOOR_NAMES: Record<DoorLook, string> = {
  shaker: "Shaker",
  raised: "Raised panel",
  beaded: "Beaded inset",
  slab: "Slab",
  glass: "Glass",
};
export const FRONT_NAMES: Record<CabinetStyle["front"], string> = {
  overlay: "Overlay",
  inset: "Inset",
};
export const takesCrown = (k: CabinetKind) => k === "wall" || k === "tall" || k === "bookcase";
/** Of the crown on cabinets, and how far it reaches down on them. */
export const CROWN = 3;
export const CROWN_LAP = 0.5;
export const FILL_NAMES: Record<FrontFill, string> = {
  door: "Door",
  glass: "Glass door",
  drawer: "Drawer",
  shelves: "Shelves",
  open: "Open",
  rod: "Clothes rod",
  panel: "Panel",
};
