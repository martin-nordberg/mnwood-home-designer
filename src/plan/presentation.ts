/**
 * The presentation page [OUT-05]: plans, elevations and a picture on one large sheet, all at the
 * same scale, as in an old catalog of house plans.
 */

import type { P2 } from "../derive/wallGraph.ts";
import { SCALES } from "./paper.ts";
import type { Prim } from "./primitives.ts";
import { MARGIN, primsBox, type ScaleChoice, TEXT } from "./sheet.ts";

/** In this order down the page. */
export const PAGE_ROWS = ["front", "plan", "side", "wall"] as const;
export type PageRow = (typeof PAGE_ROWS)[number];

export interface PageDrawing {
  title: string;
  row: PageRow;
  /** At a size of lettering in the building's inches. */
  draw: (text: number) => Prim[];
}

export interface Presentation {
  title: string;
  /** Under the title. */
  notes: string;
  /** Beside the picture: what, and how much. */
  facts: readonly (readonly [string, string])[];
  drawings: readonly PageDrawing[];
  picture?: { href: string; aspect: number } | undefined;
  /** The paper, wide side first. */
  paper: readonly [number, number];
  scale: ScaleChoice;
  date: string;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface PlacedDrawing extends Rect {
  title: string;
  prims: Prim[];
  /** Where the building's zero is on the page. */
  origin: P2;
}
export interface PresentationLayout {
  size: readonly [number, number];
  scale: number;
  standard?: number;
  fits: boolean;
  largest?: number;
  /** How much larger than usual the titles are. */
  grown: number;
  drawings: PlacedDrawing[];
  picture?: Rect;
  facts?: Rect;
  /** Of the lettering in the drawings. */
  letters: number;
}

const HEAD = 0.95;
const FOOT = 0.5;
const CAPTION = 0.34;
const GAP = 0.3;
/** Of the house's front, or of the page if that isn't shown. */
const PICTURE = { front: 1.35, page: 0.55 };
const FACTS = 2.5;
export const FACT_LINE = 0.24;

type Cell =
  | { kind: "drawing"; n: number; width: number; height: number }
  | { kind: "picture" | "facts"; width: number; height: number };

export function layoutPresentation(p: Presentation): PresentationLayout {
  const known = new Map<string, { prims: Prim[]; min: P2; max: P2 }>();
  /** Labels are placed anew only for clearly other sizes of lettering, while a scale is sought. */
  const drawn = (n: number, text: number) => {
    const key = `${n}/${text}`;
    const old = known.get(key);
    if (old) return old;
    const prims = (p.drawings[n] as PageDrawing).draw(text);
    const box = primsBox(prims, text) ?? { min: [0, 0] as P2, max: [120, 120] as P2 };
    const made = { prims, ...box };
    known.set(key, made);
    return made;
  };
  /** On small paper the lettering is smaller too, or it would be all that one sees. */
  const letters = TEXT * Math.min(1, Math.min(...p.paper) / 15);
  const rough = (scale: number) => 2 ** (Math.ceil(Math.log2(letters / scale) * 4) / 4);

  const on = (size: readonly [number, number]) => {
    const grown = Math.min(2, Math.max(0.6, Math.min(...size) / 12));
    const wide = size[0] - 2 * MARGIN;
    const high = size[1] - 2 * MARGIN - (HEAD + FOOT) * grown;
    const gap = GAP * grown;
    const rows = (scale: number, text: number): Cell[][] => {
      const cellOf = (n: number): Cell => {
        const { min, max } = drawn(n, text);
        return {
          kind: "drawing",
          n,
          width: (max[0] - min[0]) * scale,
          height: (max[1] - min[1]) * scale + CAPTION * grown,
        };
      };
      const out: Cell[][] = [];
      const add = (cells: Cell[]) => {
        let row: Cell[] = [];
        let long = 0;
        for (const c of cells) {
          if (row.length && long + gap + c.width > wide) {
            out.push(row);
            row = [];
            long = 0;
          }
          long += (row.length ? gap : 0) + c.width;
          row.push(c);
        }
        if (row.length) out.push(row);
      };
      for (const r of PAGE_ROWS) {
        const cells = p.drawings.flatMap((d, n) => (d.row === r ? [cellOf(n)] : []));
        if (r === "front") {
          const front = cells[0];
          if (p.picture) {
            const width = Math.min(wide, front ? front.width * PICTURE.front : wide * PICTURE.page);
            cells.unshift({ kind: "picture", width, height: width / p.picture.aspect });
          }
          if (p.facts.length)
            cells.push({
              kind: "facts",
              width: FACTS * grown,
              height: p.facts.length * FACT_LINE * grown,
            });
        }
        add(cells);
      }
      return out;
    };
    const tall = (row: Cell[]) => Math.max(...row.map((c) => c.height));
    const fits = (all: Cell[][]) =>
      all.reduce((sum, r) => sum + tall(r), 0) + gap * Math.max(0, all.length - 1) <= high &&
      all.every((r) => r.every((c) => c.width <= wide));
    let [low, top] = [1 / 2400, 1 / 12];
    for (let i = 0; i < 18; i++) {
      const k = Math.sqrt(low * top);
      if (fits(rows(k, rough(k)))) low = k;
      else top = k;
    }
    return { size, grown, wide, high, gap, rows, tall, fits, most: low };
  };

  const [a, b] = [on(p.paper), on([p.paper[1], p.paper[0]])];
  const best = b.most > a.most * 1.02 ? b : a;
  const { size, grown, wide, high, gap, tall, most } = best;
  const largest = SCALES.findLast((k) => k / 12 <= most);
  const standard = p.scale === "standard" ? largest : p.scale === "fill" ? undefined : p.scale;
  const scale = standard === undefined ? most : standard / 12;
  const text = letters / scale;
  const all = best.rows(scale, text);
  const used = all.reduce((sum, r) => sum + tall(r), 0);
  // What's left over goes between the rows, but not so much that they fall apart.
  const between = Math.max(gap * 0.4, Math.min(gap * 3, (high - used) / (all.length + 1)));
  const top = MARGIN + HEAD * grown;
  let y = top + Math.max(0, (high - used - between * (all.length - 1)) / 2);
  const out: PresentationLayout = {
    size,
    scale,
    grown,
    letters,
    fits: best.fits(all) || used + between * (all.length - 1) <= high,
    drawings: [],
    ...(standard === undefined ? {} : { standard }),
    ...(largest === undefined ? {} : { largest }),
  };
  for (const row of all) {
    const height = tall(row);
    const long = row.reduce((sum, c) => sum + c.width, 0);
    const space = Math.min(gap * 4, Math.max(gap, (wide - long) / (row.length + 1)));
    let x = MARGIN + (wide - long - space * (row.length - 1)) / 2;
    for (const c of row) {
      // Drawings stand on one line; the picture and the facts are in the middle beside them.
      const at = {
        x,
        y: c.kind === "drawing" ? y + height - c.height : y + (height - c.height) / 2,
      };
      const rect = { ...at, width: c.width, height: c.height };
      if (c.kind === "drawing") {
        const { prims, min, max } = drawn(c.n, text);
        out.drawings.push({
          ...rect,
          title: (p.drawings[c.n] as PageDrawing).title,
          prims,
          origin: [x - min[0] * scale, at.y + max[1] * scale],
        });
      } else out[c.kind] = rect;
      x += c.width + space;
    }
    y += height + between;
  }
  return out;
}
