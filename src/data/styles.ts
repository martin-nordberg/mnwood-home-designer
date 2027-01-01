/**
 * Styles of houses [TRIM-03]: trim, doors and windows, cabinets, materials and the shape of the
 * roof that go together. Each is only a start: anything can be changed afterwards.
 */

import type { RoofStyle } from "../geometry/roofs/roof.ts";
import type {
  CabinetStyle,
  ColumnStyle,
  DoorStyle,
  ExteriorRole,
  GarageStyle,
  Grille,
  OpeningHead,
  OutsideTrim,
  StyleId,
  TrimSet,
} from "../model/types.ts";

export interface StyleColor {
  /** Of `MATERIALS`, such as its siding. Without one it's only paint. */
  material?: string;
  color?: readonly [name: string, hex: string];
}

export interface HouseStyle {
  name: string;
  trim: TrimSet;
  outside: OutsideTrim;
  columns: { style: ColumnStyle; width: number };
  front: DoorStyle;
  doors: DoorStyle;
  garage: GarageStyle;
  grille?: Grille;
  /** Of windows and doors in outer walls. */
  head?: OpeningHead;
  cabinets: CabinetStyle;
  colors: Partial<Record<ExteriorRole, StyleColor>>;
  roof: { style: RoofStyle; pitch: number; overhang: number };
}

const WHITE = ["White", "#f4f2ec"] as const;
const BLACK = ["Soft black", "#26282a"] as const;

export const STYLES: Record<StyleId, HouseStyle> = {
  farmhouse: {
    name: "Modern farmhouse",
    trim: {
      base: { profile: "farmhouse", size: 5.5 },
      casing: { profile: "farmhouse", size: 4 },
      crown: { profile: "none", size: 4.5 },
    },
    outside: {
      casing: { profile: "flat", size: 4.5 },
      corners: 5.5,
      frieze: { size: 8, molding: "none" },
    },
    columns: { style: "square", width: 8 },
    front: "halfGlass",
    doors: "panel2",
    garage: "carriage",
    grille: "2/2",
    cabinets: { door: "shaker", front: "overlay" },
    colors: {
      siding: { material: "board-batten", color: WHITE },
      siding2: { material: "clapboard", color: WHITE },
      outTrim: { color: WHITE },
      frontDoor: { color: ["Chestnut", "#6f4a2f"] },
      garageDoor: { color: BLACK },
      shutter: { color: BLACK },
      roof: { material: "metal-black" },
    },
    roof: { style: "gable", pitch: 10, overhang: 16 },
  },
  french: {
    name: "French country",
    trim: {
      base: { profile: "french", size: 7.25 },
      casing: { profile: "french", size: 4.25 },
      crown: { profile: "layered", size: 6 },
    },
    outside: {
      casing: { profile: "flat", size: 5.5 },
      belt: 6,
      frieze: { size: 9, molding: "cove" },
      shutters: "board",
      entry: "arched",
    },
    columns: { style: "round", width: 12 },
    front: "french",
    doors: "panel2",
    garage: "carriage",
    grille: "6/6",
    head: "segmental",
    cabinets: { door: "raised", front: "inset", crown: true },
    colors: {
      siding: { material: "stucco", color: ["Warm cream", "#e6dac3"] },
      siding2: { material: "limestone" },
      outTrim: { color: ["Limestone", "#d8cfbb"] },
      shutter: { color: ["French blue", "#6d8494"] },
      frontDoor: { color: ["Walnut", "#5c3f2a"] },
      garageDoor: { color: ["Walnut", "#5c3f2a"] },
      roof: { material: "slate-roof" },
      masonry: { material: "limestone" },
    },
    roof: { style: "hip", pitch: 12, overhang: 10 },
  },
  craftsman: {
    name: "Craftsman",
    trim: {
      base: { profile: "craftsman", size: 7.25 },
      casing: { profile: "craftsman", size: 4.5 },
      crown: { profile: "craftsman", size: 4.5 },
    },
    outside: {
      casing: { profile: "craftsman", size: 4.5 },
      corners: 5,
      base: 9,
      belt: 8,
      frieze: { size: 10, molding: "none" },
    },
    columns: { style: "craftsman", width: 14 },
    front: "craftsman",
    doors: "panel5",
    garage: "carriage",
    grille: "prairie",
    cabinets: { door: "shaker", front: "inset" },
    colors: {
      siding: { material: "clapboard", color: ["Moss", "#7d8467"] },
      siding2: { material: "shingles", color: ["Dark moss", "#666d52"] },
      outTrim: { color: ["Cream", "#ece3c8"] },
      frontDoor: { color: ["Oak", "#8a5a34"] },
      garageDoor: { color: ["Oak", "#8a5a34"] },
      shutter: { color: ["Umber", "#4c4034"] },
      roof: { material: "asphalt-brown" },
      masonry: { material: "fieldstone" },
      foundation: { material: "fieldstone" },
    },
    roof: { style: "gable", pitch: 5, overhang: 24 },
  },
  colonial: {
    name: "Colonial",
    trim: {
      base: { profile: "classic", size: 5.25 },
      casing: { profile: "classic", size: 3.5 },
      crown: { profile: "classic", size: 4.5 },
    },
    outside: {
      casing: { profile: "classic", size: 4 },
      corners: 6,
      base: 9,
      frieze: { size: 11, molding: "classic", dentils: true },
      shutters: "louvered",
      entry: "pediment",
    },
    columns: { style: "round", width: 10 },
    front: "panel6",
    doors: "panel6",
    garage: "paneled",
    grille: "6/6",
    cabinets: { door: "raised", front: "overlay", crown: true },
    colors: {
      siding: { material: "clapboard", color: WHITE },
      siding2: { material: "brick" },
      outTrim: { color: WHITE },
      shutter: { color: BLACK },
      frontDoor: { color: ["Barn red", "#7c2a24"] },
      garageDoor: { color: WHITE },
      roof: { material: "asphalt-black" },
      masonry: { material: "brick" },
      foundation: { material: "brick" },
    },
    roof: { style: "gable", pitch: 9, overhang: 10 },
  },
  plain: {
    name: "Plain",
    trim: {
      base: { profile: "flat", size: 3.25 },
      casing: { profile: "flat", size: 2.5 },
      crown: { profile: "none", size: 4.5 },
    },
    outside: {},
    columns: { style: "post", width: 6 },
    front: "flush",
    doors: "flush",
    garage: "ribbed",
    cabinets: { door: "slab", front: "overlay" },
    colors: {
      siding: { material: "wide-lap", color: ["Light gray", "#c9c8c3"] },
      outTrim: { color: WHITE },
      roof: { material: "asphalt" },
    },
    roof: { style: "gable", pitch: 6, overhang: 12 },
  },
};

/** What of a style is put on a house. The roof starts out as not. */
export const STYLE_PARTS = {
  trim: { name: "Trim", hint: "Indoors and outdoors, and the columns of porches" },
  openings: { name: "Doors and windows", hint: "Their styles, grilles and tops, not their sizes" },
  cabinets: { name: "Cabinets", hint: "Except for rooms and runs that have their own" },
  colors: { name: "Outdoor colors", hint: "As a scheme of its own, so that yours is kept" },
  roof: { name: "Shape of the roofs", hint: "Their pitch, overhang, and gables or hips" },
} as const;
export type StylePart = keyof typeof STYLE_PARTS;
