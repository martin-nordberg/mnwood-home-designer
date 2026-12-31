/** Dividing a cabinet's front freely [FIX-13]. A path says which part: its place at each level. */

import type { FrontNode } from "../model/types.ts";

type Path = readonly number[];
type Split = Extract<FrontNode, { split: string }>;

export function nodeAt(n: FrontNode, path: Path): FrontNode | undefined {
  const [i, ...rest] = path;
  if (i === undefined) return n;
  const part = "split" in n ? n.parts[i] : undefined;
  return part && nodeAt(part, rest);
}

function change(n: FrontNode, path: Path, to: (n: FrontNode) => FrontNode): FrontNode {
  const [i, ...rest] = path;
  if (i === undefined) return to(n);
  if (!("split" in n) || !n.parts[i]) return n;
  return { ...n, parts: n.parts.with(i, change(n.parts[i], rest, to)) };
}

export const setPart = (n: FrontNode, path: Path, part: FrontNode) => change(n, path, () => part);

/** In two. Beside others that are divided the same way, it's one more of them. */
export function splitPart(
  n: FrontNode,
  path: Path,
  split: Split["split"],
): { front: FrontNode; path: number[] } {
  const part = nodeAt(n, path);
  if (!part) return { front: n, path: [...path] };
  const above = path.slice(0, -1);
  const at = path.at(-1);
  const parent = at === undefined ? undefined : nodeAt(n, above);
  if (at !== undefined && parent && "split" in parent && parent.split === split) {
    const size = parent.sizes[at] ?? null;
    const half = size === null ? null : size / 2;
    const next: Split = {
      split,
      parts: parent.parts.toSpliced(at, 1, part, structuredClone(part)),
      sizes: parent.sizes.toSpliced(at, 1, half, half),
    };
    return { front: setPart(n, above, next), path: [...path] };
  }
  const next: Split = { split, parts: [part, structuredClone(part)], sizes: [null, null] };
  return { front: setPart(n, path, next), path: [...path, 0] };
}

/** Takes a part away: the others share its place. */
export function removePart(n: FrontNode, path: Path): { front: FrontNode; path: number[] } {
  const above = path.slice(0, -1);
  const at = path.at(-1);
  const parent = nodeAt(n, above);
  if (at === undefined || !parent || !("split" in parent)) return { front: n, path: [...path] };
  const parts = parent.parts.toSpliced(at, 1);
  const sizes = parent.sizes.toSpliced(at, 1);
  // One of them has to fill what's left.
  if (!sizes.includes(null)) sizes[Math.min(at, sizes.length - 1)] = null;
  const [only] = parts;
  if (parts.length === 1 && only) return { front: setPart(n, above, only), path: above };
  return {
    front: setPart(n, above, { ...parent, parts, sizes }),
    path: [...above, Math.min(at, parts.length - 1)],
  };
}

/** Its own height among rows, or width among columns. Null shares what's left evenly. */
export function sizePart(n: FrontNode, path: Path, size: number | null): FrontNode {
  const at = path.at(-1);
  if (at === undefined) return n;
  return change(n, path.slice(0, -1), (p) => {
    if (!("split" in p)) return p;
    const sizes = p.sizes.with(at, size);
    // Something has to give.
    if (!sizes.includes(null)) sizes[at === sizes.length - 1 ? at - 1 : at + 1] = null;
    return { ...p, sizes };
  });
}

/** The way it's divided from what's beside it; nothing if it's the whole front. */
export function partSize(
  n: FrontNode,
  path: Path,
): { split: Split["split"]; own: boolean } | undefined {
  const at = path.at(-1);
  const parent = at === undefined ? undefined : nodeAt(n, path.slice(0, -1));
  return at !== undefined && parent && "split" in parent
    ? { split: parent.split, own: parent.sizes[at] !== null }
    : undefined;
}
