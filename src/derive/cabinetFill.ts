/** Filling a run with cabinets (design §9.5) [FIX-12]. */

import { CABINETS, LEAST, STEP } from "../data/cabinets.ts";
import type { CabinetKind, CabinetUnit } from "../model/types.ts";

const CLOSE = 0.01;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Few, equal widths in steps of 3 in, and what's left over. */
export function widthsFor(length: number, most: number): { widths: number[]; rest: number } {
  if (length < LEAST - CLOSE) return { widths: [], rest: r3(Math.max(0, length)) };
  const n = Math.max(1, Math.ceil((length - STEP + CLOSE) / most));
  const each = Math.min(most, Math.floor((length / n + CLOSE) / STEP) * STEP);
  if (each < LEAST) return { widths: [r3(length)], rest: 0 };
  let rest = length - each * n;
  const widths = Array.from({ length: n }, () => {
    if (rest < STEP - CLOSE || each + STEP > most) return each;
    rest -= STEP;
    return each + STEP;
  });
  // A sliver isn't worth a filler.
  if (rest < 0.75 && rest > CLOSE) {
    widths[0] = r3((widths[0] as number) + rest);
    rest = 0;
  }
  return { widths, rest: rest < CLOSE ? 0 : r3(rest) };
}

const isFree = (u: CabinetUnit) => !u.pinned;
export const totalWidth = (units: readonly CabinetUnit[]) => units.reduce((s, u) => s + u.width, 0);

/** The pinned units in order, and what's between them. */
export function gapsOf(units: readonly CabinetUnit[]) {
  const pinned = units.filter((u) => u.pinned);
  const gaps: CabinetUnit[][] = [[]];
  for (const u of units) {
    if (u.pinned) gaps.push([]);
    else (gaps.at(-1) as CabinetUnit[]).push(u);
  }
  return { pinned, gaps };
}

/** Fills a gap. Units that were there before keep their fronts, from the left. */
export function fillGap(
  length: number,
  before: readonly CabinetUnit[],
  kind: CabinetKind,
  newId: () => string,
  /** Where a filler goes. */
  side: "left" | "right" = "right",
): CabinetUnit[] {
  if (length < CLOSE) return [];
  const { widths, rest } = widthsFor(length, CABINETS[kind].most);
  const old = before.filter((u) => u.content.kind !== "filler");
  const out = widths.map((width, i): CabinetUnit => {
    const like = old[i];
    return {
      id: like?.id ?? newId(),
      width,
      content: like?.content ?? { kind: "cabinet" },
      ...(like?.style ? { style: like.style } : {}),
    };
  });
  if (rest > 0) {
    const filler: CabinetUnit = {
      id: before.find((u) => u.content.kind === "filler")?.id ?? newId(),
      width: rest,
      content: { kind: "filler" },
    };
    if (side === "left") out.unshift(filler);
    else out.push(filler);
  }
  return out;
}

/**
 * The run at another length. What's pinned keeps its width, and the change is taken from the gap
 * at the end that moved, then from the next ones. Undefined if the pinned units don't fit.
 */
export function refill(
  units: readonly CabinetUnit[],
  length: number,
  kind: CabinetKind,
  newId: () => string,
  moved: "left" | "right" = "right",
): CabinetUnit[] | undefined {
  const { pinned, gaps } = gapsOf(units);
  const sizes = gaps.map(totalWidth);
  let by = length - totalWidth(pinned) - sizes.reduce((s, v) => s + v, 0);
  const order = [...sizes.keys()];
  if (moved === "right") order.reverse();
  for (const i of order) {
    const next = Math.max(0, (sizes[i] as number) + by);
    by -= next - (sizes[i] as number);
    sizes[i] = next;
    if (Math.abs(by) < CLOSE) break;
  }
  if (by < -CLOSE) return undefined;
  return weave(pinned, gaps, sizes, kind, newId);
}

function weave(
  pinned: readonly CabinetUnit[],
  gaps: readonly CabinetUnit[][],
  sizes: readonly number[],
  kind: CabinetKind,
  newId: () => string,
): CabinetUnit[] {
  return sizes.flatMap((size, i) => {
    const before = gaps[i] ?? [];
    const same = Math.abs(totalWidth(before) - size) < CLOSE && (before.length > 0 || size < CLOSE);
    const side = i === 0 && pinned.length ? "left" : "right";
    const filled = same ? before : fillGap(size, before, kind, newId, side);
    const next = pinned[i];
    return next ? [...filled, next] : [...filled];
  });
}

/** Puts something in at a place along the run, and fills up again on both sides of it. */
export function dropIn(
  units: readonly CabinetUnit[],
  at: number,
  unit: CabinetUnit,
  kind: CabinetKind,
  newId: () => string,
): CabinetUnit[] | undefined {
  let x = 0;
  // On top of something that's pinned, it takes its place.
  for (const [i, u] of units.entries()) {
    if (u.pinned && u.content.kind !== "corner" && at > x && at < x + u.width) {
      const rest = units.with(i, { ...unit, pinned: true });
      return refill(rest, totalWidth(units), kind, newId);
    }
    x += u.width;
  }
  const { pinned, gaps } = gapsOf(units);
  x = 0;
  for (const [i, gap] of gaps.entries()) {
    const size = totalWidth(gap);
    const fits = size >= unit.width - CLOSE;
    if (at <= x + size + CLOSE && (at >= x || i === 0) && (fits || !pinned[i])) {
      if (!fits) return undefined;
      let left = Math.min(size - unit.width, Math.max(0, at - x - unit.width / 2));
      // Whole cabinets fit beside it.
      left = left < LEAST / 2 ? 0 : Math.max(LEAST, Math.round(left / STEP) * STEP);
      const right = size - unit.width - left;
      if (right < LEAST) left = right < LEAST / 2 || left === 0 ? size - unit.width : left;
      left = Math.max(0, Math.min(left, size - unit.width));
      const [before, after]: [CabinetUnit[], CabinetUnit[]] = [[], []];
      let y = 0;
      for (const u of gap) {
        (y + u.width / 2 < left + unit.width / 2 ? before : after).push(u);
        y += u.width;
      }
      return weave(
        [...pinned.slice(0, i), { ...unit, pinned: true }, ...pinned.slice(i)],
        [...gaps.slice(0, i), before, after, ...gaps.slice(i + 1)],
        [
          ...gaps.slice(0, i).map(totalWidth),
          left,
          size - unit.width - left,
          ...gaps.slice(i + 1).map(totalWidth),
        ],
        kind,
        newId,
      );
    }
    x += size + (pinned[i]?.width ?? 0);
  }
  return undefined;
}

/** A unit at a width of its own: the others make room for it. */
export function resizeUnit(
  units: readonly CabinetUnit[],
  id: string,
  width: number,
  kind: CabinetKind,
  newId: () => string,
): CabinetUnit[] | undefined {
  const i = units.findIndex((u) => u.id === id);
  const u = units[i];
  if (!u || width < 1) return undefined;
  const total = totalWidth(units);
  const next = units.with(i, { ...u, width, pinned: true });
  // The change goes to the right of it, and else to its left.
  const right = units.slice(i + 1).filter(isFree);
  const left = units.slice(0, i).filter(isFree);
  const { pinned, gaps } = gapsOf(next);
  const sizes = gaps.map(totalWidth);
  const at = pinned.findIndex((p) => p.id === id);
  let by = total - totalWidth(next);
  const order = [
    ...[...sizes.keys()].filter((k) => k > at),
    ...[...sizes.keys()].filter((k) => k <= at).reverse(),
  ];
  if (!right.length && !left.length && Math.abs(by) > CLOSE && by < 0) return undefined;
  for (const k of order) {
    const was = sizes[k] as number;
    if (by < 0 || k === order.find((o) => (sizes[o] as number) > CLOSE) || k === order.at(-1)) {
      const size = Math.max(0, was + by);
      by -= size - was;
      sizes[k] = size;
    }
    if (Math.abs(by) < CLOSE) break;
  }
  if (Math.abs(by) > CLOSE) return undefined;
  return weave(pinned, gaps, sizes, kind, newId);
}
